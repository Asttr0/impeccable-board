package com.impeccableboard.kit;

import jakarta.json.bind.annotation.JsonbPropertyOrder;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A project kit: a tip for each of the four steps plus the labels of the plan fields.
 * The JSON shape is the one the browser stores inside the encrypted notebook
 * (DecisionRecipe in shared/protocol.ts), so a kit exported here imports there and back.
 */
@JsonbPropertyOrder({"schemaVersion", "id", "name", "description", "questionPrompt", "phaseGuidance", "outcomeFields"})
public class ProjectKit implements Serializable {
    private int schemaVersion = 1;
    private String id;
    private String name;
    private String description;
    private String questionPrompt;
    private Map<String, String> phaseGuidance = new LinkedHashMap<>();
    private List<OutcomeField> outcomeFields = new ArrayList<>();

    public ProjectKit copy() {
        ProjectKit copy = new ProjectKit();
        copy.schemaVersion = schemaVersion;
        copy.id = id;
        copy.name = name;
        copy.description = description;
        copy.questionPrompt = questionPrompt;
        copy.phaseGuidance = new LinkedHashMap<>(phaseGuidance);
        copy.outcomeFields = new ArrayList<>(outcomeFields.stream().map(OutcomeField::copy).toList());
        return copy;
    }

    /** The tip for one step, in step order, for pages that list them. Not part of the JSON. */
    @jakarta.json.bind.annotation.JsonbTransient
    public List<Map.Entry<String, String>> getSteps() {
        return KitRules.PHASES.stream()
                .map(phase -> Map.entry(KitRules.PHASE_LABELS.get(phase), phaseGuidance.getOrDefault(phase, "")))
                .toList();
    }

    public int getSchemaVersion() { return schemaVersion; }
    public void setSchemaVersion(int schemaVersion) { this.schemaVersion = schemaVersion; }
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getQuestionPrompt() { return questionPrompt; }
    public void setQuestionPrompt(String questionPrompt) { this.questionPrompt = questionPrompt; }
    public Map<String, String> getPhaseGuidance() { return phaseGuidance; }
    public void setPhaseGuidance(Map<String, String> phaseGuidance) { this.phaseGuidance = phaseGuidance; }
    public List<OutcomeField> getOutcomeFields() { return outcomeFields; }
    public void setOutcomeFields(List<OutcomeField> outcomeFields) { this.outcomeFields = outcomeFields; }
}
