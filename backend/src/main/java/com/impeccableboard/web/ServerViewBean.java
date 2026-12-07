package com.impeccableboard.web;

import com.impeccableboard.config.BoardConfig;
import com.impeccableboard.realtime.RoomHub;
import com.impeccableboard.room.RoomStore;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.inject.Named;

/** Live numbers for the privacy page: everything the server can count, and nothing it can read. */
@Named("serverView")
@RequestScoped
public class ServerViewBean {
    @Inject
    RoomStore rooms;

    @Inject
    RoomHub hub;

    private RoomStore.Totals totals;

    @PostConstruct
    void load() {
        totals = rooms.totals();
    }

    public long getNotebooks() { return totals.notebooks(); }
    public long getEncryptedEvents() { return totals.encryptedEvents(); }
    public String getEncryptedStorage() {
        long bytes = totals.encryptedAttachmentBytes();
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return (bytes / 1024) + " KB";
        return String.format(java.util.Locale.ROOT, "%.1f MB", bytes / (1024.0 * 1024));
    }
    public int getConnected() { return hub.connectedTotal(); }
    public String getVersion() { return BoardConfig.VERSION; }
}
