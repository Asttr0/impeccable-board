package com.impeccableboard.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

/**
 * The React app routes on the path (e.g. /room/...), so any GET that is not
 * the API, the socket or a real file gets index.html.
 */
@WebFilter(urlPatterns = "/*", asyncSupported = true)
public class SpaFallbackFilter extends HttpFilter {
    @Override
    protected void doFilter(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (!"GET".equals(request.getMethod()) || !isAppRoute(path) || getServletContext().getResource(path) != null) {
            chain.doFilter(request, response);
            return;
        }
        if (getServletContext().getResource("/index.html") == null) {
            response.setStatus(404);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":\"Frontend has not been built\"}");
            return;
        }
        request.getRequestDispatcher("/index.html").forward(request, response);
    }

    static boolean isAppRoute(String path) {
        return !path.equals("/api") && !path.startsWith("/api/") && !path.equals("/socket") && !path.contains("..");
    }
}
