package com.impeccableboard.web;

import java.util.Optional;

public final class RouteFilterAccess {
    private RouteFilterAccess() {
    }

    public static Optional<String> route(String path) {
        return RouteFilter.route(path);
    }
}
