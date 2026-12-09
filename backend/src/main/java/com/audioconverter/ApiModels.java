package com.audioconverter;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ApiModels {
    private ApiModels() {}

    public record RegisterRequest(String login, String email, String phone, String password, String verificationCode) {}
    public record LoginRequest(String email, String password) {}
    public record RefreshRequest(String refreshToken) {}
    public record EmailCodeRequest(String email) {}
    public record VerifyCodeRequest(String email, String code) {}
    public record AuthResponse(String accessToken, String refreshToken, String email, String role) {}
    public record ProfileResponse(UUID id, String login, String email, String phone, String role, String avatarUrl,
                                  Integer dailyExports, long maxFileBytes) {}
    public record LoginUpdateRequest(String login) {}
    public record EmailUpdateRequest(String email) {}
    public record LimitsUpdateRequest(Integer dailyExports, Long maxFileBytes) {}
    public record UrlRequest(String url) {}
    public record ConversionStats(long total, long succeeded, long failed, long today, long activeTasks) {}
    public record SystemStats(double cpuPercent, long usedMemoryBytes, long totalMemoryBytes, long activeTasks) {}
    public record UserSummary(UUID id, String login, String email, String role, Instant createdAt,
                              Integer dailyExports, long maxFileBytes) {}
    public record UserPage(List<UserSummary> users, long total, boolean hasMore, int nextOffset) {}
    public record QuotaStatus(long exportsUsed, Integer dailyLimit, Long remainingExports,
                              long maxFileBytes, boolean unlimited) {}
    public record ErrorResponse(String message) {}
}
