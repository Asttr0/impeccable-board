package com.impeccableboard.api;

import com.impeccableboard.attachment.AttachmentQuotaException;
import com.impeccableboard.config.BoardConfig;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;

import java.util.logging.Level;
import java.util.logging.Logger;

/** Turns every failure into the JSON error shape the React client expects. */
public final class ErrorMappers {
    private static final Logger LOG = Logger.getLogger(ErrorMappers.class.getName());

    private ErrorMappers() {
    }

    static Response json(int status, ErrorBody body) {
        return Response.status(status).type(MediaType.APPLICATION_JSON_TYPE).entity(body).build();
    }

    @Provider
    public static class Api implements ExceptionMapper<ApiException> {
        @Inject
        BoardConfig config;

        @Override
        public Response toResponse(ApiException e) {
            return json(e.status(), new ErrorBody(e.code(), e.getMessage(), e.includeLimits() ? config.attachmentLimits() : null));
        }
    }

    @Provider
    public static class Quota implements ExceptionMapper<AttachmentQuotaException> {
        @Inject
        BoardConfig config;

        @Override
        public Response toResponse(AttachmentQuotaException e) {
            return json(e.code().status(), new ErrorBody(e.code().wireName(), e.getMessage(), config.attachmentLimits()));
        }
    }

    @Provider
    public static class Web implements ExceptionMapper<WebApplicationException> {
        @Override
        public Response toResponse(WebApplicationException e) {
            int status = e.getResponse().getStatus();
            String message = e instanceof NotFoundException ? "Not found" : "Invalid request";
            return json(status >= 500 ? 400 : status, ErrorBody.of(message));
        }
    }

    /** Anything else (bad JSON, constraint violations...) is a 400, as in the Node server. */
    @Provider
    public static class Fallback implements ExceptionMapper<RuntimeException> {
        @Override
        public Response toResponse(RuntimeException e) {
            LOG.log(Level.FINE, "Request failed", e);
            String message = e instanceof IllegalArgumentException && e.getMessage() != null ? e.getMessage() : "Invalid request";
            return json(400, ErrorBody.of(message));
        }
    }
}
