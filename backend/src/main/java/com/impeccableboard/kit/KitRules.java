package com.impeccableboard.kit;

import jakarta.json.JsonObject;
import jakarta.json.JsonString;
import jakarta.json.JsonValue;
import jakarta.json.bind.Jsonb;
import jakarta.json.bind.JsonbBuilder;
import jakarta.json.bind.JsonbConfig;

import java.io.StringReader;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Validation for kits that come from outside (an imported file or the kit editor).
 * Same rules as parseRecipe in src/lib/recipes.ts, which still checks kits that arrive
 * from teammates inside the encrypted notebook. Unknown keys are dropped.
 */
public final class KitRules {
    public static final List<String> PHASES = List.of("private-input", "reveal", "cluster", "commit");
    public static final Map<String, String> PHASE_LABELS = Map.of(
            "private-input", "Solo", "reveal", "Share", "cluster", "Group", "commit", "Plan");
    public static final List<String> OUTCOME_IDS = List.of("decision", "rationale", "dissent", "actions");
    public static final int MAX_FILE_BYTES = 64 * 1024;

    /** Created on first use, so the kit lists work without a JSON-B provider. */
    private static final class Holder {
        static final Jsonb JSONB = JsonbBuilder.create(new JsonbConfig().withFormatting(true));
    }

    private KitRules() {
    }

    /** Parse and clean a kit from JSON text. Throws {@link KitException} with a message for the user. */
    public static ProjectKit parse(String json) {
        JsonValue value;
        try (var reader = jakarta.json.Json.createReader(new StringReader(json))) {
            value = reader.readValue();
        } catch (RuntimeException e) {
            throw new KitException("That file is not valid JSON.");
        }
        if (!(value instanceof JsonObject input)) throw new KitException("Kit must be a JSON object.");
        if (!(input.get("schemaVersion") instanceof jakarta.json.JsonNumber version) || version.intValue() != 1
                || !version.isIntegral()) {
            throw new KitException("Only kit schema version 1 is supported.");
        }
        if (!(input.get("phaseGuidance") instanceof JsonObject guidance)) throw new KitException("Kit phase guidance is missing.");
        if (!(input.get("outcomeFields") instanceof jakarta.json.JsonArray fields)) throw new KitException("Kit plan fields are missing.");

        ProjectKit kit = new ProjectKit();
        kit.setId(text(input.get("id"), "Kit id", 80));
        kit.setName(text(input.get("name"), "Kit name", 80));
        kit.setDescription(text(input.get("description"), "Kit description", 240));
        kit.setQuestionPrompt(text(input.get("questionPrompt"), "Question prompt", 240));
        Map<String, String> phaseGuidance = new LinkedHashMap<>();
        for (String phase : PHASES) phaseGuidance.put(phase, text(guidance.get(phase), phase + " guidance", 280));
        kit.setPhaseGuidance(phaseGuidance);

        Map<String, JsonObject> byId = new HashMap<>();
        for (JsonValue candidate : fields) {
            if (candidate instanceof JsonObject field && field.get("id") instanceof JsonString id) byId.put(id.getString(), field);
        }
        for (String id : OUTCOME_IDS) {
            JsonObject field = byId.get(id);
            if (field == null) throw new KitException("Kit plan field " + id + " is missing.");
            kit.getOutcomeFields().add(new OutcomeField(id,
                    text(field.get("label"), id + " label", 60),
                    text(field.get("placeholder"), id + " placeholder", 160),
                    field.get("required") == JsonValue.TRUE));
        }
        return clean(kit);
    }

    /** Check a kit edited in a form, trimming text and normalising the id. Returns a clean copy. */
    public static ProjectKit clean(ProjectKit kit) {
        ProjectKit copy = kit.copy();
        copy.setSchemaVersion(1);
        copy.setId(slug(text(copy.getId(), "Kit id", 80)));
        copy.setName(text(copy.getName(), "Kit name", 80));
        copy.setDescription(text(copy.getDescription(), "Kit description", 240));
        copy.setQuestionPrompt(text(copy.getQuestionPrompt(), "Question prompt", 240));
        Map<String, String> guidance = new LinkedHashMap<>();
        for (String phase : PHASES) guidance.put(phase, text(copy.getPhaseGuidance().get(phase), PHASE_LABELS.get(phase) + " step tip", 280));
        copy.setPhaseGuidance(guidance);
        for (String id : OUTCOME_IDS) {
            if (copy.getOutcomeFields().stream().noneMatch(field -> id.equals(field.getId()))) {
                throw new KitException("Kit plan field " + id + " is missing.");
            }
        }
        copy.setOutcomeFields(OUTCOME_IDS.stream().map(id -> {
            OutcomeField field = copy.getOutcomeFields().stream().filter(f -> id.equals(f.getId())).findFirst().orElseThrow();
            return new OutcomeField(id, text(field.getLabel(), id + " label", 60), text(field.getPlaceholder(), id + " placeholder", 160), field.isRequired());
        }).toList());
        return copy;
    }

    public static String toJson(ProjectKit kit) {
        return Holder.JSONB.toJson(kit);
    }

    static String slug(String id) {
        return id.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9-]", "-");
    }

    private static String text(JsonValue value, String field, int max) {
        if (!(value instanceof JsonString string)) throw new KitException(field + " must be text.");
        return text(string.getString(), field, max);
    }

    private static String text(String value, String field, int max) {
        String cleaned = value == null ? "" : value.strip();
        if (cleaned.isEmpty() || cleaned.length() > max) {
            throw new KitException(field + " must be between 1 and " + max + " characters.");
        }
        return cleaned;
    }
}
