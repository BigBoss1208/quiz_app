package com.quiz.app.service;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.Test;
import java.nio.file.*;
import java.sql.*;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class SubmissionIdempotencyMigrationTest {
    @Test void additiveMigrationCanRunTwiceWithoutChangingLegacyDataAndEnforcesReceiptIntegrity() throws Exception {
        try (var pg = EmbeddedPostgres.builder().setServerConfig("listen_addresses", "127.0.0.1").start();
             var connection = pg.getPostgresDatabase().getConnection(); var sql = connection.createStatement()) {
            sql.execute("CREATE TABLE nguoi_dung(id BIGINT PRIMARY KEY, username TEXT, mat_khau TEXT); "
                    + "CREATE TABLE chu_de(id BIGINT PRIMARY KEY, ten_chu_de TEXT); "
                    + "CREATE TABLE cau_hoi(id BIGINT PRIMARY KEY, noi_dung_cau_hoi TEXT); "
                    + "CREATE TABLE dap_an(id BIGINT PRIMARY KEY, noi_dung TEXT); "
                    + "CREATE TABLE ket_qua(id BIGINT PRIMARY KEY, diem_so INT, ten_nguoi_choi TEXT); "
                    + "CREATE TABLE ket_qua_chi_tiet(ket_qua_id BIGINT PRIMARY KEY, snapshot_json TEXT); "
                    + "INSERT INTO nguoi_dung VALUES(1,'legacy_admin','unchanged-hash'); "
                    + "INSERT INTO chu_de VALUES(1,'Chủ đề cũ 中国'); "
                    + "INSERT INTO cau_hoi VALUES(1,'Câu hỏi Việt Nam'); "
                    + "INSERT INTO dap_an VALUES(1,'Đáp án 原'); "
                    + "INSERT INTO ket_qua VALUES(1,280,'Người cũ 中国'),(2,100,'Existing result'); "
                    + "INSERT INTO ket_qua_chi_tiet VALUES(1,'{\"legacy\":\"giữ nguyên 中国\"}')");
            String[] tables = {"nguoi_dung", "chu_de", "cau_hoi", "dap_an", "ket_qua", "ket_qua_chi_tiet"};
            var before = new java.util.LinkedHashMap<String, String>();
            for (String table : tables) before.put(table, dump(sql, table));
            String migration = Files.readString(Path.of("src/main/resources/db/migration/V20261209__submission_idempotency.sql"));
            sql.execute(migration); sql.execute(migration);
            for (String table : tables) assertEquals(before.get(table), dump(sql, table), table + " must remain unchanged");
            try (ResultSet rows = sql.executeQuery("SELECT count(*) FROM quiz_submission_receipt")) { rows.next(); assertEquals(0, rows.getInt(1)); }
            String attempt = UUID.randomUUID().toString();
            String row = "'" + attempt + "','user:1','" + "a".repeat(64) + "',1,'{\"ketQuaId\":1}'";
            sql.execute("INSERT INTO quiz_submission_receipt(attempt_id,actor_key,request_hash,ket_qua_id,response_json) VALUES(" + row + ")");
            assertThrows(SQLException.class, () -> sql.execute("INSERT INTO quiz_submission_receipt(attempt_id,actor_key,request_hash,ket_qua_id,response_json) VALUES(" + row + ")"));
            assertThrows(SQLException.class, () -> insert(sql, UUID.randomUUID(), "a".repeat(64), 1));
            assertThrows(SQLException.class, () -> insert(sql, UUID.randomUUID(), "a".repeat(64), 999));
            assertThrows(SQLException.class, () -> insert(sql, UUID.randomUUID(), "not-sha256", 2));
            // Re-running on a populated receipt table preserves the committed original response.
            String receipt = dump(sql, "quiz_submission_receipt"); sql.execute(migration);
            assertEquals(receipt, dump(sql, "quiz_submission_receipt"));
            for (String table : tables) assertEquals(before.get(table), dump(sql, table));
        }
    }
    static void insert(Statement sql, UUID attempt, String hash, long resultId) throws SQLException {
        sql.execute("INSERT INTO quiz_submission_receipt(attempt_id,actor_key,request_hash,ket_qua_id,response_json) VALUES('"
                + attempt + "','guest','" + hash + "'," + resultId + ",'{}')");
    }
    static String dump(Statement sql, String table) throws SQLException {
        try (ResultSet rows = sql.executeQuery("SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text,'[]') FROM " + table + " t")) {
            rows.next(); return rows.getString(1);
        }
    }
}
