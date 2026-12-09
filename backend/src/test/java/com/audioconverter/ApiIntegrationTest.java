package com.audioconverter;

import com.audioconverter.ApiModels.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("audioconverter")
            .withUsername("audio")
            .withPassword("audio");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("app.admin-email", () -> "admin@test.test");
        registry.add("app.admin-password", () -> "adminpassword123");
        registry.add("smtp.host", () -> "localhost");
        registry.add("smtp.port", () -> "1025");
        registry.add("smtp.auth", () -> "false");
        registry.add("smtp.starttls", () -> "false");
    }

    @Autowired
    private TestRestTemplate rest;
    @Autowired
    private WebApplicationContext wac;
    @Autowired
    private JdbcTemplate jdbc;

    private MockMvc mockMvc;
    private String accessToken;
    private String guestKey = "guest-session-0123456789";

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(wac).build();
        accessToken = null;
    }

    // ---------- Auth ----------
    @Test
    void registerAndLoginFlow() {
        // Register
        RegisterRequest reg = new RegisterRequest("testuser", "user@test.test", "+79001234567", "Password123!", "code123");
        ResponseEntity<AuthResponse> regResp = rest.postForEntity("/api/auth/register", reg, AuthResponse.class);
        assertEquals(HttpStatus.OK.value(), regResp.getStatusCodeValue());

        // Login
        LoginRequest login = new LoginRequest("user@test.test", "Password123!");
        ResponseEntity<AuthResponse> loginResp = rest.postForEntity("/api/auth/login", login, AuthResponse.class);
        assertEquals(HttpStatus.OK.value(), loginResp.getStatusCodeValue());
        assertNotNull(loginResp.getBody());
        accessToken = loginResp.getBody().accessToken();
    }

    @Test
    void loginWithInvalidCredentials() {
        LoginRequest login = new LoginRequest("user@test.test", "wrongpassword");
        ResponseEntity<String> resp = rest.postForEntity("/api/auth/login", login, String.class);
        assertEquals(HttpStatus.UNAUTHORIZED.value(), resp.getStatusCodeValue());
    }

    // ---------- Profile ----------
    @Test
    void profileRequiresAuth() {
        ResponseEntity<String> resp = rest.getForEntity("/api/profile", String.class);
        assertEquals(HttpStatus.UNAUTHORIZED.value(), resp.getStatusCodeValue());
    }

    @Test
    void profileWithAuth() {
        loginAsTestUser();
        HttpHeaders headers = authHeaders(accessToken);
        ResponseEntity<ProfileResponse> resp = rest.exchange("/api/profile", HttpMethod.GET, new HttpEntity<>(headers), ProfileResponse.class);
        assertEquals(HttpStatus.OK.value(), resp.getStatusCodeValue());
        assertNotNull(resp.getBody());
        assertEquals("testuser", resp.getBody().login());
    }

    // ---------- Source ----------
    @Test
    void sourceRequiresAuth() {
        UrlRequest urlReq = new UrlRequest("https://www.w3schools.com/html/horse.mp3");
        ResponseEntity<String> resp = rest.postForEntity("/api/source", urlReq, String.class);
        assertEquals(HttpStatus.UNAUTHORIZED.value(), resp.getStatusCodeValue());
    }

    @Test
    void sourceWithValidDirectUrl() {
        loginAsTestUser();
        UrlRequest urlReq = new UrlRequest("https://www.w3schools.com/html/horse.mp3");
        HttpHeaders headers = authHeaders(accessToken);
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<byte[]> resp = rest.exchange("/api/source", HttpMethod.POST, new HttpEntity<>(urlReq, headers), byte[].class);
        assertEquals(HttpStatus.OK.value(), resp.getStatusCodeValue());
        assertNotNull(resp.getBody());
        assertTrue(resp.getBody().length > 0);
    }

    @Test
    void sourceWithInvalidUrl() {
        loginAsTestUser();
        UrlRequest urlReq = new UrlRequest("not-a-url");
        HttpHeaders headers = authHeaders(accessToken);
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> resp = rest.exchange("/api/source", HttpMethod.POST, new HttpEntity<>(urlReq, headers), String.class);
        assertEquals(HttpStatus.BAD_REQUEST.value(), resp.getStatusCodeValue());
    }

    // ---------- Convert ----------
    @Test
    void convertRequiresFile() {
        ResponseEntity<String> resp = rest.postForEntity("/api/convert?format=MP3", null, String.class);
        assertTrue(resp.getStatusCode().is4xxClientError() || resp.getStatusCode().is5xxServerError());
    }

    @Test
    void convertValidFile() {
        loginAsTestUser();
        MockMultipartFile file = new MockMultipartFile("file", "test.mp3", "audio/mpeg",
                new byte[]{1, 2, 3, 4, 5});
        HttpHeaders headers = authHeaders(accessToken);
        // Use multipart via TestRestTemplate exchange
        org.springframework.util.MultiValueMap<String, Object> body = new org.springframework.util.LinkedMultiValueMap<>();
        body.add("file", file.getResource());
        body.add("format", "MP3");
        body.add("quality", "192");
        ResponseEntity<byte[]> resp = rest.exchange("/api/convert", HttpMethod.POST, new HttpEntity<>(body, headers), byte[].class);
        assertEquals(HttpStatus.OK.value(), resp.getStatusCodeValue());
        assertNotNull(resp.getBody());
    }

    @Test
    void convertUnsupportedFormat() {
        loginAsTestUser();
        MockMultipartFile file = new MockMultipartFile("file", "test.wav", "audio/wav", new byte[]{1});
        org.springframework.util.MultiValueMap<String, Object> body = new org.springframework.util.LinkedMultiValueMap<>();
        body.add("file", file.getResource());
        body.add("format", "AVI");
        HttpHeaders headers = authHeaders(accessToken);
        ResponseEntity<String> resp = rest.exchange("/api/convert", HttpMethod.POST, new HttpEntity<>(body, headers), String.class);
        assertEquals(HttpStatus.BAD_REQUEST.value(), resp.getStatusCodeValue());
    }

    // ---------- Admin ----------
    @Test
    void adminEndpointsRequireAdmin() {
        loginAsTestUser();
        HttpHeaders headers = authHeaders(accessToken);
        ResponseEntity<String> resp = rest.exchange("/api/admin/stats", HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertEquals(HttpStatus.FORBIDDEN.value(), resp.getStatusCodeValue());
    }

    // ---------- Helpers ----------
    private void loginAsTestUser() {
        if (accessToken != null) return;
        // Try to register (may fail if already exists, ignore)
        RegisterRequest reg = new RegisterRequest("testuser", "user@test.test", "+79001234567", "Password123!", "code123");
        rest.postForEntity("/api/auth/register", reg, AuthResponse.class);

        LoginRequest login = new LoginRequest("user@test.test", "Password123!");
        ResponseEntity<AuthResponse> resp = rest.postForEntity("/api/auth/login", login, AuthResponse.class);
        assertTrue(resp.getStatusCode().is2xxSuccessful());
        accessToken = resp.getBody().accessToken();
    }

    private HttpHeaders authHeaders(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }
}
