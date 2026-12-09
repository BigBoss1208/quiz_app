package com.quiz.app.repository;

import com.quiz.app.entity.QuizSubmissionReceipt;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface QuizSubmissionReceiptRepository extends JpaRepository<QuizSubmissionReceipt, UUID> {
}
