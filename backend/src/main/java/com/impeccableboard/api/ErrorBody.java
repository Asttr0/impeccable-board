package com.impeccableboard.api;

import com.impeccableboard.config.BoardConfig.AttachmentLimits;

/** JSON error body. Null fields are omitted. */
public record ErrorBody(String code, String error, AttachmentLimits limits) {
    public static ErrorBody of(String error) {
        return new ErrorBody(null, error, null);
    }
}
