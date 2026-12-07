package com.impeccableboard.realtime;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.websocket.Session;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.logging.Level;
import java.util.logging.Logger;

/** Open WebSocket sessions grouped by room, for broadcasting. */
@ApplicationScoped
public class RoomHub {
    private static final Logger LOG = Logger.getLogger(RoomHub.class.getName());

    private final Map<String, Set<Session>> rooms = new ConcurrentHashMap<>();

    public void join(String roomId, Session session) {
        rooms.computeIfAbsent(roomId, k -> ConcurrentHashMap.newKeySet()).add(session);
    }

    public void leave(String roomId, Session session) {
        rooms.computeIfPresent(roomId, (k, sessions) -> {
            sessions.remove(session);
            return sessions.isEmpty() ? null : sessions;
        });
    }

    /** Open connections in one room (people, or tabs, currently in the notebook). */
    public int connectedTo(String roomId) {
        return rooms.getOrDefault(roomId, Set.of()).size();
    }

    public int connectedTotal() {
        return rooms.values().stream().mapToInt(Set::size).sum();
    }

    /** Session property: highest seq already delivered to this socket in its welcome replay. */
    public static final String REPLAYED_UP_TO = "replayedUpTo";

    public void broadcast(String roomId, String message, Session except) {
        broadcast(roomId, 0, message, except);
    }

    /**
     * Sends to everyone in the room except {@code except}. A stored event
     * ({@code seq > 0}) is skipped for sockets whose welcome replay already contained it.
     */
    public void broadcast(String roomId, long seq, String message, Session except) {
        for (Session peer : rooms.getOrDefault(roomId, Set.of())) {
            if (peer == except || !peer.isOpen()) continue;
            synchronized (peer) {
                Object replayed = peer.getUserProperties().get(REPLAYED_UP_TO);
                if (seq > 0 && replayed instanceof Long upTo && seq <= upTo) continue;
                send(peer, message);
            }
        }
    }

    /** Disconnects everyone in a room, e.g. after the facilitator deletes it. */
    public void closeRoom(String roomId) {
        Set<Session> sessions = rooms.remove(roomId);
        if (sessions == null) return;
        for (Session session : sessions) {
            try {
                session.close();
            } catch (IOException ignored) {
                // already gone
            }
        }
    }

    /** Basic remote sends must not overlap on one session, so they are serialized per session. */
    public static void send(Session session, String message) {
        synchronized (session) {
            try {
                if (session.isOpen()) session.getBasicRemote().sendText(message);
            } catch (IOException | IllegalStateException e) {
                LOG.log(Level.FINE, "Dropping message to closed socket", e);
            }
        }
    }
}
