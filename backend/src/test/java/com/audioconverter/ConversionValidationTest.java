package com.audioconverter;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ConversionValidationTest {
    private final ConversionService conversions = new ConversionService(null, null, null, "ffmpeg", "yt-dlp", 60, 10,
            150L * 1024 * 1024);

    @Test
    void rejectsFormatsOutsideTheConverterAllowlist() {
        ApiException error = assertThrows(ApiException.class, () -> conversions.convert(
                new MockMultipartFile("file", "test.wav", "audio/wav", new byte[]{1}),
                null, "guest-session-0123456789", "AVI", 192, 0, 0));

        assertEquals(400, error.status().value());
    }

    @Test
    void rejectsBitratesOutsideTheSupportedRange() {
        ApiException error = assertThrows(ApiException.class, () -> conversions.convert(
                new MockMultipartFile("file", "test.wav", "audio/wav", new byte[]{1}),
                null, "guest-session-0123456789", "MP3", 64, 0, 0));

        assertEquals(400, error.status().value());
    }
}
