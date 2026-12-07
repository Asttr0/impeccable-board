package com.impeccableboard.web;

public final class SpaFallbackFilterAccess {
    private SpaFallbackFilterAccess() {
    }

    public static boolean isAppRoute(String path) {
        return SpaFallbackFilter.isAppRoute(path);
    }
}
