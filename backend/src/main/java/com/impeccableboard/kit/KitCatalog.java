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

    private static final List<ProjectKit> BUILT_IN = List.of(
            kit("group-project-kickoff", "Group project kickoff",
                    "Pick a topic everyone is excited about and split the work fairly.",
                    "What should our group project be about?",
                    List.of("Write every topic you'd enjoy, one per note. Weird ideas welcome.",
                            "Share the ideas you'd actually want to spend a month on.",
                            "Group similar topics, then stamp the ones that excite you.",
                            "Write down the topic, who does what, and when it's due."),
                    Map.of("decision", "Our topic")),
            kit("hackathon-sprint", "Hackathon idea sprint",
                    "Go from a blank page to a buildable idea in under an hour.",
                    "What could we build this weekend?",
                    List.of("Think of problems you or your friends have. One per note, fast.",
                            "Share the problems worth solving, plus any wild solutions.",
                            "Group by problem and stamp the ideas you could demo by Sunday.",
                            "Name the idea, the smallest demo, and who builds which part."),
                    Map.of("decision", "What we're building", "rationale", "Who it helps", "dissent", "Risky bits")),
            kit("research-paper", "Research paper plan",
                    "Narrow a broad subject into one question you can answer.",
                    "What question will our paper answer?",
                    List.of("Note questions, sources you know, and angles that interest you.",
                            "Share questions you could find real sources for.",
                            "Group by theme and spot the question with the best evidence.",
                            "Write the research question, the thesis, and who reads what."),
                    Map.of("decision", "Research question", "rationale", "Working thesis", "dissent", "Sources to find")),
            kit("class-presentation", "Class presentation",
                    "Plan the story, the slides, and who presents each part.",
                    "What story should our presentation tell?",
                    List.of("Write points, examples, and visuals that could go in the talk.",
                            "Share the points the audience must remember.",
                            "Group points into sections and order them into a story.",
                            "Lock the outline and assign each section to a presenter."),
                    Map.of("decision", "Main message", "rationale", "Outline", "dissent", "Things to rehearse")));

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
