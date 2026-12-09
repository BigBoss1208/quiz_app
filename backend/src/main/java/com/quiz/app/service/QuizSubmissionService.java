package com.quiz.app.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.quiz.app.dto.NopBaiRequestDTO;
import com.quiz.app.dto.NopBaiResponseDTO;
import com.quiz.app.entity.QuizSubmissionReceipt;
import com.quiz.app.repository.ChuDeRepository;
import com.quiz.app.repository.QuizSubmissionReceiptRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.hibernate.Session;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.PreparedStatement;
import java.util.*;

/** Serializes a keyed submission across processes and atomically persists its public response. */
@Service
@RequiredArgsConstructor
public class QuizSubmissionService {
    private final QuizPlayService play;
    private final QuizSubmissionReceiptRepository receipts;
    private final EntityManager entityManager;
    private final ObjectMapper mapper;
    private final ChuDeRepository topics;

    // READ_COMMITTED is important: a waiting request must see the winning transaction's receipt.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public NopBaiResponseDTO nopBai(NopBaiRequestDTO request) {
        if (request == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thiếu bài làm.");
        String supplied = request.getAttemptId();
        if (supplied == null) return play.nopBai(request); // Existing clients remain compatible.
        UUID attemptId = parseAttemptId(supplied);
        String actorKey = request.getUserId() == null ? "guest" : "user:" + request.getUserId();
        String fingerprint = fingerprint(request);

        // A transaction-scoped database lock works across Render instances and releases on rollback/crash.
        // Hash collisions only serialize unrelated attempts; the UUID primary key remains authoritative.
        long lockKey = attemptId.getMostSignificantBits() ^ attemptId.getLeastSignificantBits();
        entityManager.unwrap(Session.class).doWork(connection -> {
            try (PreparedStatement timeout = connection.prepareStatement("SET LOCAL lock_timeout = '10s'")) {
                timeout.execute();
            }
            try (PreparedStatement lock = connection.prepareStatement("SELECT pg_advisory_xact_lock(?)")) {
                lock.setLong(1, lockKey);
                lock.execute();
            }
        });

        Optional<QuizSubmissionReceipt> existing = receipts.findById(attemptId);
        if (existing.isPresent()) {
            QuizSubmissionReceipt receipt = existing.get();
            // Never reveal whether another actor's attempt exists, its result ID or answer keys.
            if (!actorKey.equals(receipt.getActorKey()) || !fingerprint.equals(receipt.getRequestHash()))
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Mã bài làm đã được sử dụng cho dữ liệu khác. Không tạo thêm kết quả.");
            NopBaiResponseDTO response = decode(receipt.getResponseJson());
            // A replay cannot bypass a subsequently tightened answer-visibility policy.
            boolean allowsReview = topics.findById(request.getChuDeId())
                    .map(topic -> !Boolean.FALSE.equals(topic.getHienDapAnSauNop())).orElse(false);
            if (!allowsReview) response.setDanhSachCauHoi(Collections.emptyList());
            return response;
        }

        NopBaiResponseDTO response = play.nopBai(request);
        QuizSubmissionReceipt receipt = new QuizSubmissionReceipt();
        receipt.setAttemptId(attemptId);
        receipt.setActorKey(actorKey);
        receipt.setRequestHash(fingerprint);
        receipt.setKetQuaId(response.getKetQuaId());
        // Persist only the response the submitter was entitled to see, never the Admin snapshot.
        receipt.setResponseJson(encode(response));
        receipts.saveAndFlush(receipt);
        return response;
    }

    static UUID parseAttemptId(String supplied) {
        if (!supplied.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã bài làm không hợp lệ.");
        return UUID.fromString(supplied);
    }

    /** Timing and display names do not change an attempt's answers; order of questions/sets is immaterial. */
    String fingerprint(NopBaiRequestDTO request) {
        List<AnswerFingerprint> answers = new ArrayList<>();
        if (request.getDanhSachTraLoi() != null) {
            for (NopBaiRequestDTO.CauTraLoiDTO answer : request.getDanhSachTraLoi()) {
                if (answer == null || answer.getCauHoiId() == null)
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Danh sách câu trả lời không hợp lệ.");
                List<Long> choices = answer.getDapAnIds() == null ? null : new ArrayList<>(answer.getDapAnIds());
                if (choices != null) choices.sort(Comparator.nullsFirst(Long::compareTo));
                answers.add(new AnswerFingerprint(answer.getCauHoiId(), answer.getDapAnId(), choices,
                        answer.getCauTraLoiText(), answer.getThuTuTokenIds()));
            }
        }
        answers.sort(Comparator.comparing(AnswerFingerprint::questionId));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(mapper.writeValueAsBytes(new AttemptFingerprint(request.getChuDeId(), answers))));
        } catch (JsonProcessingException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("Không thể xác thực dữ liệu bài làm.", error);
        }
    }

    private record AttemptFingerprint(Long topicId, List<AnswerFingerprint> answers) {}
    private record AnswerFingerprint(Long questionId, Long choice, List<Long> choices, String text, List<Long> tokens) {}

    private String encode(NopBaiResponseDTO response) {
        try { return mapper.writeValueAsString(response); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Không thể lưu xác nhận bài làm.", error); }
    }

    private NopBaiResponseDTO decode(String json) {
        try { return mapper.readValue(json, NopBaiResponseDTO.class); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Không thể đọc xác nhận bài làm.", error); }
    }
}
