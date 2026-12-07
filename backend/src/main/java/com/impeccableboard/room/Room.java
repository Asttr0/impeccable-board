package com.impeccableboard.room;

import jakarta.persistence.*;

/**
 * A room. The server only knows capability digests and lifetimes: board
 * content never reaches it unencrypted.
 */
@Entity
@Table(name = "rooms")
@NamedQuery(name = Room.EXPIRED_IDS, query = "SELECT r.id FROM Room r WHERE r.expiresAt < :now")
public class Room {
    public static final String EXPIRED_IDS = "Room.expiredIds";

    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "facilitator_hash", nullable = false, length = 64)
    private String facilitatorHash;

    @Column(name = "editor_hash", nullable = false, length = 64)
    private String editorHash;

    @Column(name = "viewer_hash", nullable = false, length = 64)
    private String viewerHash;

    @Column(name = "created_at", nullable = false)
    private long createdAt;

    @Column(name = "expires_at", nullable = false)
    private long expiresAt;

    @Column(nullable = false)
    private boolean finalized;

    protected Room() {
    }

    public Room(String id, String facilitatorHash, String editorHash, String viewerHash, long createdAt, long expiresAt) {
        this.id = id;
        this.facilitatorHash = facilitatorHash;
        this.editorHash = editorHash;
        this.viewerHash = viewerHash;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public RoomRole authorize(String capability, long now) {
        if (expiresAt < now) return null;
        return Capabilities.match(capability, facilitatorHash, editorHash, viewerHash);
    }

    public String getId() { return id; }
    public long getCreatedAt() { return createdAt; }
    public long getExpiresAt() { return expiresAt; }
    public boolean isFinalized() { return finalized; }
}
