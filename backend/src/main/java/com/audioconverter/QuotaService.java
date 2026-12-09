package com.audioconverter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.audioconverter.ApiModels.QuotaStatus;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

@Service
public class QuotaService {
    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final long guestMaxBytes;

    public QuotaService(JdbcTemplate jdbc, AuthService auth,
                        @Value("${app.max-source-bytes}") long guestMaxBytes) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.guestMaxBytes = guestMaxBytes;
    }

    public long maxFileBytes(UUID userId) {
        if (userId == null) return 50L * 1024 * 1024;
        AuthService.User user = auth.user(userId);
        Long custom = jdbc.query("SELECT max_file_bytes FROM user_limits WHERE user_id = ?",
                (rs, row) -> (Long) rs.getObject(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        return AuthService.effectiveMaxBytes(user.role(), custom);
    }

    public long maxFileBytesForGuest() {
        return Math.min(guestMaxBytes, 50L * 1024 * 1024);
    }

    public QuotaStatus status(UUID userId, String guestKey) {
        String bucket;
        int limit;
        long maxBytes;
        boolean unlimited = false;
        if (userId == null) {
            if (guestKey == null || !guestKey.matches("^[A-Za-z0-9_-]{16,80}$")) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Не удалось определить гостевую сессию.");
            }
            bucket = "g:" + guestKey;
            limit = 5;
            maxBytes = maxFileBytesForGuest();
        } else {
            bucket = "u:" + userId;
            AuthService.User user = auth.user(userId);
            Integer customLimit = jdbc.query("SELECT daily_exports FROM user_limits WHERE user_id = ?",
                    (rs, row) -> (Integer) rs.getObject(1), userId).stream()
                    .filter(java.util.Objects::nonNull).findFirst().orElse(null);
            limit = customLimit == null ? 50 : customLimit;
            maxBytes = maxFileBytes(userId);
            unlimited = "ADMIN".equals(user.role());
        }
        Long used = jdbc.queryForObject("""
                SELECT COALESCE(MAX(exports), 0)
                FROM daily_usage
                WHERE bucket_key = ? AND usage_date = ?
                """, Long.class, bucket, LocalDate.now(ZoneOffset.UTC));
        long exportsUsed = used == null ? 0 : used;
        if (unlimited) return new QuotaStatus(exportsUsed, null, null, maxBytes, true);
        return new QuotaStatus(exportsUsed, limit, Math.max(0, limit - exportsUsed), maxBytes, false);
    }

    @Transactional
    public void reserve(UUID userId, String guestKey) {
        String bucket = userId == null ? "g:" + guestKey : "u:" + userId;
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext(?))", Object.class, bucket);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        jdbc.update("""
                INSERT INTO daily_usage(bucket_key, usage_date, exports) VALUES (?, ?, 0)
                ON CONFLICT (bucket_key, usage_date) DO NOTHING
                """, bucket, today);
        Integer used = jdbc.queryForObject(
                "SELECT exports FROM daily_usage WHERE bucket_key = ? AND usage_date = ? FOR UPDATE",
                Integer.class, bucket, today);
        int limit;
        if (userId == null) {
            limit = 5;
        } else {
            AuthService.User user = auth.user(userId);
            if ("ADMIN".equals(user.role())) return;
            Integer custom = jdbc.query("SELECT daily_exports FROM user_limits WHERE user_id = ?",
                    (rs, row) -> (Integer) rs.getObject(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
            limit = custom == null ? 50 : custom;
        }
        if (used != null && used >= limit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Дневной лимит экспортов исчерпан.");
        }
        jdbc.update("UPDATE daily_usage SET exports = exports + 1 WHERE bucket_key = ? AND usage_date = ?",
                bucket, today);
    }

    @Transactional
    public void release(UUID userId, String guestKey) {
        String bucket = userId == null ? "g:" + guestKey : "u:" + userId;
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext(?))", Object.class, bucket);
        jdbc.update("""
                UPDATE daily_usage SET exports = GREATEST(exports - 1, 0)
                WHERE bucket_key = ? AND usage_date = ?
                """, bucket, LocalDate.now(ZoneOffset.UTC));
    }
}
