package com.impeccableboard.web;

import com.impeccableboard.realtime.RoomHub;
import com.impeccableboard.room.Room;
import com.impeccableboard.room.RoomStore;
import jakarta.enterprise.context.RequestScoped;
import jakarta.faces.context.FacesContext;
import jakarta.inject.Inject;
import jakarta.inject.Named;

/**
 * /r/{id}: checks on the server that the notebook exists before loading the canvas,
 * and shows a proper "not found" page otherwise. Everything inside the notebook is
 * encrypted, so the page only knows when it was created and when it expires.
 */
@Named("notebook")
@RequestScoped
public class NotebookPageBean {
    @Inject
    RoomStore rooms;

    @Inject
    RoomHub hub;

    private String id;
    private Room room;

    public void load() {
        room = rooms.findLive(id).orElse(null);
        if (room == null) FacesContext.getCurrentInstance().getExternalContext().setResponseStatus(404);
    }

    public boolean isFound() { return room != null; }
    public String getExpiresOn() { return Dates.day(room.getExpiresAt()); }
    public long getExpiresAt() { return room.getExpiresAt(); }
    public String getConnectedLabel() {
        int count = hub.connectedTo(room.getId());
        return count == 0 ? "Nobody is here yet" : count == 1 ? "1 person is here" : count + " people are here";
    }
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
}
