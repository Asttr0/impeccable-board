package com.impeccableboard.web;

import com.impeccableboard.room.CreatedRoom;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.RequestScoped;
import jakarta.faces.context.FacesContext;
import jakarta.inject.Named;

import java.io.Serializable;

/**
 * The "your notebook is ready" page. The room and its three capabilities arrive once,
 * through the Faces flash; reloading the page does not show them again. The browser
 * adds the secret key to each link, so the server never sees a complete link.
 */
@Named("ready")
@RequestScoped
public class ReadyBean {
    static final String FLASH_KEY = "impeccable-board.ready";

    public record ReadyRoom(CreatedRoom room, String kitJson, String kitName) implements Serializable {
    }

    private ReadyRoom ready;

    @PostConstruct
    void load() {
        Object value = FacesContext.getCurrentInstance().getExternalContext().getFlash().get(FLASH_KEY);
        ready = value instanceof ReadyRoom room ? room : null;
    }

    public boolean isAvailable() { return ready != null; }
    public String getRoomId() { return ready.room().roomId(); }
    public CreatedRoom.RoomCapabilities getCapabilities() { return ready.room().capabilities(); }
    public String getExpiresOn() { return Dates.day(ready.room().expiresAt()); }
    public String getKitJson() { return ready.kitJson() == null ? "" : ready.kitJson(); }
    public String getKitName() { return ready.kitName(); }
}
