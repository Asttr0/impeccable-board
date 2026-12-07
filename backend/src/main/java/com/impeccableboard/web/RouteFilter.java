package com.impeccableboard.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Clean URLs for the Jakarta Faces pages: /kits instead of /kits.xhtml, and
 * /r/{id} for a notebook (the decryption key stays in the #fragment, which browsers never send).
 */
@WebFilter(urlPatterns = "/*", asyncSupported = true)
public class RouteFilter extends HttpFilter {
    private static final Pattern NOTEBOOK = Pattern.compile("^/r/([a-fA-F0-9-]{36})$");
    private static final Map<String, String> PAGES = Map.of(
            "/", "/index.xhtml",
            "/kits", "/kits.xhtml",
            "/privacy", "/privacy.xhtml");

    @Override
    protected void doFilter(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (path.endsWith(".xhtml") || PAGES.containsKey(path) || path.startsWith("/r/")) {
            // Pages are built per request and may hold one-time links: never cache them.
            response.setHeader("Cache-Control", "no-store");
        }
        // /resources holds Faces composite components and styles; Faces serves them at
        // /jakarta.faces.resource/..., so the raw files are never pages of their own.
        if (path.startsWith("/WEB-INF") || path.startsWith("/META-INF") || path.startsWith("/resources/")) {
            response.sendError(404);
            return;
        }
        Optional<String> target = "GET".equals(request.getMethod()) || "HEAD".equals(request.getMethod())
                ? route(path) : Optional.empty();
        if (target.isPresent()) {
            request.getRequestDispatcher(target.get()).forward(request, response);
            return;
        }
        chain.doFilter(request, response);
    }

    /** The Faces view that serves a clean URL, if any. */
    static Optional<String> route(String path) {
        if (PAGES.containsKey(path)) return Optional.of(PAGES.get(path));
        var notebook = NOTEBOOK.matcher(path);
        if (notebook.matches()) return Optional.of("/room.xhtml?id=" + notebook.group(1).toLowerCase(java.util.Locale.ROOT));
        return Optional.empty();
    }
}
