package com.audioconverter;

import com.audioconverter.ApiModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@Tag(name = "Audio Converter API", description = "Конвертация и скачивание аудио, аутентификация, профиль, админ")
public class ApiController {
    private static final long AVATAR_MAX_BYTES = 2L * 1024 * 1024;
    private final AuthService auth;
    private final ConversionService conversions;
    private final QuotaService quotas;
    private final JdbcTemplate jdbc;
    private final Path avatarDirectory;

    public ApiController(AuthService auth, ConversionService conversions, QuotaService quotas, JdbcTemplate jdbc,
                         @Value("${app.avatar-dir}") String avatarDirectory) throws IOException {
        this.auth = auth;
        this.conversions = conversions;
        this.quotas = quotas;
        this.jdbc = jdbc;
        this.avatarDirectory = Path.of(avatarDirectory).toAbsolutePath().normalize();
        Files.createDirectories(this.avatarDirectory);
    }

    @GetMapping("/quota")
    @Operation(summary = "Получить квоту", description = "Возвращает текущие лимиты и использование для пользователя или гостя.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Квота получена", content = @Content(schema = @Schema(implementation = QuotaStatus.class))),
            @ApiResponse(responseCode = "401", description = "Не авторизован")
    })
    public QuotaStatus quota(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
                             @RequestHeader(value = "X-Guest-Key", required = false) String guestKey) {
        return quotas.status(auth.optionalUser(authorization), guestKey);
    }

    @PostMapping("/auth/email-code")
    public ResponseEntity<Void> sendEmailCode(@Valid @RequestBody EmailCodeRequest request) {
        auth.sendVerificationCode(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/auth/verify-code")
    public ResponseEntity<Void> verifyEmailCode(@RequestBody VerifyCodeRequest request) {
        auth.verifyEmailCode(request.email(), request.code());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/auth/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return auth.register(request);
    }

    @PostMapping("/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return auth.login(request);
    }

    @PostMapping("/auth/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return auth.refresh(request.refreshToken());
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<Void> logout(@RequestBody(required = false) RefreshRequest request) {
        if (request != null) auth.logout(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/profile")
    public ProfileResponse profile(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        return auth.profile(auth.requireUser(authorization));
    }

    @PatchMapping("/profile/login")
    public ProfileResponse updateLogin(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
                                       @Valid @RequestBody LoginUpdateRequest request) {
        UUID userId = auth.requireUser(authorization);
        String login = request.login() == null ? "" : request.login().trim();
        if (!login.matches("^[\\p{L}\\p{N}_.-]{3,32}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Логин должен содержать от 3 до 32 допустимых символов.");
        }
        if (jdbc.queryForObject("SELECT count(*) FROM app_user WHERE lower(login) = lower(?) AND id <> ?",
                Integer.class, login, userId) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Этот логин уже занят.");
        }
        jdbc.update("UPDATE app_user SET login = ? WHERE id = ?", login, userId);
        return auth.profile(userId);
    }

    @PostMapping("/profile/avatar")
    public ProfileResponse uploadAvatar(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
                                       @RequestParam("file") MultipartFile file) throws IOException {
        UUID userId = auth.requireUser(authorization);
        if (file.isEmpty() || file.getSize() > AVATAR_MAX_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Аватар должен быть не больше 2 МБ.");
        }
        String type = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String extension = switch (type) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Поддерживаются изображения PNG, JPG и WebP.");
        };
        Path target = avatarDirectory.resolve(userId + extension).normalize();
        if (!target.startsWith(avatarDirectory)) throw new ApiException(HttpStatus.BAD_REQUEST, "Некорректный файл.");
        String previous = jdbc.query("SELECT avatar_path FROM user_profile WHERE user_id = ?",
                (rs, row) -> rs.getString(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        file.transferTo(target);
        jdbc.update("UPDATE user_profile SET avatar_path = ? WHERE user_id = ?", target.toString(), userId);
        if (previous != null && !Path.of(previous).toAbsolutePath().normalize().equals(target)) {
            removeAvatar(previous);
        }
        return auth.profile(userId);
    }

    @GetMapping("/profile/avatar")
    public ResponseEntity<FileSystemResource> avatar(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        UUID userId = auth.requireUser(authorization);
        String stored = jdbc.query("SELECT avatar_path FROM user_profile WHERE user_id = ?",
                (rs, row) -> rs.getString(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        Path path = safeAvatarPath(stored);
        if (path == null || !Files.isRegularFile(path)) throw new ApiException(HttpStatus.NOT_FOUND, "Аватар не найден.");
        String extension = path.getFileName().toString().toLowerCase(Locale.ROOT);
        MediaType type = extension.endsWith(".png") ? MediaType.IMAGE_PNG
                : extension.endsWith(".webp") ? MediaType.parseMediaType("image/webp") : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok().contentType(type).body(new FileSystemResource(path));
    }

    @DeleteMapping("/profile/avatar")
    public ProfileResponse deleteAvatar(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        UUID userId = auth.requireUser(authorization);
        String previous = jdbc.query("SELECT avatar_path FROM user_profile WHERE user_id = ?",
                (rs, row) -> rs.getString(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        jdbc.update("UPDATE user_profile SET avatar_path = NULL WHERE user_id = ?", userId);
        removeAvatar(previous);
        return auth.profile(userId);
    }

    @DeleteMapping("/profile")
    public ResponseEntity<Void> deleteAccount(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        UUID userId = auth.requireUser(authorization);
        String avatar = jdbc.query("SELECT avatar_path FROM user_profile WHERE user_id = ?",
                (rs, row) -> rs.getString(1), userId).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        jdbc.update("DELETE FROM app_user WHERE id = ?", userId);
        removeAvatar(avatar);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/source")
    @Operation(summary = "Скачать аудио по ссылке", description = "Загружает аудио по прямой ссылке или через yt-dlp (YouTube, SoundCloud, VK, Bandcamp и др.). Доступно только после входа.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Аудио скачано", content = @Content(schema = @Schema(type = "string", format = "binary"))),
            @ApiResponse(responseCode = "400", description = "Некорректная ссылка"),
            @ApiResponse(responseCode = "401", description = "Не авторизован"),
            @ApiResponse(responseCode = "413", description = "Файл слишком большой")
    })
    public ResponseEntity<StreamingResponseBody> source(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
                                                         @RequestBody UrlRequest request) throws IOException {
        UUID userId = auth.requireUser(authorization);
        Path source = conversions.fetchSource(request.url(), userId);
        String filename = "audio" + extensionFromPath(source);
        StreamingResponseBody body = output -> {
            try (var input = Files.newInputStream(source)) {
                input.transferTo(output);
            } finally {
                conversions.removeTemp(source);
            }
        };
        MediaType sourceType = switch (filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "mp3" -> MediaType.parseMediaType("audio/mpeg");
            case "wav" -> MediaType.parseMediaType("audio/wav");
            case "flac" -> MediaType.parseMediaType("audio/flac");
            case "aac" -> MediaType.parseMediaType("audio/aac");
            case "ogg", "oga" -> MediaType.parseMediaType("audio/ogg");
            case "m4a", "m4b" -> MediaType.parseMediaType("audio/mp4");
            default -> MediaType.APPLICATION_OCTET_STREAM;
        };
        return ResponseEntity.ok().contentType(sourceType)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString()).body(body);
    }

    @PostMapping("/convert")
    @Operation(summary = "Конвертировать аудио", description = "Загружает аудиофайл и конвертирует его в указанный формат с настройкой качества и обрезкой.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Конвертация завершена", content = @Content(schema = @Schema(type = "string", format = "binary"))),
            @ApiResponse(responseCode = "400", description = "Некорректные параметры"),
            @ApiResponse(responseCode = "413", description = "Файл слишком большой")
    })
    public ResponseEntity<StreamingResponseBody> convert(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestHeader(value = "X-Guest-Key", required = false) String guestKey,
            @RequestParam("file") MultipartFile file,
            @RequestParam("format") String format,
            @RequestParam(defaultValue = "192") int quality,
            @RequestParam(defaultValue = "0") double trimStart,
            @RequestParam(defaultValue = "0") double trimEnd) {
        UUID userId = auth.optionalUser(authorization);
        ConversionService.ConversionResult result = conversions.convert(file, userId, guestKey, format, quality, trimStart, trimEnd);
        MediaType contentType = switch (result.format()) {
            case "MP3" -> MediaType.parseMediaType("audio/mpeg");
            case "WAV" -> MediaType.parseMediaType("audio/wav");
            case "FLAC" -> MediaType.parseMediaType("audio/flac");
            case "AAC" -> MediaType.parseMediaType("audio/aac");
            case "OGG" -> MediaType.parseMediaType("audio/ogg");
            default -> MediaType.parseMediaType("audio/mp4");
        };
        StreamingResponseBody body = output -> {
            try (var input = Files.newInputStream(result.path())) {
                input.transferTo(output);
            } finally {
                conversions.removeTemp(result.path());
            }
        };
        return ResponseEntity.ok().contentType(contentType)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("converted." + result.format().toLowerCase(Locale.ROOT)).build().toString())
                .header("X-Conversion-Id", result.id().toString()).body(body);
    }

    private Path safeAvatarPath(String stored) {
        if (stored == null) return null;
        Path path = Path.of(stored).toAbsolutePath().normalize();
        return path.startsWith(avatarDirectory) ? path : null;
    }

    private void removeAvatar(String stored) {
        Path path = safeAvatarPath(stored);
        if (path != null) {
            try {
                Files.deleteIfExists(path);
            } catch (IOException exception) {
                throw new IllegalStateException("Could not remove the avatar file.", exception);
            }
        }
    }

    private static String extensionFromPath(Path path) {
        String name = path.getFileName().toString();
        int dot = name.lastIndexOf('.');
        return dot >= 0 ? name.substring(dot) : ".audio";
    }
}
