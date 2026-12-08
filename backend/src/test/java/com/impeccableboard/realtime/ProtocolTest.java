package com.impeccableboard.realtime;

import jakarta.json.Json;
import jakarta.json.JsonObject;
import org.junit.jupiter.api.Test;

import java.io.StringReader;
import java.util.ArrayDeque;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ProtocolTest {
    private static final String ENVELOPE = "{\"version\":1,\"roomId\":\"r1\",\"eventId\":\"e1\",\"channel\":\"scene\",\"nonce\":\"n\",\"ciphertext\":\"c\",\"createdAt\":1}";

    private static JsonObject read(String json) {
        return Json.createReader(new StringReader(json)).readObject();
    }

    @Test
    void parsesValidEventAndKeepsEnvelopeOpaque() {
        var event = Protocol.parse("{\"type\":\"event\",\"envelope\":" + ENVELOPE + "}", "r1");
        assertNotNull(event);
        assertEquals("scene", event.channel());
        assertEquals("e1", event.eventId());
        assertEquals(read(ENVELOPE), read(event.envelopeJson()));
    }

    @Test
    void ignoresOtherTypesAndOtherRooms() {
        assertNull(Protocol.parse("{\"type\":\"hello\"}", "r1"));
        assertNull(Protocol.parse("{\"type\":\"event\",\"envelope\":" + ENVELOPE + "}", "other"));
        assertNull(Protocol.parse("{\"type\":\"event\"}", "r1"));
    }

    @Test
    void rejectsGarbageAndUnknownChannels() {
        assertThrows(IllegalArgumentException.class, () -> Protocol.parse("not json", "r1"));
        assertThrows(IllegalArgumentException.class, () -> Protocol.parse(
                "{\"type\":\"event\",\"envelope\":{\"roomId\":\"r1\",\"channel\":\"admin\"}}", "r1"));
    }

    @Test
    void outgoingMessagesHaveTheNodeShape() {
        JsonObject welcome = read(Protocol.welcome("editor", List.of(new Protocol.LoggedEvent(4, ENVELOPE))));
        assertEquals("welcome", welcome.getString("type"));
        assertEquals("editor", welcome.getString("role"));
        assertEquals(4, welcome.getJsonArray("events").getJsonObject(0).getInt("seq"));
        assertEquals("e1", welcome.getJsonArray("events").getJsonObject(0).getJsonObject("envelope").getString("eventId"));

        JsonObject event = read(Protocol.event(7, ENVELOPE));
        assertEquals(7, event.getInt("seq"));
        assertEquals(read(ENVELOPE), event.getJsonObject("envelope"));

        JsonObject ack = read(Protocol.ack(7, "e1"));
        assertEquals("ack", ack.getString("type"));
        assertEquals("e1", ack.getString("eventId"));

        assertEquals("Slow \"down\"", read(Protocol.error("Slow \"down\"")).getString("message"));
        assertEquals("peer-left", read(Protocol.PEER_LEFT).getString("type"));
    }

    @Test
    void socketRateLimitIsThirtyPerSecond() {
        var times = new ArrayDeque<Long>();
        for (int i = 0; i < 30; i++) assertFalse(RoomSocket.limited(times, 100));
        assertTrue(RoomSocket.limited(times, 500));
        assertFalse(RoomSocket.limited(times, 1100));
    }

    @Test
    void ephemeralMessagesHaveTheirOwnBudget() {
        var times = new ArrayDeque<Long>();
        for (int i = 0; i < RoomSocket.MAX_EPHEMERAL_PER_SECOND; i++) assertFalse(RoomSocket.limited(times, 100, RoomSocket.MAX_EPHEMERAL_PER_SECOND));
        assertTrue(RoomSocket.limited(times, 200, RoomSocket.MAX_EPHEMERAL_PER_SECOND));
    }

    @Test
    void replayPagesCarryTheirEvents() {
        var json = read(Protocol.replay(List.of(new Protocol.LoggedEvent(7, ENVELOPE), new Protocol.LoggedEvent(8, ENVELOPE))));
        assertEquals("replay", json.getString("type"));
        assertEquals(2, json.getJsonArray("events").size());
        assertEquals(8, json.getJsonArray("events").getJsonObject(1).getInt("seq"));
    }
}
