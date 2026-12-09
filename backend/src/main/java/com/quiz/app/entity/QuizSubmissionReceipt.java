package com.quiz.app.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

/** Durable receipt for one submitted attempt; never exposed by public entity serialization. */
@Entity
@Table(name = "quiz_submission_receipt")
@Getter @Setter
public class QuizSubmissionReceipt {
    @Id
    @Column(name = "attempt_id", nullable = false, updatable = false, columnDefinition = "uuid")
    private UUID attemptId;

    @Column(name = "actor_key", nullable = false, updatable = false, length = 80)
    private String actorKey;

    @Column(name = "request_hash", nullable = false, updatable = false, length = 64)
    private String requestHash;

    @Column(name = "ket_qua_id", nullable = false, updatable = false, unique = true)
    private Long ketQuaId;

    @Column(name = "response_json", nullable = false, updatable = false, columnDefinition = "text")
    private String responseJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
