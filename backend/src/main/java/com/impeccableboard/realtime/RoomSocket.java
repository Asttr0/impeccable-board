package com.impeccableboard.realtime;

import com.impeccableboard.room.RoomRole;
import com.impeccableboard.room.RoomStore;
import jakarta.inject.Inject;
import jakarta.websocket.CloseReason;
import jakarta.websocket.OnClose;
import jakarta.websocket.OnError;
import jakarta.websocket.OnMessage;
import jakarta.websocket.OnOpen;
import jakarta.websocket.Session;
import jakarta.websocket.server.ServerEndpoint;

import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Real-time relay at /socket?room=..&cap=..&after=..
 * Stores and fans out encrypted envelopes; presence is relayed but not stored.
 */
@ServerEndpoint("/socket")
public class RoomSocket {
    static final int MAX_MESSAGE_BYTES = 2 * 1024 * 1024;
    static final int MAX_EVENTS_PER_SECOND = 30;
    /** Live cursors and presence pings are small, relayed only and never stored, so they get their own budget. */
    static final int MAX_EPHEMERAL_PER_SECOND = 40;
    /** The welcome replay is sent in pages so a long-running notebook still arrives complete. */
    static final int REPLAY_PAGE = 2000;

    private static final String ROOM = "roomId";
    private static final String ROLE = "role";
    private static final String TIMES = "eventTimes";
    private static final String EPHEMERAL_TIMES = "ephemeralTimes";

    @Inject
    RoomStore rooms;

    @Inject
    RoomHub hub;

    @OnOpen
    public void open(Session session) throws IOException {
        Map<String, List<String>> params = session.getRequestParameterMap();
        String roomId = first(params, "room");
        Optional<RoomRole> role = rooms.authorize(roomId, first(params, "cap"));
        if (role.isEmpty()) {
            session.close(new CloseReason(CloseReason.CloseCodes.VIOLATED_POLICY, "Invalid room link"));
            return;
        }
        session.setMaxTextMessageBufferSize(MAX_MESSAGE_BYTES);
        session.getUserProperties().put(ROOM, roomId);
        session.getUserProperties().put(ROLE, role.get());
        session.getUserProperties().put(TIMES, new ArrayDeque<Long>());
        session.getUserProperties().put(EPHEMERAL_TIMES, new ArrayDeque<Long>());

        long after = Math.max(0, parseLong(first(params, "after")));
        // Join first, then replay, while holding the session's send lock: an event
        // appended in between is either in the replay or broadcast after the welcome
        // (never lost), and broadcasts of events already replayed are skipped by seq.
        synchronized (session) {
            hub.join(roomId, session);
            var events = page(roomId, after);
            long replayedUpTo = events.isEmpty() ? after : events.getLast().seq();
            RoomHub.send(session, Protocol.welcome(role.get().wireName(), events));
            // Earlier versions stopped after the first page, so big notebooks opened incomplete.
            while (events.size() == REPLAY_PAGE) {
                events = page(roomId, replayedUpTo);
                if (events.isEmpty()) break;
                replayedUpTo = events.getLast().seq();
                RoomHub.send(session, Protocol.replay(events));
            }
            session.getUserProperties().put(RoomHub.REPLAYED_UP_TO, replayedUpTo);
        }
    }

    @OnMessage
    public void message(Session session, String raw) {
        String roomId = (String) session.getUserProperties().get(ROOM);
        RoomRole role = (RoomRole) session.getUserProperties().get(ROLE);
        if (roomId == null || role == null) return;
        try {
            Protocol.IncomingEvent event = Protocol.parse(raw, roomId);
            if (event == null) return;
            if (rateLimited(session, "presence".equals(event.channel()))) {
                // Dropping a cursor position is harmless; the next one replaces it.
                if (!"presence".equals(event.channel())) RoomHub.send(session, Protocol.error("Slow down and try again."));
                return;
            }
            if (!role.maySend(event.channel())) {
                RoomHub.send(session, Protocol.error("This link cannot perform that action."));
                return;
            }
            if ("presence".equals(event.channel())) {
                hub.broadcast(roomId, Protocol.event(0, event.envelopeJson()), session);
                return;
            }
            var seq = rooms.appendEvent(roomId, event.envelopeJson());
            if (seq.isEmpty()) {
                // Room expired or was deleted after this socket connected.
                RoomHub.send(session, Protocol.error("This room has expired or was deleted."));
                closeQuietly(session);
                return;
            }
            hub.broadcast(roomId, seq.getAsLong(), Protocol.event(seq.getAsLong(), event.envelopeJson()), session);
            RoomHub.send(session, Protocol.ack(seq.getAsLong(), event.eventId()));
        } catch (RuntimeException e) {
            RoomHub.send(session, Protocol.error("Unreadable update."));
        }
    }

    @OnClose
    public void close(Session session) {
        String roomId = (String) session.getUserProperties().get(ROOM);
        if (roomId == null) return;
        hub.leave(roomId, session);
        hub.broadcast(roomId, Protocol.PEER_LEFT, session);
    }

    @OnError
    public void error(Session session, Throwable error) {
        // Too-large frames and dropped connections land here; onClose does the cleanup.
    }

    private static void closeQuietly(Session session) {
        try {
            session.close(new CloseReason(CloseReason.CloseCodes.VIOLATED_POLICY, "Room closed"));
        } catch (IOException ignored) {
            // already closed
        }
    }

    private List<Protocol.LoggedEvent> page(String roomId, long after) {
        return rooms.eventsAfter(roomId, after, REPLAY_PAGE).stream()
                .map(e -> new Protocol.LoggedEvent(e.getSeq(), e.getEnvelope()))
                .toList();
    }

    @SuppressWarnings("unchecked")
    private static boolean rateLimited(Session session, boolean ephemeral) {
        Deque<Long> times = (Deque<Long>) session.getUserProperties().get(ephemeral ? EPHEMERAL_TIMES : TIMES);
        return limited(times, System.currentTimeMillis(), ephemeral ? MAX_EPHEMERAL_PER_SECOND : MAX_EVENTS_PER_SECOND);
    }

    /** Max {@value #MAX_EVENTS_PER_SECOND} messages in any one-second window. */
    static boolean limited(Deque<Long> times, long now) {
        return limited(times, now, MAX_EVENTS_PER_SECOND);
    }

    /** Max {@code max} messages in any one-second window. */
    static boolean limited(Deque<Long> times, long now, int max) {
        synchronized (times) {
            while (!times.isEmpty() && now - times.peekFirst() >= 1000) times.pollFirst();
            if (times.size() >= max) return true;
            times.addLast(now);
            return false;
        }
    }

    private static String first(Map<String, List<String>> params, String key) {
        List<String> values = params.get(key);
        return values == null || values.isEmpty() ? null : values.get(0);
    }

    private static long parseLong(String value) {
        try {
            return value == null ? 0 : Long.parseLong(value);
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
