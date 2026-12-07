package com.impeccableboard.attachment;

import com.impeccableboard.config.BoardConfig;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/** Sliding one-minute window of uploads per (client address, room). */
@ApplicationScoped
public class UploadRateLimiter {
    private static final long WINDOW_MS = 60_000;

    private final Map<String, Deque<Long>> uploads = new ConcurrentHashMap<>();
    private int perMinute;
    private LongSupplier clock = System::currentTimeMillis;

    public UploadRateLimiter() {
    }

    @Inject
    public UploadRateLimiter(BoardConfig config) {
        this.perMinute = config.uploadsPerMinute();
    }

    UploadRateLimiter(int perMinute, LongSupplier clock) {
        this.perMinute = perMinute;
        this.clock = clock;
    }

    /** Records an upload and returns true if it is over the limit. */
    public boolean limited(String key) {
        long now = clock.getAsLong();
        Deque<Long> times = uploads.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && now - times.peekFirst() >= WINDOW_MS) times.pollFirst();
            if (times.size() >= perMinute) return true;
            times.addLast(now);
            return false;
        }
    }
}
