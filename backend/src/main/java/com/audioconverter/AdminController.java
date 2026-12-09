package com.audioconverter;

import com.audioconverter.ApiModels.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.lang.management.ManagementFactory;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final ConversionService conversions;

    public AdminController(AuthService auth, JdbcTemplate jdbc, ConversionService conversions) {
        this.auth = auth;
        this.jdbc = jdbc;
        this.conversions = conversions;
    }

    @GetMapping("/users")
    public UserPage users(@RequestHeader(value = "Authorization", required = false) String authorization,
                          @RequestParam(defaultValue = "") String search,
                          @RequestParam(defaultValue = "0") int offset,
                          @RequestParam(defaultValue = "6") int limit) {
        requireAdmin(authorization);
        if (offset < 0 || limit < 1 || limit > 10) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Некорректные параметры страницы пользователей.");
        }
        String query = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        String pattern = "%" + query + "%";
        long total = jdbc.queryForObject("""
                SELECT count(*)
                FROM app_user u
                WHERE (? = '' OR u.login ILIKE ? OR u.email ILIKE ?)
                """, Long.class, query, pattern, pattern);
        List<UserSummary> users = jdbc.query("""
                SELECT u.id, u.login, u.email, u.role, u.created_at, l.daily_exports, l.max_file_bytes
                FROM app_user u JOIN user_limits l ON l.user_id = u.id
                WHERE (? = '' OR u.login ILIKE ? OR u.email ILIKE ?)
                ORDER BY u.created_at DESC, u.id ASC
                LIMIT ? OFFSET ?
                """, (rs, row) -> new UserSummary(rs.getObject("id", UUID.class), rs.getString("login"),
                rs.getString("email"), rs.getString("role"), rs.getTimestamp("created_at").toInstant(),
                (Integer) rs.getObject("daily_exports"),
                AuthService.effectiveMaxBytes(rs.getString("role"), (Long) rs.getObject("max_file_bytes"))),
                query, pattern, pattern, limit, offset);
        int nextOffset = offset + users.size();
        return new UserPage(users, total, nextOffset < total, nextOffset);
    }

    @PatchMapping("/users/{id}/limits")
    public UserSummary updateLimits(@RequestHeader(value = "Authorization", required = false) String authorization,
                                    @PathVariable UUID id, @RequestBody LimitsUpdateRequest request) {
        requireAdmin(authorization);
        if (request.dailyExports() != null && (request.dailyExports() < 0 || request.dailyExports() > 100_000)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Лимит экспортов должен быть от 0 до 100000.");
        }
        if (request.maxFileBytes() != null && (request.maxFileBytes() <= 0 || request.maxFileBytes() > 150L * 1024 * 1024)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Размер файла должен быть больше 0 и не превышать 150 МБ.");
        }
        if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE id = ?", Integer.class, id) == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден.");
        }
        jdbc.update("UPDATE user_limits SET daily_exports = ?, max_file_bytes = ? WHERE user_id = ?",
                request.dailyExports(), request.maxFileBytes(), id);
        return findUser(id);
    }

    @PatchMapping("/users/{id}/email")
    public UserSummary updateEmail(@RequestHeader(value = "Authorization", required = false) String authorization,
                                   @PathVariable UUID id, @RequestBody EmailUpdateRequest request) {
        requireAdmin(authorization);
        String email = request.email() == null ? "" : request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Введите корректный email.");
        }
        if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE lower(email) = lower(?) AND id <> ?",
                Integer.class, email, id) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Этот email уже используется.");
        }
        int changed = jdbc.update("UPDATE app_user SET email = ? WHERE id = ?", email, id);
        if (changed == 0) throw new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден.");
        return findUser(id);
    }

    @GetMapping("/stats")
    public ConversionStats stats(@RequestHeader(value = "Authorization", required = false) String authorization) {
        requireAdmin(authorization);
        return conversions.stats();
    }

    @GetMapping("/system")
    public SystemStats system(@RequestHeader(value = "Authorization", required = false) String authorization) {
        requireAdmin(authorization);
        long totalMemory = Runtime.getRuntime().maxMemory();
        long usedMemory = Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory();
        double cpu = 0;
        var bean = ManagementFactory.getOperatingSystemMXBean();
        if (bean instanceof com.sun.management.OperatingSystemMXBean extended) {
            double load = extended.getCpuLoad();
            if (load >= 0) cpu = Math.min(100, load * 100);
            totalMemory = extended.getTotalMemorySize();
            usedMemory = totalMemory - extended.getFreeMemorySize();
        }
        return new SystemStats(cpu, usedMemory, totalMemory, conversions.activeTasks());
    }

    private UUID requireAdmin(String authorization) {
        UUID userId = auth.requireUser(authorization);
        auth.requireAdmin(userId);
        return userId;
    }

    private UserSummary findUser(UUID id) {
        return jdbc.queryForObject("""
                SELECT u.id, u.login, u.email, u.role, u.created_at, l.daily_exports, l.max_file_bytes
                FROM app_user u JOIN user_limits l ON l.user_id = u.id
                WHERE u.id = ?
                """, (rs, row) -> new UserSummary(rs.getObject("id", UUID.class), rs.getString("login"),
                rs.getString("email"), rs.getString("role"), rs.getTimestamp("created_at").toInstant(),
                (Integer) rs.getObject("daily_exports"),
                AuthService.effectiveMaxBytes(rs.getString("role"), (Long) rs.getObject("max_file_bytes"))), id);
    }
}
