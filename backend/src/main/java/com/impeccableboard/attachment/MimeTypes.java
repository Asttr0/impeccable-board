package com.impeccableboard.attachment;

import java.util.Locale;
import java.util.regex.Pattern;

public final class MimeTypes {
    private static final Pattern VALID = Pattern.compile("^[a-z0-9][a-z0-9!#$&^_.+-]*/[a-z0-9][a-z0-9!#$&^_.+-]*$");

    private MimeTypes() {
    }

    /** The client-declared type if it looks like a plain MIME type, else octet-stream. */
    public static String sanitize(String header) {
        String value = header == null ? "" : header.trim().toLowerCase(Locale.ROOT);
        return value.length() <= 120 && VALID.matcher(value).matches() ? value : "application/octet-stream";
    }
}
