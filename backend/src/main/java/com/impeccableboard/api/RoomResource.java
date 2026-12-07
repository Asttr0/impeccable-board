package com.impeccableboard.api;

import com.impeccableboard.attachment.Attachment;
import com.impeccableboard.attachment.AttachmentStore;
import com.impeccableboard.attachment.MimeTypes;
import com.impeccableboard.attachment.Quota;
import com.impeccableboard.attachment.UploadRateLimiter;
import com.impeccableboard.realtime.RoomHub;
import com.impeccableboard.room.CreatedRoom;
import com.impeccableboard.room.RoomRole;
import com.impeccableboard.room.RoomStore;
import jakarta.inject.Inject;
import jakarta.json.JsonNumber;
import jakarta.json.JsonObject;
import jakarta.json.JsonValue;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;

/** Room and attachment API, same paths and payloads as the Node server. */
@Path("rooms")
@Produces(MediaType.APPLICATION_JSON)
public class RoomResource {
    private static final String ID = "[a-fA-F0-9-]+";
    private static final int MAX_JSON_BODY = 16 * 1024;

    @Inject
    RoomStore rooms;

    @Inject
    AttachmentStore attachments;

    @Inject
    UploadRateLimiter rateLimiter;

    @Inject
    RoomHub hub;

    @Context
    HttpServletRequest request;

    public record UploadResult(String attachmentId, long ciphertextSize, Quota quota) {
    }

    @POST
    @Consumes(MediaType.WILDCARD)
    public Response create(InputStream body) throws IOException {
        double hours = 168;
        byte[] raw = readAtMost(body, MAX_JSON_BODY, () -> new ApiException(400, null, "Request too large", false));
        if (raw.length > 0) {
            JsonObject json = jakarta.json.Json.createReader(new java.io.ByteArrayInputStream(raw)).readObject();
            JsonValue value = json.get("expiresInHours");
            if (value instanceof JsonNumber number) hours = number.doubleValue();
        }
        CreatedRoom created = rooms.create(hours);
        return Response.status(201).entity(created).build();
    }

    @DELETE
    @Path("{roomId: " + ID + "}")
    public Map<String, Boolean> delete(@PathParam("roomId") String roomId, @HeaderParam(HttpHeaders.AUTHORIZATION) String auth) {
        if (role(roomId, auth) != RoomRole.FACILITATOR) throw ApiException.forbidden("Facilitator capability required");
        rooms.delete(roomId);
        hub.closeRoom(roomId);
        return Map.of("deleted", true);
    }

    @GET
    @Path("{roomId: " + ID + "}/attachments/quota")
    public Quota quota(@PathParam("roomId") String roomId, @HeaderParam(HttpHeaders.AUTHORIZATION) String auth) {
        requireRole(roomId, auth);
        return attachments.usage(roomId);
    }

    @POST
    @Path("{roomId: " + ID + "}/attachments/{attachmentId: " + ID + "}")
    @Consumes(MediaType.WILDCARD)
    public Response upload(@PathParam("roomId") String roomId,
                           @PathParam("attachmentId") String attachmentId,
                           @HeaderParam(HttpHeaders.AUTHORIZATION) String auth,
                           @HeaderParam("X-Attachment-Mime") String mime,
                           @HeaderParam(HttpHeaders.CONTENT_LENGTH) Long declaredLength,
                           InputStream body) throws IOException {
        RoomRole role = requireRole(roomId, auth);
        if (role == RoomRole.VIEWER) throw ApiException.forbidden("Viewer links cannot upload attachments.");
        if (rateLimiter.limited(request.getRemoteAddr() + ":" + roomId)) {
            throw new ApiException(429, "upload_rate_exceeded", "Too many uploads. Wait a minute and try again.", true);
        }
        long max = attachments.limits().maxCiphertextBytes();
        var tooLarge = new ApiException(413, "file_too_large", "This encrypted file exceeds the configured per-file limit.", true);
        if (declaredLength != null && declaredLength > max) throw tooLarge;
        byte[] ciphertext = readAtMost(body, max, () -> tooLarge);
        if (ciphertext.length < 30 || ciphertext[0] != 1) {
            throw new ApiException(400, "invalid_envelope", "The attachment is not a supported encrypted envelope.", true);
        }
        Quota quota = attachments.store(roomId, attachmentId, MimeTypes.sanitize(mime), ciphertext);
        return Response.status(201).entity(new UploadResult(attachmentId, ciphertext.length, quota)).build();
    }

    @GET
    @Path("{roomId: " + ID + "}/attachments/{attachmentId: " + ID + "}")
    @Produces({MediaType.APPLICATION_OCTET_STREAM, MediaType.APPLICATION_JSON})
    public Response download(@PathParam("roomId") String roomId,
                             @PathParam("attachmentId") String attachmentId,
                             @HeaderParam(HttpHeaders.AUTHORIZATION) String auth) {
        requireRole(roomId, auth);
        Attachment attachment = attachments.find(roomId, attachmentId)
                .orElseThrow(() -> ApiException.notFound("Attachment not found."));
        return Response.ok(attachment.getCiphertext(), MediaType.APPLICATION_OCTET_STREAM_TYPE)
                .header(HttpHeaders.CONTENT_LENGTH, attachment.getSize())
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .header("Content-Disposition", "attachment")
                .header("X-Attachment-Mime", attachment.getMimeType())
                .build();
    }

    @DELETE
    @Path("{roomId: " + ID + "}/attachments/{attachmentId: " + ID + "}")
    public Map<String, Object> deleteAttachment(@PathParam("roomId") String roomId,
                                                @PathParam("attachmentId") String attachmentId,
                                                @HeaderParam(HttpHeaders.AUTHORIZATION) String auth) {
        if (requireRole(roomId, auth) != RoomRole.FACILITATOR) throw ApiException.forbidden("Facilitator capability required.");
        if (!attachments.delete(roomId, attachmentId)) throw ApiException.notFound("Attachment not found.");
        return Map.of("deleted", true, "quota", attachments.usage(roomId));
    }

    private RoomRole requireRole(String roomId, String auth) {
        RoomRole role = role(roomId, auth);
        if (role == null) throw ApiException.forbidden("A valid room capability is required.");
        return role;
    }

    private RoomRole role(String roomId, String auth) {
        return rooms.authorize(roomId, bearer(auth)).orElse(null);
    }

    static String bearer(String header) {
        if (header == null) return "";
        String trimmed = header.trim();
        return trimmed.regionMatches(true, 0, "Bearer ", 0, 7) ? trimmed.substring(7).trim() : trimmed;
    }

    static byte[] readAtMost(InputStream in, long max, java.util.function.Supplier<ApiException> tooLarge) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (total > max) throw tooLarge.get();
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }
}
