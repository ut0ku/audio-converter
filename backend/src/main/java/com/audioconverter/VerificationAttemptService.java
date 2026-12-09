package com.audioconverter;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VerificationAttemptService {
    private final JdbcTemplate jdbc;

    public VerificationAttemptService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void increment(String email) {
        jdbc.update("UPDATE email_verification SET attempts = attempts + 1 WHERE email = ?", email);
    }
}
