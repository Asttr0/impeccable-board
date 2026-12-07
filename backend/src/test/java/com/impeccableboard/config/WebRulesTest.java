package com.impeccableboard.config;

import com.impeccableboard.web.SpaFallbackFilterAccess;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class WebRulesTest {
    @Test
    void spaFallbackSkipsApiAndSocket() {
        assertTrue(SpaFallbackFilterAccess.isAppRoute("/room/abc"));
        assertTrue(SpaFallbackFilterAccess.isAppRoute("/"));
        assertFalse(SpaFallbackFilterAccess.isAppRoute("/api/health"));
        assertFalse(SpaFallbackFilterAccess.isAppRoute("/socket"));
        assertFalse(SpaFallbackFilterAccess.isAppRoute("/../WEB-INF/web.xml"));
    }
}
