package com.impeccableboard.config;

import jakarta.enterprise.context.ApplicationScoped;

import java.util.function.Function;

/**
 * Server limits, read from environment variables with the same names and
 * defaults as the original Node server.
 */
@ApplicationScoped
public class BoardConfig {
    public static final String VERSION = "1.0.0";

    private final AttachmentLimits attachmentLimits;
    private final int uploadsPerMinute;

    public BoardConfig() {
        this(System::getenv);
    }

    public BoardConfig(Function<String, String> env) {
        this.attachmentLimits = new AttachmentLimits(
                positive(env.apply("ATTACHMENT_MAX_FILE_BYTES"), 10L * 1024 * 1024),
                positive(env.apply("ATTACHMENT_MAX_ROOM_BYTES"), 100L * 1024 * 1024),
                (int) positive(env.apply("ATTACHMENT_MAX_FILES_PER_ROOM"), 50));
        this.uploadsPerMinute = (int) positive(env.apply("ATTACHMENT_UPLOADS_PER_MINUTE"), 20);
    }

    static long positive(String value, long fallback) {
        if (value == null) return fallback;
        try {
            long parsed = Long.parseLong(value.trim());
            return parsed > 0 ? parsed : fallback;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public AttachmentLimits attachmentLimits() {
        return attachmentLimits;
    }

    public int uploadsPerMinute() {
        return uploadsPerMinute;
    }

    public record AttachmentLimits(long maxFileBytes, long maxRoomBytes, int maxFilesPerRoom) {
        /** AES-GCM envelope overhead: 1 version byte + 12 byte nonce + 16 byte tag. */
        public static final int ENVELOPE_OVERHEAD = 29;

        public long maxCiphertextBytes() {
            return maxFileBytes + ENVELOPE_OVERHEAD;
        }
    }
}
