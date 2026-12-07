package com.impeccableboard.attachment;

import com.impeccableboard.config.BoardConfig.AttachmentLimits;

/** Same JSON shape as AttachmentQuota in shared/protocol.ts. */
public record Quota(long usedBytes, int fileCount, long maxFileBytes, long maxRoomBytes, int maxFilesPerRoom) {
    public static Quota of(AttachmentLimits limits, long usedBytes, int fileCount) {
        return new Quota(usedBytes, fileCount, limits.maxFileBytes(), limits.maxRoomBytes(), limits.maxFilesPerRoom());
    }

    /** Throws if storing {@code bytes} more would break a limit. */
    public void checkRoomFor(long bytes) {
        if (fileCount >= maxFilesPerRoom) {
            throw new AttachmentQuotaException(AttachmentQuotaException.Code.FILE_COUNT_EXCEEDED,
                    "This room has reached its attachment count limit.");
        }
        if (usedBytes + bytes > maxRoomBytes) {
            throw new AttachmentQuotaException(AttachmentQuotaException.Code.ROOM_QUOTA_EXCEEDED,
                    "This room does not have enough attachment storage remaining.");
        }
    }
}
