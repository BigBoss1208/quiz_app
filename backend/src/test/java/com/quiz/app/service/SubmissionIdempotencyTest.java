package com.quiz.app.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.quiz.app.entity.*;
import com.quiz.app.dto.*;
import com.quiz.app.repository.*;
import com.quiz.app.security.JwtUtil;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import jakarta.persistence.EntityManager;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.sql.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Uses an isolated real PostgreSQL, never a Production URL or account. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.jpa.hibernate.ddl-auto=create-drop", "app.production=false", "app.seed.enabled=false",
        "logging.level.root=WARN", "spring.jpa.show-sql=false"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestExecutionListeners(listeners = SubmissionIdempotencyTest.PgCleanup.class,
        mergeMode = TestExecutionListeners.MergeMode.MERGE_WITH_DEFAULTS)
class SubmissionIdempotencyTest {
    static EmbeddedPostgres pg;
    @DynamicPropertySource static void database(DynamicPropertyRegistry props) throws Exception {
        pg = EmbeddedPostgres.builder().setServerConfig("listen_addresses", "127.0.0.1").start();
        props.add("spring.datasource.url", () -> pg.getJdbcUrl("postgres", "postgres"));
        props.add("spring.datasource.username", () -> "postgres");
        props.add("spring.datasource.password", () -> "postgres");
        props.add("jwt.secret", () -> UUID.randomUUID().toString() + UUID.randomUUID());
    }
    @LocalServerPort int port;
    @Autowired ObjectMapper json;
    @Autowired JwtUtil jwt;
    @Autowired NguoiDungRepository users;
    @Autowired ChuDeRepository topics;
    @Autowired CauHoiRepository questions;
    @Autowired CauHoiService questionService;
    @Autowired KetQuaRepository results;
    @Autowired KetQuaChiTietRepository snapshots;
    @Autowired JdbcTemplate jdbc;
    @Autowired QuizPlayService play;
    @Autowired QuizSubmissionReceiptRepository receipts;
    @Autowired EntityManager em;
    @Autowired PlatformTransactionManager transactions;
    final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    NguoiDung userA, userB;

    record Fixture(ChuDe topic, CauHoi question, List<Long> correct) {}
    record Reply(int status, JsonNode body) {}

    @BeforeAll void users() throws Exception {
        // Exercise the real additive SQL schema rather than Hibernate's approximated constraints.
        // This database was just created by this test and contains no user/Production data.
        try (Connection c = pg.getPostgresDatabase().getConnection(); Statement s = c.createStatement()) {
            s.execute("DROP TABLE quiz_submission_receipt");
            s.execute(Files.readString(Path.of("src/main/resources/db/migration/V20261209__submission_idempotency.sql")));
        }
        userA = user("idempotency_a"); userB = user("idempotency_b");
    }
    NguoiDung user(String name) {
        NguoiDung user = new NguoiDung(); user.setUsername(name); user.setHoTen(name);
        user.setVaiTro(NguoiDung.VaiTro.USER); user.setMatKhau("not-a-login-fixture");
        return users.save(user);
    }
    Fixture fixture(boolean reveal, boolean multiple) {
        ChuDe topic = new ChuDe(); topic.setTenChuDe("Idempotency local " + UUID.randomUUID());
        topic.setHienDapAnSauNop(reveal); topic = topics.save(topic);
        CauHoi question = new CauHoi(); question.setChuDe(topic);
        question.setNoiDungCauHoi("Chọn đáp án cuối cùng 中国");
        question.setGiaiThich("Giải thích được bảo vệ"); question.setLoaiCauHoi(CauHoi.LoaiCauHoi.TRAC_NGHIEM);
        List<DapAn> answers = new ArrayList<>();
        for (int i = 0; i < 4; i++) answers.add(new DapAn(null, "Lựa chọn " + i, i == 1 || multiple && i == 2, i, null));
        question.setDanhSachDapAn(answers); question = questionService.them(question);
        return new Fixture(topic, question, question.getDanhSachDapAn().stream()
                .filter(answer -> Boolean.TRUE.equals(answer.getLaDapAnDung())).map(DapAn::getId).toList());
    }
    Map<String, Object> submission(Fixture f, String key) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("attemptId", key); request.put("chuDeId", f.topic().getId());
        request.put("tenNguoiChoi", "Client name is not identity"); request.put("userId", userB.getId());
        request.put("thoiGianLam", 90);
        request.put("danhSachTraLoi", List.of(Map.of("cauHoiId", f.question().getId(),
                "dapAnIds", f.correct(), "thoiGianTraLoi", 0)));
        return request;
    }
    Reply post(Map<String, Object> request, NguoiDung user) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/choi/nopbai"))
                .timeout(Duration.ofSeconds(30)).header("Content-Type", "application/json");
        if (user != null) builder.header("Authorization", "Bearer " + jwt.taoToken(user.getUsername(), "USER"));
        var response = client.send(builder.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(request))).build(), HttpResponse.BodyHandlers.ofString());
        return new Reply(response.statusCode(), response.body().isBlank() ? json.createObjectNode() : json.readTree(response.body()));
    }
    long count(String table) { return jdbc.queryForObject("SELECT count(*) FROM " + table, Long.class); }
    void oneCommittedResult(Fixture f, long expectedId) {
        assertEquals(1L, results.countByChuDeId(f.topic().getId()));
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM ket_qua_chi_tiet WHERE ket_qua_id=?", Long.class, expectedId));
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM quiz_submission_receipt WHERE ket_qua_id=?", Long.class, expectedId));
        assertEquals(100, results.findById(expectedId).orElseThrow().getDiemSo());
    }

    @Test void concurrentRetriesCreateExactlyOneResultAndSnapshot() throws Exception {
        Fixture f = fixture(true, true); String key = UUID.randomUUID().toString();
        Map<String, Object> request = submission(f, key);
        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch ready = new CountDownLatch(6), start = new CountDownLatch(1);
        List<Future<Reply>> calls = new ArrayList<>();
        try {
            for (int i = 0; i < 6; i++) calls.add(pool.submit(() -> { ready.countDown(); start.await(); return post(request, userA); }));
            assertTrue(ready.await(5, TimeUnit.SECONDS)); start.countDown();
            Reply first = calls.get(0).get(35, TimeUnit.SECONDS); assertEquals(200, first.status());
            long resultId = first.body().path("ketQuaId").asLong(); assertTrue(resultId > 0);
            for (Future<Reply> call : calls) {
                Reply response = call.get(35, TimeUnit.SECONDS); assertEquals(200, response.status());
                assertEquals(first.body(), response.body());
            }
            oneCommittedResult(f, resultId);
            assertEquals(userA.getId(), results.findById(resultId).orElseThrow().getUserId());
            assertEquals(userA.getHoTen(), results.findById(resultId).orElseThrow().getTenNguoiChoi());
        } finally { pool.shutdownNow(); }
    }

    @Test void replayIgnoresElapsedTimeButRejectsChangedAnswersAndDifferentOwners() throws Exception {
        Fixture f = fixture(true, false); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        Reply original = post(request, userA); assertEquals(200, original.status());
        request.put("thoiGianLam", 3600); request.put("tenNguoiChoi", "Changed display name");
        Reply retried = post(request, userA); assertEquals(200, retried.status()); assertEquals(original.body(), retried.body());
        assertEquals(409, post(request, userB).status());
        assertEquals(409, post(request, null).status());
        request.put("danhSachTraLoi", List.of(Map.of("cauHoiId", f.question().getId(),
                "dapAnId", f.question().getDanhSachDapAn().get(0).getId())));
        assertEquals(409, post(request, userA).status());
        oneCommittedResult(f, original.body().path("ketQuaId").asLong());
    }

    @Test void multipleSelectionOrderIsCanonicalButNewAttemptCreatesAnotherResult() throws Exception {
        Fixture f = fixture(true, true); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        Reply first = post(request, userA); assertEquals(200, first.status());
        List<Long> reverse = new ArrayList<>(f.correct()); Collections.reverse(reverse);
        request.put("danhSachTraLoi", List.of(Map.of("cauHoiId", f.question().getId(), "dapAnIds", reverse)));
        Reply same = post(request, userA); assertEquals(200, same.status()); assertEquals(first.body(), same.body());
        request.put("attemptId", UUID.randomUUID().toString());
        Reply newAttempt = post(request, userA); assertEquals(200, newAttempt.status());
        assertNotEquals(first.body().path("ketQuaId"), newAttempt.body().path("ketQuaId"));
        assertEquals(2L, results.countByChuDeId(f.topic().getId()));
    }

    @Test void scoringFailureRollsBackReceiptAndSameAttemptCanRetry() throws Exception {
        Fixture f = fixture(true, false); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        long beforeResults = results.count(), beforeDetails = snapshots.count(), beforeReceipts = count("quiz_submission_receipt");
        try (Connection c = pg.getPostgresDatabase().getConnection(); Statement s = c.createStatement()) {
            s.execute("ALTER TABLE ket_qua_chi_tiet ADD CONSTRAINT idempotency_reject_snapshot CHECK (length(snapshot_json)<1) NOT VALID");
            try { assertEquals(500, post(request, userA).status()); }
            finally { s.execute("ALTER TABLE ket_qua_chi_tiet DROP CONSTRAINT idempotency_reject_snapshot"); }
        }
        assertEquals(beforeResults, results.count()); assertEquals(beforeDetails, snapshots.count());
        assertEquals(beforeReceipts, count("quiz_submission_receipt"));
        Reply retry = post(request, userA); assertEquals(200, retry.status());
        oneCommittedResult(f, retry.body().path("ketQuaId").asLong());
    }

    @Test void replayPreservesScoreOnlyPolicyAndCannotRevealOriginalHiddenAnswers() throws Exception {
        Fixture f = fixture(false, false); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        Reply original = post(request, userA); assertEquals(200, original.status());
        assertTrue(original.body().path("danhSachCauHoi").isEmpty());
        ChuDe topic = topics.findById(f.topic().getId()).orElseThrow(); topic.setHienDapAnSauNop(true); topics.save(topic);
        Reply replay = post(request, userA); assertEquals(200, replay.status()); assertEquals(original.body(), replay.body());
        oneCommittedResult(f, original.body().path("ketQuaId").asLong());
    }

    @Test void disablingReviewAlsoHidesAnswersOnReplayOfPreviouslyVisibleResult() throws Exception {
        Fixture f = fixture(true, false); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        Reply original = post(request, userA); assertEquals(200, original.status());
        assertEquals(1, original.body().path("danhSachCauHoi").size());
        ChuDe topic = topics.findById(f.topic().getId()).orElseThrow(); topic.setHienDapAnSauNop(false); topics.save(topic);
        Reply replay = post(request, userA); assertEquals(200, replay.status());
        assertEquals(original.body().path("ketQuaId"), replay.body().path("ketQuaId"));
        assertTrue(replay.body().path("danhSachCauHoi").isEmpty());
        oneCommittedResult(f, original.body().path("ketQuaId").asLong());
    }

    @Test void anonymousCapabilityRetryAndLegacyClientRemainCompatible() throws Exception {
        Fixture guest = fixture(true, false); Map<String, Object> request = submission(guest, UUID.randomUUID().toString());
        Reply first = post(request, null), retry = post(request, null);
        assertEquals(200, first.status()); assertEquals(first.body(), retry.body());
        long id = first.body().path("ketQuaId").asLong(); assertNull(results.findById(id).orElseThrow().getUserId());
        assertEquals(409, post(request, userA).status()); oneCommittedResult(guest, id);
        Fixture legacy = fixture(true, false); request = submission(legacy, UUID.randomUUID().toString()); request.remove("attemptId");
        Reply old = post(request, userA); assertEquals(200, old.status()); assertEquals(100, old.body().path("diemSo").asInt());
        assertEquals(1L, results.countByChuDeId(legacy.topic().getId()));
    }

    @Test void malformedAttemptIdDoesNotWriteAnyResult() throws Exception {
        Fixture f = fixture(true, false); Map<String, Object> request = submission(f, "invalid-attempt-key");
        long beforeReceipts = count("quiz_submission_receipt");
        assertEquals(400, post(request, userA).status());
        assertEquals(0, results.countByChuDeId(f.topic().getId())); assertEquals(beforeReceipts, count("quiz_submission_receipt"));
    }

    @Test void freshCoordinatorReplaysDatabaseReceiptWithoutRegradingChangedQuestionBank() throws Exception {
        Fixture f = fixture(true, false); Map<String, Object> request = submission(f, UUID.randomUUID().toString());
        Reply original = post(request, userA); assertEquals(200, original.status());
        // A new process has no memory of the first request. A fresh coordinator must use its durable receipt.
        // Making the question temporarily invalid also proves that replay never executes grading again.
        jdbc.update("UPDATE dap_an SET la_dap_an_dung=FALSE WHERE cau_hoi_id=?", f.question().getId());
        QuizSubmissionService fresh = new QuizSubmissionService(play, receipts, em, json, topics);
        NopBaiRequestDTO input = json.convertValue(request, NopBaiRequestDTO.class);
        input.setUserId(userA.getId()); input.setTenNguoiChoi(userA.getHoTen());
        NopBaiResponseDTO replay = new TransactionTemplate(transactions).execute(status -> fresh.nopBai(input));
        assertNotNull(replay); assertEquals(original.body(), json.readTree(json.writeValueAsString(replay)));
        oneCommittedResult(f, original.body().path("ketQuaId").asLong());
    }

    public static class PgCleanup extends org.springframework.test.context.support.AbstractTestExecutionListener {
        @Override public int getOrder() { return 0; }
        @Override public void afterTestClass(org.springframework.test.context.TestContext context) throws Exception { if (pg != null) pg.close(); }
    }
}
