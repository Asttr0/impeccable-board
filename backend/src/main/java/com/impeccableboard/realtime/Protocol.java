package com.impeccableboard.realtime;

import jakarta.json.Json;
import jakarta.json.JsonException;
import jakarta.json.JsonObject;
import jakarta.json.JsonString;
import jakarta.json.JsonValue;

import java.io.StringReader;
import java.util.List;
import java.util.Set;

/**
 * WebSocket wire format, identical to the Node server. Envelopes stay opaque:
 * the server only reads roomId, eventId and channel, never the ciphertext.
 */
public final class Protocol {
    static final Set<String> CHANNELS = Set.of("scene", "session", "control", "presence");

    private Protocol() {
    }

    /** A client "event" message that passed validation. */
    public record IncomingEvent(String channel, String eventId, String envelopeJson) {
    }

    /**
     * Parses a client message. Returns null for messages that should be
     * silently ignored (wrong type, other room), and throws on unreadable JSON.
     */
    public static IncomingEvent parse(String raw, String roomId) {
        JsonObject message;
        try {
            message = Json.createReader(new StringReader(raw)).readObject();
        } catch (JsonException | IllegalStateException e) {
            throw new IllegalArgumentException("Unreadable update", e);
        }
        if (!"event".equals(string(message, "type"))) return null;
        JsonValue value = message.get("envelope");
        if (!(value instanceof JsonObject envelope)) return null;
        if (!roomId.equals(string(envelope, "roomId"))) return null;
        String channel = string(envelope, "channel");
        if (channel == null || !CHANNELS.contains(channel)) throw new IllegalArgumentException("Unknown channel");
        return new IncomingEvent(channel, string(envelope, "eventId"), envelope.toString());
    }

    private static String string(JsonObject object, String key) {
        return object.get(key) instanceof JsonString s ? s.getString() : null;
    }

    public record LoggedEvent(long seq, String envelopeJson) {
    }

    public static String welcome(String role, List<LoggedEvent> events) {
        StringBuilder out = new StringBuilder("{\"type\":\"welcome\",\"role\":").append(quote(role)).append(",\"events\":[");
        for (int i = 0; i < events.size(); i++) {
            if (i > 0) out.append(',');
            LoggedEvent event = events.get(i);
            out.append("{\"seq\":").append(event.seq()).append(",\"envelope\":").append(event.envelopeJson()).append('}');
        }
        return out.append("]}").toString();
    }

    public static String event(long seq, String envelopeJson) {
        return "{\"type\":\"event\",\"seq\":" + seq + ",\"envelope\":" + envelopeJson + "}";
    }

    public static String ack(long seq, String eventId) {
        return Json.createObjectBuilder().add("type", "ack").add("seq", seq)
                .add("eventId", eventId == null ? JsonValue.NULL : Json.createValue(eventId)).build().toString();
    }

    public static String error(String message) {
        return Json.createObjectBuilder().add("type", "error").add("message", message).build().toString();
    }

    public static final String PEER_LEFT = "{\"type\":\"peer-left\"}";

    private static String quote(String value) {
        return Json.createValue(value).toString();
    }
}
