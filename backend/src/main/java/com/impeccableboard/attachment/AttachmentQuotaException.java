package com.impeccableboard.attachment;

import java.util.Locale;

public class AttachmentQuotaException extends RuntimeException {
    public enum Code {
        FILE_TOO_LARGE(413), ROOM_QUOTA_EXCEEDED(409), FILE_COUNT_EXCEEDED(409);

        private final int status;

        Code(int status) {
            this.status = status;
        }

        public int status() {
            return status;
        }

        public String wireName() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    private final Code code;

    public AttachmentQuotaException(Code code, String message) {
        super(message);
        this.code = code;
    }

    public Code code() {
        return code;
    }
}
