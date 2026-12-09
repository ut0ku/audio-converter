package com.audioconverter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class AdminBootstrap implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final String email;
    private final String password;

    public AdminBootstrap(JdbcTemplate jdbc, PasswordEncoder passwords,
                          @Value("${app.admin-email}") String email,
                          @Value("${app.admin-password}") String password) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.email = email;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isBlank() && password.isBlank()) return;
        if (email.isBlank() || password.length() < 12) {
            throw new IllegalStateException("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.");
        }
        var existing = jdbc.query("SELECT id FROM app_user WHERE lower(email) = lower(?)",
                (rs, row) -> rs.getObject("id", UUID.class), email.trim()).stream().findFirst();
        if (existing.isPresent()) {
            jdbc.update("UPDATE app_user SET role = 'ADMIN' WHERE id = ?", existing.get());
            return;
        }
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO app_user(id, login, email, phone, password_hash, role)
                VALUES (?, 'admin', ?, ?, ?, 'ADMIN')
                """, id, email.trim().toLowerCase(java.util.Locale.ROOT), "+000000000000" + id.toString().substring(0, 8),
                passwords.encode(password));
        jdbc.update("INSERT INTO user_profile(user_id) VALUES (?)", id);
        jdbc.update("INSERT INTO user_limits(user_id) VALUES (?)", id);
    }
}
