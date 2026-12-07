package com.impeccableboard.attachment;

import jakarta.persistence.*;

import java.io.Serializable;
import java.util.Objects;

/** An attachment as the server sees it: an AES-GCM envelope it cannot open. */
@Entity
@Table(name = "attachments", indexes = @Index(name = "idx_attachments_room", columnList = "room_id"))
@IdClass(Attachment.Key.class)
@NamedQuery(name = Attachment.USAGE, query = "SELECT COUNT(a), COALESCE(SUM(a.size), 0) FROM Attachment a WHERE a.roomId = :roomId")
@NamedQuery(name = Attachment.DELETE_FOR_ROOM, query = "DELETE FROM Attachment a WHERE a.roomId = :roomId")
public class Attachment {
    public static final String USAGE = "Attachment.usage";
    public static final String DELETE_FOR_ROOM = "Attachment.deleteForRoom";

    @Id
    @Column(name = "room_id", length = 36)
    private String roomId;

    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "mime_type", nullable = false, length = 120)
    private String mimeType;

    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false, length = 536_870_912)
    private byte[] ciphertext;

    @Column(nullable = false)
    private long size;

    @Column(name = "created_at", nullable = false)
    private long createdAt;

    protected Attachment() {
    }

    public Attachment(String roomId, String id, String mimeType, byte[] ciphertext, long createdAt) {
        this.roomId = roomId;
        this.id = id;
        this.mimeType = mimeType;
        this.ciphertext = ciphertext;
        this.size = ciphertext.length;
        this.createdAt = createdAt;
    }

    public String getRoomId() { return roomId; }
    public String getId() { return id; }
    public String getMimeType() { return mimeType; }
    public byte[] getCiphertext() { return ciphertext; }
    public long getSize() { return size; }
    public long getCreatedAt() { return createdAt; }

    public static class Key implements Serializable {
        private String roomId;
        private String id;

        public Key() {
        }

        public Key(String roomId, String id) {
            this.roomId = roomId;
            this.id = id;
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof Key k && Objects.equals(roomId, k.roomId) && Objects.equals(id, k.id);
        }

        @Override
        public int hashCode() {
            return Objects.hash(roomId, id);
        }
    }
}
