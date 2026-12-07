package com.impeccableboard.api;

/** An HTTP error with a JSON body {code?, error}. */
public class ApiException extends RuntimeException {
    private final int status;
    private final String code;
    private final boolean includeLimits;

    public ApiException(int status, String code, String message, boolean includeLimits) {
        super(message);
        this.status = status;
        this.code = code;
        this.includeLimits = includeLimits;
    }

    public static ApiException forbidden(String message) {
        return new ApiException(403, null, message, false);
    }

    public static ApiException notFound(String message) {
        return new ApiException(404, null, message, false);
    }

    public int status() { return status; }
    public String code() { return code; }
    public boolean includeLimits() { return includeLimits; }
}
