package com.impeccableboard.kit;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class KitRulesTest {
    private final KitCatalog catalog = new KitCatalog();

    /** The TypeScript notebook checks kits against the same fixture, so both sides agree on the format. */
    @Test
    void builtInKitsMatchTheSharedFixture() throws IOException {
        String fixture = Files.readString(Path.of("../shared/fixtures/project-kits.json"));
        var expected = jakarta.json.Json.createReader(new java.io.StringReader(fixture)).readArray();
        var actual = jakarta.json.Json.createReader(new java.io.StringReader(
                jakarta.json.bind.JsonbBuilder.create().toJson(catalog.getAll()))).readArray();
        assertEquals(expected, actual);
    }

    @Test
    void exportedKitsImportUnchanged() {
        for (ProjectKit kit : catalog.getAll()) {
            ProjectKit back = KitRules.parse(KitRules.toJson(kit));
            assertEquals(KitRules.toJson(kit), KitRules.toJson(back));
        }
    }

    @Test
    void rejectsBrokenKitsWithReadableMessages() {
        assertEquals("That file is not valid JSON.", assertThrows(KitException.class, () -> KitRules.parse("{oops")).getMessage());
        assertEquals("Only kit schema version 1 is supported.", assertThrows(KitException.class, () -> KitRules.parse("{\"schemaVersion\":2}")).getMessage());
        assertTrue(assertThrows(KitException.class, () -> KitRules.parse("{\"schemaVersion\":1}")).getMessage().contains("phase guidance"));
        String noName = KitRules.toJson(catalog.getAll().get(0)).replace("\"Group project kickoff\"", "\"  \"");
        assertTrue(assertThrows(KitException.class, () -> KitRules.parse(noName)).getMessage().contains("Kit name"));
    }

    @Test
    void dropsUnknownKeysAndCleansTheId() {
        String json = KitRules.toJson(catalog.getAll().get(0))
                .replace("\"schemaVersion\"", "\"execute\": \"alert(1)\", \"schemaVersion\"")
                .replace("\"group-project-kickoff\"", "\"My Kit!\"");
        ProjectKit kit = KitRules.parse(json);
        assertEquals("my-kit-", kit.getId());
        assertFalse(KitRules.toJson(kit).contains("execute"));
    }

    @Test
    void editedKitsAreTrimmedAndChecked() {
        ProjectKit kit = catalog.find("hackathon-sprint").orElseThrow();
        kit.setName("  Weekend build  ");
        assertEquals("Weekend build", KitRules.clean(kit).getName());
        kit.getPhaseGuidance().put("reveal", "x".repeat(281));
        assertThrows(KitException.class, () -> KitRules.clean(kit));
    }

    @Test
    void catalogHandsOutCopies() {
        ProjectKit first = catalog.find("research-paper").orElseThrow();
        first.getPhaseGuidance().put("cluster", "changed");
        assertNotEquals("changed", catalog.find("research-paper").orElseThrow().getPhaseGuidance().get("cluster"));
    }
}
