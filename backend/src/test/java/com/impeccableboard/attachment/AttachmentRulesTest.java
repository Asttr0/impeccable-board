package com.impeccableboard.attachment;

import com.impeccableboard.config.BoardConfig;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class AttachmentRulesTest {
    private final BoardConfig.AttachmentLimits limits = new BoardConfig.AttachmentLimits(100, 250, 3);

    @Test
    void quotaRejectsTooManyFiles() {
        var e = assertThrows(AttachmentQuotaException.class, () -> Quota.of(limits, 10, 3).checkRoomFor(1));
        assertEquals("file_count_exceeded", e.code().wireName());
        assertEquals(409, e.code().status());
    }

    @Test
    void quotaRejectsRoomOverflow() {
        var e = assertThrows(AttachmentQuotaException.class, () -> Quota.of(limits, 200, 1).checkRoomFor(51));
        assertEquals("room_quota_exceeded", e.code().wireName());
        assertDoesNotThrow(() -> Quota.of(limits, 200, 1).checkRoomFor(50));
    }

    @Test
    void ciphertextAllowanceIncludesGcmOverhead() {
        assertEquals(129, limits.maxCiphertextBytes());
    }

    @Test
    void mimeTypesAreSanitized() {
        assertEquals("image/png", MimeTypes.sanitize(" Image/PNG "));
        assertEquals("application/vnd.ms-excel", MimeTypes.sanitize("application/vnd.ms-excel"));
        assertEquals("application/octet-stream", MimeTypes.sanitize("text/html; charset=utf-8"));
        assertEquals("application/octet-stream", MimeTypes.sanitize("<script>"));
        assertEquals("application/octet-stream", MimeTypes.sanitize(null));
    }

    @Test
    void uploadsAreLimitedPerMinuteWindow() {
        AtomicLong now = new AtomicLong(0);
        UploadRateLimiter limiter = new UploadRateLimiter(2, now::get);
        assertFalse(limiter.limited("a"));
        assertFalse(limiter.limited("a"));
        assertTrue(limiter.limited("a"));
        assertFalse(limiter.limited("b"));
        now.set(60_000);
        assertFalse(limiter.limited("a"));
    }

    @Test
    void configReadsEnvironmentWithFallbacks() {
        Map<String, String> env = Map.of("ATTACHMENT_MAX_FILE_BYTES", "2048", "ATTACHMENT_MAX_FILES_PER_ROOM", "-1",
                "ATTACHMENT_UPLOADS_PER_MINUTE", "abc");
        BoardConfig config = new BoardConfig(env::get);
        assertEquals(2048, config.attachmentLimits().maxFileBytes());
        assertEquals(100L * 1024 * 1024, config.attachmentLimits().maxRoomBytes());
        assertEquals(50, config.attachmentLimits().maxFilesPerRoom());
        assertEquals(20, config.uploadsPerMinute());
    }
}
