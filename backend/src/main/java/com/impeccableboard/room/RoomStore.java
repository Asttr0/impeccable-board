package com.impeccableboard.room;

import com.impeccableboard.attachment.Attachment;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;

import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;

/** Rooms and their encrypted event log (port of server/store.ts). */
@ApplicationScoped
@Transactional
public class RoomStore {
    static final long DEFAULT_HOURS = 168;
    static final long MAX_HOURS = 24 * 365;
    private static final int MAX_REPLAY = 10_000;

    @PersistenceContext
    EntityManager em;

    Clock clock = Clock.systemUTC();

    /** Clamp a requested lifetime to 1 hour .. 1 year, like the original server. */
    public static long boundedHours(double requested) {
        if (Double.isNaN(requested) || Double.isInfinite(requested)) return DEFAULT_HOURS;
        return (long) Math.min(Math.max(requested, 1), MAX_HOURS);
    }

    public CreatedRoom create(double expiresInHours) {
        String roomId = UUID.randomUUID().toString();
        var caps = new CreatedRoom.RoomCapabilities(Capabilities.newToken(), Capabilities.newToken(), Capabilities.newToken());
        long now = clock.millis();
        long expiresAt = now + boundedHours(expiresInHours) * 60 * 60 * 1000;
        em.persist(new Room(roomId,
                Capabilities.digest(caps.facilitator()),
                Capabilities.digest(caps.editor()),
                Capabilities.digest(caps.viewer()),
                now, expiresAt));
        return new CreatedRoom(roomId, caps, expiresAt);
    }

    @Transactional(Transactional.TxType.SUPPORTS)
    public Optional<RoomRole> authorize(String roomId, String capability) {
        if (roomId == null || capability == null) return Optional.empty();
        Room room = em.find(Room.class, roomId);
        return room == null ? Optional.empty() : Optional.ofNullable(room.authorize(capability, clock.millis()));
    }

    /** A room that exists and has not expired, for the notebook page. Only lifetimes are known here. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public Optional<Room> findLive(String roomId) {
        if (roomId == null || !roomId.matches("[a-fA-F0-9-]{36}")) return Optional.empty();
        Room room = em.find(Room.class, roomId);
        return room == null || room.getExpiresAt() <= clock.millis() ? Optional.empty() : Optional.of(room);
    }

    /** Counts for the public "what the server sees" page. None of them reveal content. */
    public record Totals(long notebooks, long encryptedEvents, long encryptedAttachmentBytes) {
    }

    @Transactional(Transactional.TxType.SUPPORTS)
    public Totals totals() {
        long rooms = em.createQuery("SELECT COUNT(r) FROM Room r WHERE r.expiresAt > :now", Long.class)
                .setParameter("now", clock.millis()).getSingleResult();
        long events = em.createQuery("SELECT COUNT(e) FROM StoredEvent e", Long.class).getSingleResult();
        Long bytes = em.createQuery("SELECT SUM(a.size) FROM Attachment a", Long.class).getSingleResult();
        return new Totals(rooms, events, bytes == null ? 0 : bytes);
    }

    /**
     * Appends an event if the room still exists and has not expired. The room row
     * is read with a shared lock, so a concurrent delete or prune cannot leave an
     * orphaned event behind. Returns empty if the room is gone.
     */
    public OptionalLong appendEvent(String roomId, String envelopeJson) {
        Room room = em.find(Room.class, roomId, LockModeType.PESSIMISTIC_READ);
        if (room == null || room.getExpiresAt() < clock.millis()) return OptionalLong.empty();
        StoredEvent event = new StoredEvent(roomId, envelopeJson, clock.millis());
        em.persist(event);
        em.flush();
        return OptionalLong.of(event.getSeq());
    }

    @Transactional(Transactional.TxType.SUPPORTS)
    public List<StoredEvent> eventsAfter(String roomId, long after) {
        return eventsAfter(roomId, after, MAX_REPLAY);
    }

    /** Up to {@code limit} stored events after {@code after}, oldest first. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public List<StoredEvent> eventsAfter(String roomId, long after, int limit) {
        return em.createNamedQuery(StoredEvent.AFTER, StoredEvent.class)
                .setParameter("roomId", roomId)
                .setParameter("after", after)
                .setMaxResults(Math.min(Math.max(limit, 1), MAX_REPLAY))
                .getResultList();
    }

    public void delete(String roomId) {
        em.createNamedQuery(StoredEvent.DELETE_FOR_ROOM).setParameter("roomId", roomId).executeUpdate();
        em.createNamedQuery(Attachment.DELETE_FOR_ROOM).setParameter("roomId", roomId).executeUpdate();
        Room room = em.find(Room.class, roomId);
        if (room != null) em.remove(room);
    }

    /** Deletes expired rooms with everything in them. Returns the removed room ids. */
    public List<String> pruneExpired() {
        List<String> ids = em.createNamedQuery(Room.EXPIRED_IDS, String.class)
                .setParameter("now", clock.millis())
                .getResultList();
        ids.forEach(this::delete);
        return ids;
    }
}
