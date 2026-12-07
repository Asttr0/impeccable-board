package com.impeccableboard.room;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Capability tokens: 32 random bytes, base64url. Only their SHA-256 digest is
 * stored, and digests are compared in constant time.
 */
public final class Capabilities {
    private static final SecureRandom RANDOM = new SecureRandom();

    private Capabilities() {
    }

    public static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String digest(String value) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is required", e);
        }
    }

    public static boolean digestEquals(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.US_ASCII), b.getBytes(StandardCharsets.US_ASCII));
    }

    /** Which role, if any, a presented capability grants for these stored digests. */
    public static RoomRole match(String capability, String facilitatorHash, String editorHash, String viewerHash) {
        if (capability == null || capability.isEmpty()) return null;
        String candidate = digest(capability);
        if (digestEquals(candidate, facilitatorHash)) return RoomRole.FACILITATOR;
        if (digestEquals(candidate, editorHash)) return RoomRole.EDITOR;
        if (digestEquals(candidate, viewerHash)) return RoomRole.VIEWER;
        return null;
    }
}
