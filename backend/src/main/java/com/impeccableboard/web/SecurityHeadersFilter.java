package com.impeccableboard.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;

import java.io.IOException;
import java.util.Map;

/** Same strict headers as the Node server, on every response. */
@WebFilter(urlPatterns = "/*", asyncSupported = true)
public class SecurityHeadersFilter extends HttpFilter {
    static final Map<String, String> HEADERS = Map.of(
            "Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                    + "img-src 'self' blob: data:; font-src 'self'; connect-src 'self' ws: wss: https://libraries.excalidraw.com; object-src 'none'; "
                    + "base-uri 'none'; frame-ancestors 'none'",
            "Referrer-Policy", "no-referrer",
            "X-Content-Type-Options", "nosniff",
            "X-Frame-Options", "DENY",
            "Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()",
            "Cross-Origin-Opener-Policy", "same-origin");

    @Override
    protected void doFilter(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HEADERS.forEach(response::setHeader);
        if (!isAsset(request)) {
            chain.doFilter(request, response);
            return;
        }
        // Scripts and styles keep fixed names between releases, so browsers must check for a
        // newer copy every time (a cheap 304 when nothing changed) instead of trusting a week-old one.
        response.setHeader("Cache-Control", "no-cache");
        chain.doFilter(request, new HttpServletResponseWrapper(response) {
            @Override
            public void setHeader(String name, String value) {
                if (!overridesCaching(name)) super.setHeader(name, value);
            }

            @Override
            public void addHeader(String name, String value) {
                if (!overridesCaching(name)) super.addHeader(name, value);
            }

            @Override
            public void setDateHeader(String name, long date) {
                if (!overridesCaching(name)) super.setDateHeader(name, date);
            }

            @Override
            public void addDateHeader(String name, long date) {
                if (!overridesCaching(name)) super.addDateHeader(name, date);
            }
        });
    }

    static boolean isAsset(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.startsWith("/assets/") || path.startsWith("/jakarta.faces.resource/");
    }

    static boolean overridesCaching(String header) {
        return "Cache-Control".equalsIgnoreCase(header) || "Expires".equalsIgnoreCase(header);
    }
}
