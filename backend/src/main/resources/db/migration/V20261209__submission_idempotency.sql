-- Additive migration. Apply only after a verified backup and explicit Production approval.
-- Existing results, users, question banks and submission snapshots are not rewritten or backfilled.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public;
CREATE TABLE IF NOT EXISTS quiz_submission_receipt (
    attempt_id UUID PRIMARY KEY,
    actor_key VARCHAR(80) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    ket_qua_id BIGINT NOT NULL UNIQUE,
    response_json TEXT NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_quiz_submission_receipt_result FOREIGN KEY (ket_qua_id)
        REFERENCES ket_qua(id) ON DELETE CASCADE,
    CONSTRAINT ck_quiz_submission_request_hash CHECK (request_hash ~ '^[0-9a-f]{64}$')
);
COMMIT;
