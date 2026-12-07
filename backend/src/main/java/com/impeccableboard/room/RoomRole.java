package com.impeccableboard.room;

import java.util.Locale;

/** What a capability link allows. */
public enum RoomRole {
    FACILITATOR, EDITOR, VIEWER;

    /** Lower-case name used on the wire ("facilitator", "editor", "viewer"). */
    public String wireName() {
        return name().toLowerCase(Locale.ROOT);
    }

    /** Which encrypted channels a role may publish to. Mirrors the Node server's maySend. */
    public boolean maySend(String channel) {
        if (this == VIEWER) return "presence".equals(channel);
        if ("control".equals(channel)) return this == FACILITATOR;
        return true;
    }
}
