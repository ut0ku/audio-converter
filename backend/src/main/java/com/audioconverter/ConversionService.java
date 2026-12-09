package com.audioconverter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Service
public class ConversionService {
    private static final List<String> FORMATS = List.of("MP3", "WAV", "FLAC", "AAC", "OGG", "M4A");
    private static final Set<String> YT_DLP_HOSTS = Set.of(
            "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be",
            "soundcloud.com", "www.soundcloud.com",
            "vk.com", "www.vk.com", "vkvideo.ru", "www.vkvideo.ru",
            "bandcamp.com", "www.bandcamp.com",
            "tiktok.com", "www.tiktok.com", "vm.tiktok.com",
            "instagram.com", "www.instagram.com", "instagr.am",
            "facebook.com", "www.facebook.com", "fb.watch",
            "twitter.com", "www.twitter.com", "x.com", "www.x.com",
            "dailymotion.com", "www.dailymotion.com",
            "vimeo.com", "www.vimeo.com",
            "twitch.tv", "www.twitch.tv",
            "bilibili.com", "www.bilibili.com",
            "rumble.com", "www.rumble.com",
            "odysee.com", "www.odysee.com"
    );
    private final QuotaService quotas;
    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final String ffmpeg;
    private final String ytDlp;
    private final int timeoutSeconds;
    private final int sourceTimeoutSeconds;
    private final long maxSourceBytes;
    private final AtomicLong activeTasks = new AtomicLong();

    public ConversionService(QuotaService quotas, AuthService auth, JdbcTemplate jdbc,
                             @Value("${app.ffmpeg}") String ffmpeg,
                             @Value("${app.yt-dlp-path:yt-dlp}") String ytDlp,
                             @Value("${app.conversion-timeout-seconds}") int timeoutSeconds,
                             @Value("${app.source-timeout-seconds}") int sourceTimeoutSeconds,
                             @Value("${app.max-source-bytes}") long maxSourceBytes) {
        this.quotas = quotas;
        this.auth = auth;
        this.jdbc = jdbc;
        this.ffmpeg = ffmpeg;
        this.ytDlp = ytDlp;
        this.timeoutSeconds = timeoutSeconds;
        this.sourceTimeoutSeconds = sourceTimeoutSeconds;
        this.maxSourceBytes = maxSourceBytes;
    }

    public ConversionResult convert(MultipartFile upload, UUID userId, String guestKey,
                                    String format, int bitrate, double trimStart, double trimEnd) {
        String outputFormat = format == null ? "" : format.toUpperCase(Locale.ROOT);
        if (!FORMATS.contains(outputFormat)) throw new ApiException(HttpStatus.BAD_REQUEST, "Неподдерживаемый формат.");
        if (bitrate < 96 || bitrate > 320) throw new ApiException(HttpStatus.BAD_REQUEST, "Битрейт должен быть от 96 до 320 кбит/с.");
        if (upload == null || upload.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Выберите аудиофайл.");
        String bucketGuestKey = requireGuestKey(userId, guestKey);
        long maxBytes = userId == null ? quotas.maxFileBytesForGuest() : quotas.maxFileBytes(userId);
        if (upload.getSize() > maxBytes) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,
                "Размер файла превышает ваш лимит (" + maxBytes / 1024 / 1024 + " МБ).");
        if (!Double.isFinite(trimStart) || !Double.isFinite(trimEnd) || trimStart < 0 ||
                trimEnd < 0 || trimStart > 86400 || trimEnd > 86400 ||
                (trimEnd > 0 && trimEnd <= trimStart)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Некорректный диапазон обрезки.");
        }

        quotas.reserve(userId, bucketGuestKey);
        UUID conversionId = UUID.randomUUID();
        try {
            jdbc.update("""
                    INSERT INTO conversion(id, user_id, guest_key, output_format, bitrate, input_bytes, status)
                    VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
                    """, conversionId, userId, userId == null ? bucketGuestKey : null,
                    outputFormat, bitrate, upload.getSize());
        } catch (RuntimeException exception) {
            quotas.release(userId, bucketGuestKey);
            throw exception;
        }
        activeTasks.incrementAndGet();
        Path tempDirectory = null;
        boolean keepOutputForDownload = false;
        try {
            tempDirectory = Files.createTempDirectory("audio-convert-");
            String extension = safeExtension(upload.getOriginalFilename());
            Path input = tempDirectory.resolve("input" + extension);
            Path output = tempDirectory.resolve("output." + outputFormat.toLowerCase(Locale.ROOT));
            upload.transferTo(input);
            runFfmpeg(input, output, outputFormat, bitrate, trimStart, trimEnd);
            if (!Files.isRegularFile(output) || Files.size(output) == 0) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Не удалось создать файл в выбранном формате.");
            }
            jdbc.update("UPDATE conversion SET status = 'SUCCEEDED', finished_at = now() WHERE id = ?", conversionId);
            keepOutputForDownload = true;
            return new ConversionResult(output, outputFormat, conversionId);
        } catch (ApiException exception) {
            failConversion(conversionId, userId, bucketGuestKey, exception.getMessage());
            throw exception;
        } catch (Exception exception) {
            failConversion(conversionId, userId, bucketGuestKey, "Conversion failed");
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Не удалось конвертировать аудиофайл.");
        } finally {
            activeTasks.decrementAndGet();
            if (!keepOutputForDownload) removeTemp(tempDirectory);
        }
    }

    public Path fetchSource(String rawUrl, UUID userId) {
        if (userId == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Скачивание по ссылке доступно после входа.");
        if (rawUrl == null || rawUrl.isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "Укажите ссылку на аудио.");
        Path directory = null;
        try {
            URI uri = URI.create(rawUrl);
            String scheme = uri.getScheme();
            if (scheme == null || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https")) ||
                    uri.getHost() == null || uri.getUserInfo() != null ||
                    (uri.getPort() != -1 && uri.getPort() != 80 && uri.getPort() != 443)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Укажите прямую публичную HTTP/HTTPS-ссылку на аудио.");
            }
            for (InetAddress address : InetAddress.getAllByName(uri.getHost())) {
                if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress() ||
                        address.isSiteLocalAddress() || address.isMulticastAddress()) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Ссылка должна вести на публичный сервер.");
                }
            }
            if (isYtDlpSupported(uri.getHost())) {
                return downloadWithYtDlp(rawUrl, userId);
            }
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(sourceTimeoutSeconds))
                    .followRedirects(HttpClient.Redirect.NEVER).build();
            HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(sourceTimeoutSeconds))
                    .header("User-Agent", "AudioConverter/1.0").GET().build();
            HttpResponse<java.io.InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                response.body().close();
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Не удалось получить аудио по этой ссылке.");
            }
            long declaredSize = response.headers().firstValueAsLong("Content-Length").orElse(-1);
            long allowedBytes = Math.min(quotas.maxFileBytes(userId), maxSourceBytes);
            if (declaredSize > allowedBytes) {
                response.body().close();
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Файл по ссылке превышает ваш лимит.");
            }
            String contentType = response.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT);
            if (!contentType.startsWith("audio/") && !contentType.equals("application/octet-stream")) {
                response.body().close();
                throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Ссылка должна вести непосредственно на аудиофайл.");
            }
            directory = Files.createTempDirectory("audio-source-");
            Path file = directory.resolve("source" + safeExtension(uri.getPath()));
            try (var input = response.body(); var output = Files.newOutputStream(file)) {
                byte[] buffer = new byte[8192];
                long total = 0;
                int read;
                while ((read = input.read(buffer)) != -1) {
                    total += read;
                    if (total > allowedBytes) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Файл по ссылке превышает ваш лимит.");
                    output.write(buffer, 0, read);
                }
            }
            return file;
        } catch (ApiException exception) {
            removeTemp(directory);
            throw exception;
        } catch (Exception exception) {
            removeTemp(directory);
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Не удалось загрузить аудиофайл по ссылке.");
        }
    }

    public void removeTemp(Path fileOrDirectory) {
        if (fileOrDirectory == null) return;
        try {
            Path directory = Files.isDirectory(fileOrDirectory) ? fileOrDirectory : fileOrDirectory.getParent();
            if (directory != null && Files.exists(directory)) {
                try (var paths = Files.walk(directory)) {
                    paths.sorted(java.util.Comparator.reverseOrder()).forEach(path -> {
                        try {
                            Files.deleteIfExists(path);
                        } catch (IOException exception) {
                            throw new java.io.UncheckedIOException(exception);
                        }
                    });
                }
            }
        } catch (IOException | java.io.UncheckedIOException exception) {
            throw new IllegalStateException("Could not remove temporary conversion files.", exception);
        }
    }

    private Path downloadWithYtDlp(String url, UUID userId) {
        Path directory = null;
        try {
            directory = Files.createTempDirectory("audio-yt-dlp-");
            String outputTemplate = directory.resolve("%(id)s.%(ext)s").toString();
            ProcessBuilder pb = new ProcessBuilder(
                    ytDlp, "--no-playlist", "-f", "bestaudio",
                    "--output", outputTemplate, url
            );
            pb.redirectErrorStream(true);
            Process process = pb.start();
            StringBuilder output = new StringBuilder();
            try (var reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    output.append(line).append('\n');
                }
            }
            if (!process.waitFor(sourceTimeoutSeconds, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                removeTemp(directory);
                throw new ApiException(HttpStatus.REQUEST_TIMEOUT, "yt-dlp превысил время ожидания.");
            }
            if (process.exitValue() != 0) {
                removeTemp(directory);
                throw new ApiException(HttpStatus.BAD_GATEWAY,
                        "yt-dlp не удалось скачать аудио: " + output);
            }
            Path downloaded = null;
            try (var paths = Files.list(directory)) {
                downloaded = paths.filter(Files::isRegularFile).findFirst().orElse(null);
            }
            if (downloaded == null) {
                removeTemp(directory);
                throw new ApiException(HttpStatus.BAD_GATEWAY, "yt-dlp не вернул аудиофайл.");
            }
            long size = Files.size(downloaded);
            long allowedBytes = Math.min(quotas.maxFileBytes(userId), maxSourceBytes);
            if (size > allowedBytes) {
                removeTemp(directory);
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Аудио по ссылке превышает ваш лимит.");
            }
            return downloaded;
        } catch (ApiException exception) {
            throw exception;
        } catch (Exception exception) {
            if (directory != null) removeTemp(directory);
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Не удалось загрузить аудио через yt-dlp.");
        }
    }

    private static boolean isYtDlpSupported(String host) {
        if (host == null) return false;
        return YT_DLP_HOSTS.contains(host.toLowerCase(Locale.ROOT));
    }

    public long activeTasks() {
        return activeTasks.get();
    }

    public ApiModels.ConversionStats stats() {
        var counts = jdbc.queryForMap("""
                SELECT count(*) AS total,
                  count(*) FILTER (WHERE status = 'SUCCEEDED') AS succeeded,
                  count(*) FILTER (WHERE status = 'FAILED') AS failed,
                  count(*) FILTER (WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AS today
                FROM conversion
                """);
        return new ApiModels.ConversionStats(
                ((Number) counts.get("total")).longValue(), ((Number) counts.get("succeeded")).longValue(),
                ((Number) counts.get("failed")).longValue(), ((Number) counts.get("today")).longValue(), activeTasks());
    }

    private void runFfmpeg(Path input, Path output, String format, int bitrate, double trimStart, double trimEnd)
            throws IOException, InterruptedException {
        var command = new java.util.ArrayList<>(List.of(ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error", "-y"));
        if (trimStart > 0) command.addAll(List.of("-ss", Double.toString(trimStart)));
        command.addAll(List.of("-i", input.toString()));
        if (trimEnd > 0) command.addAll(List.of("-t", Double.toString(trimEnd - trimStart)));
        command.addAll(List.of("-map", "0:a:0", "-vn"));
        switch (format) {
            case "MP3" -> command.addAll(List.of("-c:a", "libmp3lame", "-b:a", bitrate + "k"));
            case "WAV" -> command.addAll(List.of("-c:a", "pcm_s16le"));
            case "FLAC" -> command.addAll(List.of("-c:a", "flac"));
            case "AAC" -> command.addAll(List.of("-c:a", "aac", "-b:a", bitrate + "k", "-f", "adts"));
            case "OGG" -> command.addAll(List.of("-c:a", "libvorbis", "-b:a", bitrate + "k"));
            case "M4A" -> command.addAll(List.of("-c:a", "aac", "-b:a", bitrate + "k", "-f", "ipod"));
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "Неподдерживаемый формат.");
        }
        command.add(output.toString());
        Path log = output.resolveSibling("ffmpeg-error.log");
        Process process = new ProcessBuilder(command).redirectError(log.toFile()).start();
        if (!process.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
            process.destroyForcibly();
            throw new ApiException(HttpStatus.REQUEST_TIMEOUT, "Превышено время обработки файла.");
        }
        if (process.exitValue() != 0) {
            String detail = Files.exists(log) ? Files.readString(log) : "";
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                    detail.contains("Invalid") || detail.contains("not found")
                            ? "Файл повреждён или имеет неподдерживаемый формат."
                            : "Не удалось создать файл в выбранном формате.");
        }
    }

    private void failConversion(UUID id, UUID userId, String guestKey, String message) {
        jdbc.update("UPDATE conversion SET status = 'FAILED', failure_message = ?, finished_at = now() WHERE id = ?",
                message == null ? "Conversion failed" : message.substring(0, Math.min(message.length(), 500)), id);
        quotas.release(userId, guestKey);
    }

    private static String requireGuestKey(UUID userId, String guestKey) {
        if (userId != null) return null;
        if (guestKey == null || !guestKey.matches("^[A-Za-z0-9_-]{16,80}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Не удалось определить гостевую сессию.");
        }
        return guestKey;
    }

    private static String safeExtension(String filename) {
        if (filename == null) return ".audio";
        String lower = filename.toLowerCase(Locale.ROOT);
        int dot = lower.lastIndexOf('.');
        if (dot < 0 || dot == lower.length() - 1) return ".audio";
        String extension = lower.substring(dot);
        return List.of(".mp3", ".wav", ".flac", ".aac", ".ogg", ".oga", ".m4a", ".aiff", ".aif", ".opus", ".wma", ".weba")
                .contains(extension) ? extension : ".audio";
    }

    public record ConversionResult(Path path, String format, UUID id) {}
}
