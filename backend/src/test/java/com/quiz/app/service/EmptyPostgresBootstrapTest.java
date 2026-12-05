package com.quiz.app.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Uses only a disposable local PostgreSQL database, never Render credentials. */
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.sql.init.mode=always",
        "spring.sql.init.schema-locations=classpath:db/bootstrap/empty-postgres.sql",
        "spring.sql.init.encoding=UTF-8",
        "app.production=false", "app.seed.enabled=true",
        "logging.level.root=WARN", "spring.jpa.show-sql=false",
        "logging.level.org.hibernate.SQL=WARN"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@TestExecutionListeners(listeners = EmptyPostgresBootstrapTest.PgCleanup.class,
        mergeMode = TestExecutionListeners.MergeMode.MERGE_WITH_DEFAULTS)
class EmptyPostgresBootstrapTest {
    private static EmbeddedPostgres pg;
    private static final String ADMIN_PASSWORD = UUID.randomUUID().toString();
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcTemplate jdbc;
    @Autowired DataSource dataSource;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) throws Exception {
        pg = EmbeddedPostgres.builder().setServerConfig("listen_addresses", "127.0.0.1").start();
        properties.add("spring.datasource.url", () -> pg.getJdbcUrl("postgres", "postgres"));
        properties.add("spring.datasource.username", () -> "postgres");
        properties.add("spring.datasource.password", () -> "postgres");
        properties.add("jwt.secret", () -> UUID.randomUUID().toString() + UUID.randomUUID());
        properties.add("SEED_ADMIN_PASSWORD", () -> ADMIN_PASSWORD);
    }

    @Test
    void startsWithValidatedSchemaAndBuiltInSubjectsQuestionsAndPrivateAdminPassword() throws Exception {
        // Successful context startup proves SQL init happens before validate for all seven entities.
        assertEquals(7, jdbc.queryForObject("SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'", Integer.class));
        assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM nhom_mon", Integer.class));
        assertEquals(6, jdbc.queryForObject("SELECT count(*) FROM chu_de", Integer.class));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM chu_de WHERE nhom_mon_id IS NULL", Integer.class));
        assertEquals(3, jdbc.queryForObject("SELECT count(DISTINCT loai_cau_hoi) FROM cau_hoi", Integer.class));
        assertTrue(jdbc.queryForObject("SELECT count(*) FROM cau_hoi", Integer.class) >= 100);
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM nhom_mon WHERE ten='Tất cả'", Integer.class));
        String stored = jdbc.queryForObject("SELECT mat_khau FROM nguoi_dung WHERE username='admin'", String.class);
        assertNotEquals(ADMIN_PASSWORD, stored);
        assertTrue(stored.startsWith("$2"));
        login("admin", ADMIN_PASSWORD);
        mvc.perform(get("/api/chude/thongke")).andExpect(status().isOk());
    }

    @Test
    void newUserCanSubmitAndAdminCanReadPersistedSnapshotButUserCannot() throws Exception {
        String username = "bootstrap_" + UUID.randomUUID().toString().replace("-", "");
        String userPassword = UUID.randomUUID().toString();
        JsonNode user = postJson("/api/auth/register", Map.of("username", username,
                "matKhau", userPassword, "hoTen", "Người kiểm tra 中国"), null);
        assertEquals("USER", user.path("vaiTro").asText());
        String userToken = user.path("token").asText();
        long topic = jdbc.queryForObject("SELECT id FROM chu_de WHERE ten_chu_de='Toán học'", Long.class);
        Map<String, Object> correct = jdbc.queryForMap("SELECT q.id AS question_id, a.id AS answer_id FROM cau_hoi q JOIN dap_an a ON a.cau_hoi_id=q.id WHERE q.chu_de_id=? AND a.la_dap_an_dung=TRUE ORDER BY q.id LIMIT 1", topic);
        long question = ((Number) correct.get("question_id")).longValue();
        long answer = ((Number) correct.get("answer_id")).longValue();
        String beforeSubmit = mvc.perform(get("/api/choi/chude/" + topic + "/cauhoi"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(beforeSubmit.contains("laDapAnDung"));
        assertFalse(beforeSubmit.contains("giaiThich"));
        int total = mapper.readTree(beforeSubmit).size();
        JsonNode result = postJson("/api/choi/nopbai", Map.of("chuDeId", topic,
                "userId", -1, "thoiGianLam", 20,
                "danhSachTraLoi", List.of(Map.of("cauHoiId", question, "dapAnId", answer, "thoiGianTraLoi", 20))), userToken);
        assertEquals(1, result.path("soCauDung").asInt());
        assertEquals(0, result.path("soCauSai").asInt());
        assertEquals(total - 1, result.path("soCauChuaTraLoi").asInt());
        assertEquals(100, result.path("diemSo").asInt());
        long resultId = result.path("ketQuaId").asLong();
        assertEquals(user.path("id").asLong(), jdbc.queryForObject("SELECT user_id FROM ket_qua WHERE id=?", Long.class, resultId));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM ket_qua_chi_tiet WHERE ket_qua_id=?", Integer.class, resultId));
        String adminToken = login("admin", ADMIN_PASSWORD).path("token").asText();
        mvc.perform(get("/api/admin/ketqua/" + resultId + "/bai-lam").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coChiTiet").value(true))
                .andExpect(jsonPath("$.username").value(username))
                .andExpect(jsonPath("$.baiLam.soCauDung").value(1))
                .andExpect(jsonPath("$.baiLam.diemSo").value(100))
                .andExpect(jsonPath("$.baiLam.danhSachCauHoi.length()").value(total));
        mvc.perform(get("/api/admin/ketqua/" + resultId + "/bai-lam").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/ketqua/" + resultId + "/bai-lam"))
                .andExpect(status().isForbidden());
    }

    @Test
    void rerunAbortsBeforeChangingAnyExistingRows() throws Exception {
        List<Integer> before = counts();
        ResourceDatabasePopulator populator = new ResourceDatabasePopulator(new ClassPathResource("db/bootstrap/empty-postgres.sql"));
        populator.setSqlScriptEncoding("UTF-8");
        try (Connection connection = dataSource.getConnection()) {
            try {
                assertThrows(org.springframework.jdbc.datasource.init.ScriptStatementFailedException.class,
                        () -> populator.populate(connection));
            } finally {
                // The explicit BEGIN in the rejected script leaves this test connection aborted.
                try (var statement = connection.createStatement()) { statement.execute("ROLLBACK"); }
            }
        }
        assertEquals(before, counts());
    }

    private List<Integer> counts() {
        return List.of("nguoi_dung", "nhom_mon", "chu_de", "cau_hoi", "dap_an", "ket_qua", "ket_qua_chi_tiet")
                .stream().map(table -> jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class)).toList();
    }

    private JsonNode login(String username, String password) throws Exception {
        return postJson("/api/auth/login", Map.of("username", username, "matKhau", password), null);
    }

    private JsonNode postJson(String path, Object value, String token) throws Exception {
        var request = post(path).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(value));
        if (token != null) request.header("Authorization", "Bearer " + token);
        return mapper.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
    }

    public static class PgCleanup extends org.springframework.test.context.support.AbstractTestExecutionListener {
        @Override public int getOrder() { return 0; }
        @Override public void afterTestClass(org.springframework.test.context.TestContext context) throws Exception {
            if (pg != null) pg.close();
        }
    }
}
