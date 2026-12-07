package com.impeccableboard.room;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class CapabilitiesTest {
    @Test
    void tokensAreLongRandomAndUrlSafe() {
        String a = Capabilities.newToken();
        String b = Capabilities.newToken();
        assertNotEquals(a, b);
        assertEquals(43, a.length());
        assertTrue(a.matches("[A-Za-z0-9_-]+"));
    }

    @Test
    void digestMatchesNodeSha256Hex() {
        // sha256("abc") as produced by node:crypto createHash("sha256").digest("hex")
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", Capabilities.digest("abc"));
    }

    @Test
    void matchReturnsTheRoleOfTheCapability() {
        String f = Capabilities.newToken(), e = Capabilities.newToken(), v = Capabilities.newToken();
        String fh = Capabilities.digest(f), eh = Capabilities.digest(e), vh = Capabilities.digest(v);
        assertEquals(RoomRole.FACILITATOR, Capabilities.match(f, fh, eh, vh));
        assertEquals(RoomRole.EDITOR, Capabilities.match(e, fh, eh, vh));
        assertEquals(RoomRole.VIEWER, Capabilities.match(v, fh, eh, vh));
        assertNull(Capabilities.match("nope", fh, eh, vh));
        assertNull(Capabilities.match("", fh, eh, vh));
        assertNull(Capabilities.match(null, fh, eh, vh));
    }

    @Test
    void expiredRoomsGrantNothing() {
        String f = Capabilities.newToken();
        Room room = new Room("r", Capabilities.digest(f), "x", "y", 0, 1000);
        assertEquals(RoomRole.FACILITATOR, room.authorize(f, 999));
        assertNull(room.authorize(f, 1001));
    }

    @Test
    void lifetimeIsClampedLikeTheNodeServer() {
        assertEquals(1, RoomStore.boundedHours(0));
        assertEquals(1, RoomStore.boundedHours(-5));
        assertEquals(24, RoomStore.boundedHours(24));
        assertEquals(24 * 365, RoomStore.boundedHours(1e9));
        assertEquals(168, RoomStore.boundedHours(Double.NaN));
    }

    @Test
    void channelPermissionsMatchMaySend() {
        assertTrue(RoomRole.VIEWER.maySend("presence"));
        assertFalse(RoomRole.VIEWER.maySend("scene"));
        assertFalse(RoomRole.EDITOR.maySend("control"));
        assertTrue(RoomRole.EDITOR.maySend("scene"));
        assertTrue(RoomRole.EDITOR.maySend("session"));
        assertTrue(RoomRole.FACILITATOR.maySend("control"));
        assertEquals("facilitator", RoomRole.FACILITATOR.wireName());
    }
}
