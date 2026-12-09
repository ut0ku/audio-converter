package com.audioconverter;

import com.audioconverter.ApiModels.AuthResponse;
import com.audioconverter.ApiModels.ProfileResponse;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

import static com.audioconverter.ApiModels.*;

@Service
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final RowMapper<User> USER_ROW = (rs, row) -> new User(
            rs.getObject("id", UUID.class), rs.getString("login"), rs.getString("email"),
            rs.getString("phone"), rs.getString("password_hash"), rs.getString("role"));

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final JavaMailSender mailSender;
    private final JavaMailSender localMailSender;
    private final VerificationAttemptService verificationAttempts;
    private final String jwtSecret;
    private final long accessMinutes;
    private final long refreshDays;
    private final String emailFrom;
    private SecretKey signingKey;

    public AuthService(
            JdbcTemplate jdbc,
            PasswordEncoder passwords,
            JavaMailSender mailSender,
            @Qualifier("localMailSender") JavaMailSender localMailSender,
            VerificationAttemptService verificationAttempts,
            @Value("${app.jwt-secret}") String jwtSecret,
            @Value("${app.access-token-minutes}") long accessMinutes,
            @Value("${app.refresh-token-days}") long refreshDays,
            @Value("${app.email-from}") String emailFrom) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.mailSender = mailSender;
        this.localMailSender = localMailSender;
        this.verificationAttempts = verificationAttempts;
        this.jwtSecret = jwtSecret;
        this.accessMinutes = accessMinutes;
        this.refreshDays = refreshDays;
        this.emailFrom = emailFrom;
    }

    @PostConstruct
    void initializeKey() {
        byte[] key = jwtSecret.getBytes(StandardCharsets.UTF_8);
        if (key.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 bytes.");
        signingKey = Keys.hmacShaKeyFor(key);
    }

    public void sendVerificationCode(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Введите корректный email.");
        }
        if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE lower(email) = lower(?)", Long.class, email) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Аккаунт с таким email уже существует.");
        }
        Integer recent = jdbc.queryForObject(
                "SELECT count(*) FROM email_verification WHERE email = ? AND sent_at > now() - interval '60 seconds'",
                Integer.class, email);
        if (recent != null && recent > 0) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Повторно запросить код можно через минуту.");
        }
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        jdbc.update("""
                INSERT INTO email_verification(email, code_hash, expires_at, attempts, sent_at)
                VALUES (?, ?, now() + interval '10 minutes', 0, now())
                ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash,
                  expires_at = EXCLUDED.expires_at, attempts = 0, sent_at = now()
                """, email, hashCode(email, code));
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, StandardCharsets.UTF_8.name());
            helper.setFrom(emailFrom);
            helper.setTo(email);
            helper.setSubject("Код подтверждения — Audio Converter");
            helper.setText("Ваш код подтверждения: " + code + "\nКод действует 10 минут.", false);
            mailSender.send(message);

            MimeMessage localMessage = localMailSender.createMimeMessage();
            MimeMessageHelper localHelper = new MimeMessageHelper(localMessage, StandardCharsets.UTF_8.name());
            localHelper.setFrom(emailFrom);
            localHelper.setTo(email);
            localHelper.setSubject("Код подтверждения — Audio Converter");
            localHelper.setText("Ваш код подтверждения: " + code + "\nКод действует 10 минут.", false);
            localMailSender.send(localMessage);
        } catch (MessagingException | RuntimeException exception) {
            jdbc.update("DELETE FROM email_verification WHERE email = ?", email);
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Не удалось отправить письмо. Попробуйте позже.");
        }
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String login = request.login() == null ? "" : request.login().trim();
        String email = normalizeEmail(request.email());
        String phone = request.phone() == null ? "" : request.phone().trim();
        String password = request.password() == null ? "" : request.password();
        if (!login.matches("^[\\p{L}\\p{N}_.-]{3,32}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Логин: от 3 до 32 символов, буквы, цифры, точка, дефис или _.");
        }
        if (phone.replaceAll("\\D", "").length() < 10 || phone.length() > 32) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Введите корректный номер телефона.");
        }
        validatePassword(password);
        validateEmailCode(email, request.verificationCode());
        if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE lower(login) = lower(?) OR lower(email) = lower(?) OR phone = ?",
                Integer.class, login, email, phone) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Логин, email или телефон уже используются.");
        }
        UUID userId = UUID.randomUUID();
        jdbc.update("INSERT INTO app_user(id, login, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)",
                userId, login, email, phone, passwords.encode(password));
        jdbc.update("INSERT INTO user_profile(user_id) VALUES (?)", userId);
        jdbc.update("INSERT INTO user_limits(user_id) VALUES (?)", userId);
        jdbc.update("DELETE FROM email_verification WHERE email = ?", email);
        return createSession(new User(userId, login, email, phone, "", "USER"));
    }

    public AuthResponse login(LoginRequest request) {
        String email = normalizeEmail(request.email());
        User user = jdbc.query("SELECT * FROM app_user WHERE lower(email) = lower(?) AND enabled = true",
                USER_ROW, email).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Неверный email или пароль."));
        if (!passwords.matches(request.password() == null ? "" : request.password(), user.passwordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Неверный email или пароль.");
        }
        return createSession(user);
    }

    @Transactional
    public void verifyEmailCode(String rawEmail, String code) {
        validateEmailCode(normalizeEmail(rawEmail), code);
    }

    @Transactional
    public AuthResponse refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.length() < 32) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Сессия истекла. Войдите снова.");
        }
        String tokenHash = sha256(rawRefreshToken);
        User user = jdbc.query("""
                SELECT u.* FROM refresh_token t JOIN app_user u ON u.id = t.user_id
                WHERE t.token_hash = ? AND t.expires_at > now() AND u.enabled = true FOR UPDATE OF t
                """, USER_ROW, tokenHash).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Сессия истекла. Войдите снова."));
        jdbc.update("DELETE FROM refresh_token WHERE token_hash = ?", tokenHash);
        return createSession(user);
    }

    public void logout(String rawRefreshToken) {
        if (rawRefreshToken != null) jdbc.update("DELETE FROM refresh_token WHERE token_hash = ?", sha256(rawRefreshToken));
    }

    public UUID requireUser(String authorization) {
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Войдите в аккаунт.");
        }
        try {
            Claims claims = Jwts.parser().verifyWith(signingKey).build()
                    .parseSignedClaims(authorization.substring(7)).getPayload();
            UUID id = UUID.fromString(claims.getSubject());
            if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE id = ? AND enabled = true", Integer.class, id) == 0) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "Аккаунт недоступен.");
            }
            return id;
        } catch (ApiException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Сессия истекла. Войдите снова.");
        }
    }

    public UUID optionalUser(String authorization) {
        return authorization == null || authorization.isBlank() ? null : requireUser(authorization);
    }

    public void requireAdmin(UUID userId) {
        String role = jdbc.query("SELECT role FROM app_user WHERE id = ? AND enabled = true",
                (rs, row) -> rs.getString(1), userId).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Войдите в аккаунт."));
        if (!"ADMIN".equals(role)) throw new ApiException(HttpStatus.FORBIDDEN, "Недостаточно прав.");
    }

    public ProfileResponse profile(UUID userId) {
        return jdbc.query("""
                SELECT u.id, u.login, u.email, u.phone, u.role, p.avatar_path,
                  l.daily_exports, l.max_file_bytes
                FROM app_user u JOIN user_profile p ON p.user_id = u.id
                JOIN user_limits l ON l.user_id = u.id WHERE u.id = ?
                """, (rs, row) -> new ProfileResponse(
                rs.getObject("id", UUID.class), rs.getString("login"), rs.getString("email"),
                rs.getString("phone"), rs.getString("role"),
                rs.getString("avatar_path") == null ? null : "/api/profile/avatar",
                rs.getObject("daily_exports") == null ? null : rs.getInt("daily_exports"),
                effectiveMaxBytes(rs.getString("role"), rs.getObject("max_file_bytes") == null ? null : rs.getLong("max_file_bytes"))),
                userId).stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Профиль не найден."));
    }

    public User user(UUID userId) {
        return jdbc.query("SELECT * FROM app_user WHERE id = ?", USER_ROW, userId).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден."));
    }

    public void validateEmailCode(String email, String code) {
        var matches = jdbc.query("""
                SELECT code_hash, expires_at, attempts FROM email_verification WHERE email = ?
                """, (rs, row) -> new Verification(rs.getString("code_hash"), rs.getTimestamp("expires_at").toInstant(),
                rs.getInt("attempts")), email);
        if (matches.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Сначала запросите код подтверждения.");
        Verification verification = matches.getFirst();
        if (verification.expiresAt().isBefore(Instant.now()) || verification.attempts() >= 5) {
            jdbc.update("DELETE FROM email_verification WHERE email = ?", email);
            throw new ApiException(HttpStatus.BAD_REQUEST, "Код истёк. Запросите новый.");
        }
        if (code == null || !MessageDigest.isEqual(
                verification.codeHash().getBytes(StandardCharsets.UTF_8),
                hashCode(email, code).getBytes(StandardCharsets.UTF_8))) {
            verificationAttempts.increment(email);
            throw new ApiException(HttpStatus.BAD_REQUEST, "Неверный код подтверждения.");
        }
    }

    public static long effectiveMaxBytes(String role, Long custom) {
        if ("ADMIN".equals(role)) return 150L * 1024 * 1024;
        return custom != null ? custom : ("USER".equals(role) ? 150L : 50L) * 1024 * 1024;
    }

    private AuthResponse createSession(User user) {
        Instant now = Instant.now();
        String access = Jwts.builder().subject(user.id().toString()).claim("role", user.role())
                .issuedAt(java.util.Date.from(now)).expiration(java.util.Date.from(now.plus(Duration.ofMinutes(accessMinutes))))
                .signWith(signingKey).compact();
        byte[] refreshBytes = new byte[48];
        RANDOM.nextBytes(refreshBytes);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(refreshBytes);
        jdbc.update("INSERT INTO refresh_token(id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
                UUID.randomUUID(), user.id(), sha256(refresh),
                java.sql.Timestamp.from(now.plus(Duration.ofDays(refreshDays))));
        return new AuthResponse(access, refresh, user.email(), user.role());
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static void validatePassword(String password) {
        if (password.length() < 8 || password.length() > 72) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Пароль должен содержать от 8 до 72 символов.");
        }
    }

    private static String hashCode(String email, String code) {
        return sha256(email + ":" + code);
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException("SHA-256 is unavailable.", exception);
        }
    }

    public record User(UUID id, String login, String email, String phone, String passwordHash, String role) {}
    private record Verification(String codeHash, Instant expiresAt, int attempts) {}
}
