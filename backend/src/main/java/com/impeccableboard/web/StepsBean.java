package com.impeccableboard.web;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

import java.util.List;

/** The phases of each mode, for the landing page's "how it works" section (the notebook has none). */
@Named("steps")
@ApplicationScoped
public class StepsBean {
    public record Step(int number, String title, String copy) {
    }

    private static final List<Step> STEPS = List.of(
            new Step(1, "Brainstorming", "The theme drops. Everyone sketches ideas on a private board."),
            new Step(2, "Discussion", "Each board takes the stage in turn. React, don't edit."),
            new Step(3, "Voting", "Vote on the ideas, or agree on a new one together."),
            new Step(4, "Developing", "The winning idea's board becomes everyone's board."),
            new Step(5, "Wrap up", "Export the result, or go back and keep building."));

    /** The class presentation, as the canvas runs it (src/lib/presentation.ts). */
    private static final List<Step> PRESENTATION = List.of(
            new Step(1, "Brief", "Set the topic, the talk length and the deadline."),
            new Step(2, "Research", "Everyone gathers points and examples on a private board."),
            new Step(3, "Outline", "Shape one storyline and claim the part you'll present."),
            new Step(4, "Build", "Each presenter makes their slides as frames."),
            new Step(5, "Wrap up", "The parts come together into one deck."));

    public List<Step> getAll() {
        return STEPS;
    }

    public List<Step> getPresentation() {
        return PRESENTATION;
    }
}
