package com.impeccableboard.template;

import jakarta.json.JsonObject;
import jakarta.json.JsonString;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class TemplateCatalogTest {
    private final TemplateCatalog catalog = new TemplateCatalog();

    @Test
    void everyTemplateHasUniqueIdsAndFramesHoldOnlyTheirNotes() {
        for (CanvasTemplate template : catalog.all()) {
            List<JsonObject> elements = catalog.skeletons(template.id()).orElseThrow().getValuesAs(JsonObject.class);
            Set<String> ids = new HashSet<>();
            for (JsonObject element : elements) assertTrue(ids.add(element.getString("id")), template.id());
            for (JsonObject frame : elements.stream().filter(e -> "frame".equals(e.getString("type"))).toList()) {
                for (JsonString child : frame.getJsonArray("children").getValuesAs(JsonString.class)) {
                    assertTrue(ids.contains(child.getString()), template.id());
                }
            }
            assertTrue(elements.stream().anyMatch(e -> e.getString("id").startsWith("note-")), template.id());
        }
    }

    @Test
    void onlyTheMindMapAsksForTheTopicAndUnknownIdsAreEmpty() {
        assertTrue(catalog.skeletons("mind-map").orElseThrow().toString().contains(TemplateCatalog.TOPIC));
        assertFalse(catalog.skeletons("swot").orElseThrow().toString().contains(TemplateCatalog.TOPIC));
        assertTrue(catalog.skeletons("nope").isEmpty());
    }
}
