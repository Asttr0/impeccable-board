package com.impeccableboard.kit;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** The built-in project kits. Kits are public templates, so they live on the server; notebooks stay encrypted. */
@Named("kits")
@ApplicationScoped
public class KitCatalog {
    private static final List<OutcomeField> DEFAULT_FIELDS = List.of(
            new OutcomeField("decision", "Our big idea", "We're going to build / write / make…", true),
            new OutcomeField("rationale", "Why it's worth doing", "Because…", false),
            new OutcomeField("dissent", "Open questions", "We still need to figure out…", false),
            new OutcomeField("actions", "Tasks", "Next step", false));

    /**
     * The three modes a session can start in. The canvas reads the kit id to pick the flow:
     * the hackathon sprint has its own phases, a presentation uses the four steps, and a
     * notebook is a plain shared board.
     */
    private static final List<ProjectKit> BUILT_IN = List.of(
            kit("hackathon-sprint", "Hackathon idea sprint",
                    "Brainstorm alone, discuss every board, vote, then build the winner together.",
                    "What could we build this weekend?",
                    List.of("Sketch every idea on your own board. One sticky per idea.",
                            "Walk through each board together. React, don't edit.",
                            "Vote for the idea to build, or agree on a new one.",
                            "Build the winner together on one shared board."),
                    Map.of("decision", "What we're building", "rationale", "Who it helps", "dissent", "Risky bits")),
            kit("class-presentation", "Presentation",
                    "Plan the story, the slides, and who presents each part.",
                    "What story should our presentation tell?",
                    List.of("Write points, examples, and visuals that could go in the talk.",
                            "Share the points the audience must remember.",
                            "Group points into sections and order them into a story.",
                            "Lock the outline and assign each section to a presenter."),
                    Map.of("decision", "Main message", "rationale", "Outline", "dissent", "Things to rehearse")),
            kit("notebook", "Notebook",
                    "A plain shared page. No steps, no timer: just write and draw together.",
                    "What's this notebook for?",
                    List.of("Write anything.", "Share anything.", "Arrange anything.", "Plan anything."),
                    Map.of()));

    private static ProjectKit kit(String id, String name, String description, String prompt,
                                  List<String> tips, Map<String, String> labels) {
        ProjectKit kit = new ProjectKit();
        kit.setId(id);
        kit.setName(name);
        kit.setDescription(description);
        kit.setQuestionPrompt(prompt);
        Map<String, String> guidance = new LinkedHashMap<>();
        for (int i = 0; i < KitRules.PHASES.size(); i++) guidance.put(KitRules.PHASES.get(i), tips.get(i));
        kit.setPhaseGuidance(guidance);
        kit.setOutcomeFields(DEFAULT_FIELDS.stream().map(field -> {
            OutcomeField copy = field.copy();
            if (labels.containsKey(field.getId())) copy.setLabel(labels.get(field.getId()));
            return copy;
        }).toList());
        return kit;
    }

    /** Fresh copies, so callers can edit them. */
    public List<ProjectKit> getAll() {
        return BUILT_IN.stream().map(ProjectKit::copy).toList();
    }

    public Optional<ProjectKit> find(String id) {
        return BUILT_IN.stream().filter(kit -> kit.getId().equals(id)).findFirst().map(ProjectKit::copy);
    }

    public boolean isBuiltIn(String id) {
        return BUILT_IN.stream().anyMatch(kit -> kit.getId().equals(id));
    }
}
