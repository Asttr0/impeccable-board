package com.impeccableboard.room;

import jakarta.persistence.*;

/** One encrypted event in a room's append-only log. The envelope is opaque JSON. */
@Entity
@Table(name = "events", indexes = @Index(name = "idx_events_room_seq", columnList = "room_id, seq"))
@NamedQuery(name = StoredEvent.AFTER, query = "SELECT e FROM StoredEvent e WHERE e.roomId = :roomId AND e.seq > :after ORDER BY e.seq")
@NamedQuery(name = StoredEvent.DELETE_FOR_ROOM, query = "DELETE FROM StoredEvent e WHERE e.roomId = :roomId")
public class StoredEvent {
    public static final String AFTER = "StoredEvent.after";
    public static final String DELETE_FOR_ROOM = "StoredEvent.deleteForRoom";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long seq;

    @Column(name = "room_id", nullable = false, length = 36)
    private String roomId;

    @Column(nullable = false, length = 4_194_304)
    private String envelope;

    @Column(name = "created_at", nullable = false)
    private long createdAt;

    protected StoredEvent() {
    }

    public StoredEvent(String roomId, String envelope, long createdAt) {
        this.roomId = roomId;
        this.envelope = envelope;
        this.createdAt = createdAt;
    }

    public long getSeq() { return seq; }
    public String getRoomId() { return roomId; }
    public String getEnvelope() { return envelope; }
    public long getCreatedAt() { return createdAt; }
}
