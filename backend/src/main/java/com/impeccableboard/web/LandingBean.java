package com.impeccableboard.web;

import com.impeccableboard.kit.KitCatalog;
import com.impeccableboard.kit.KitException;
import com.impeccableboard.kit.KitRules;
import com.impeccableboard.kit.ProjectKit;
import com.impeccableboard.room.CreatedRoom;
import com.impeccableboard.room.RoomStore;
import jakarta.faces.application.FacesMessage;
import jakarta.faces.context.ExternalContext;
import jakarta.faces.context.FacesContext;
import jakarta.faces.model.SelectItem;
import jakarta.faces.view.ViewScoped;
import jakarta.inject.Inject;
import jakarta.inject.Named;
import jakarta.servlet.http.Part;

import java.io.IOException;
import java.io.InputStream;
import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * The "start a notebook" form on the landing page. It handles the kit and how long
 * to keep the notebook. The topic itself is typed into a field with no name, so the
 * browser never sends it: it goes straight into the encrypted notebook.
 */
@Named("landing")
@ViewScoped
public class LandingBean implements Serializable {
    public record Expiry(int hours, String label) {
    }

    public record Step(String id, String label) {
    }

    static final List<Expiry> EXPIRIES = List.of(
            new Expiry(24, "Keep for 1 day"),
            new Expiry(168, "Keep for 1 week"),
            new Expiry(720, "Keep for 1 month"),
            new Expiry(8760, "Keep for the whole year"));

    @Inject
    KitCatalog catalog;

    @Inject
    RoomStore rooms;

    private String kitParam;
    static final String DEFAULT_MODE = "hackathon-sprint";

    private String kitId = DEFAULT_MODE;
    private ProjectKit kit;
    private int expiryHours = 168;
    private transient Part kitFile;

    /** /?kit=hackathon-sprint, from the kits page. */
    public void applyKitParam() {
        if (kitParam != null && !kitParam.isBlank()) {
            kitId = kitParam;
            chooseKit();
        }
    }

    public void chooseKit() {
        if (kitId == null || kitId.isBlank()) {
            kit = null;
            kitId = "";
            return;
        }
        if (kit != null && kitId.equals(kit.getId())) return;
        kit = catalog.find(kitId).orElse(null);
        if (kit == null) kitId = DEFAULT_MODE;
    }

    public void importKit() {
        if (kitFile == null || kitFile.getSize() == 0) {
            error("Choose a kit file (.json) first.");
            return;
        }
        try {
            if (kitFile.getSize() > KitRules.MAX_FILE_BYTES) throw new KitException("Kit files must be smaller than 64 KB.");
            String json;
            try (InputStream in = kitFile.getInputStream()) {
                json = new String(in.readNBytes(KitRules.MAX_FILE_BYTES + 1), StandardCharsets.UTF_8);
            }
            kit = KitRules.parse(json);
            kitId = kit.getId();
            info("Imported “" + kit.getName() + "”.");
        } catch (KitException e) {
            error(e.getMessage());
        } catch (IOException e) {
            error("That kit could not be read.");
        }
    }

    public void exportKit() throws IOException {
        ProjectKit clean;
        try {
            clean = KitRules.clean(kit);
        } catch (KitException e) {
            error(e.getMessage());
            return;
        }
        FacesContext faces = FacesContext.getCurrentInstance();
        ExternalContext external = faces.getExternalContext();
        byte[] body = KitRules.toJson(clean).getBytes(StandardCharsets.UTF_8);
        external.responseReset();
        external.setResponseContentType("application/json");
        external.setResponseCharacterEncoding("UTF-8");
        external.setResponseContentLength(body.length);
        external.setResponseHeader("Content-Disposition", "attachment; filename=\"" + clean.getId() + ".json\"");
        external.getResponseOutputStream().write(body);
        faces.responseComplete();
    }

    /** Creates the room on the server and hands the one-time share links to the next page. */
    public String create() {
        if (kit == null || !kit.getId().equals(kitId)) {
            kit = null;
            chooseKit();
        }
        if (kit == null) {
            kitId = DEFAULT_MODE;
            chooseKit();
        }
        String kitJson = null;
        String kitName = null;
        if (kit != null) {
            try {
                ProjectKit clean = KitRules.clean(kit);
                kitJson = KitRules.toJson(clean);
                kitName = clean.getName();
            } catch (KitException e) {
                error(e.getMessage());
                return null;
            }
        }
        CreatedRoom created = rooms.create(expiryHours);
        FacesContext.getCurrentInstance().getExternalContext().getFlash()
                .put(ReadyBean.FLASH_KEY, new ReadyBean.ReadyRoom(created, kitJson, kitName));
        return "/ready?faces-redirect=true";
    }

    public List<SelectItem> getKitOptions() {
        List<SelectItem> options = new ArrayList<>();
        options.add(new SelectItem("", "Blank notebook"));
        catalog.getAll().forEach(candidate -> options.add(new SelectItem(candidate.getId(), candidate.getName())));
        if (kit != null && !catalog.isBuiltIn(kit.getId())) options.add(new SelectItem(kit.getId(), kit.getName()));
        return options;
    }

    public List<Step> getSteps() {
        return KitRules.PHASES.stream().map(id -> new Step(id, KitRules.PHASE_LABELS.get(id) + " step tip")).toList();
    }

    public List<Expiry> getExpiries() {
        return EXPIRIES;
    }

    private static void error(String message) {
        FacesContext.getCurrentInstance().addMessage(null, new FacesMessage(FacesMessage.SEVERITY_ERROR, message, null));
    }

    private static void info(String message) {
        FacesContext.getCurrentInstance().addMessage(null, new FacesMessage(FacesMessage.SEVERITY_INFO, message, null));
    }

    public String getKitParam() { return kitParam; }
    public void setKitParam(String kitParam) { this.kitParam = kitParam; }
    public String getKitId() { return kitId; }
    public void setKitId(String kitId) { this.kitId = kitId; }
    public ProjectKit getKit() { return kit; }
    public int getExpiryHours() { return expiryHours; }
    public void setExpiryHours(int expiryHours) { this.expiryHours = expiryHours; }
    public Part getKitFile() { return kitFile; }
    public void setKitFile(Part kitFile) { this.kitFile = kitFile; }
}
