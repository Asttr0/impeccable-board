package com.impeccableboard.config;

import com.impeccableboard.web.RouteFilterAccess;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class WebRulesTest {
    @Test
    void cleanUrlsMapToFacesViews() {
        assertEquals(Optional.of("/index.xhtml"), RouteFilterAccess.route("/"));
        assertEquals(Optional.of("/kits.xhtml"), RouteFilterAccess.route("/kits"));
        assertEquals(Optional.of("/privacy.xhtml"), RouteFilterAccess.route("/privacy"));
        assertEquals(Optional.of("/room.xhtml?id=0f8fad5b-d9cb-469f-a165-70867728950e"),
                RouteFilterAccess.route("/r/0F8FAD5B-D9CB-469F-A165-70867728950E"));
    }

    @Test
    void leavesApiSocketAssetsAndBadIdsAlone() {
        assertTrue(RouteFilterAccess.route("/api/health").isEmpty());
        assertTrue(RouteFilterAccess.route("/socket").isEmpty());
        assertTrue(RouteFilterAccess.route("/assets/room.js").isEmpty());
        assertTrue(RouteFilterAccess.route("/r/not-a-room").isEmpty());
        assertTrue(RouteFilterAccess.route("/r/../WEB-INF/web.xml").isEmpty());
    }
}
