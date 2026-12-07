package com.impeccableboard.room;

/** Returned once, at creation: the only time the raw capabilities exist on the server. */
public record CreatedRoom(String roomId, RoomCapabilities capabilities, long expiresAt) implements java.io.Serializable {
    public record RoomCapabilities(String facilitator, String editor, String viewer) implements java.io.Serializable {
    }
}
