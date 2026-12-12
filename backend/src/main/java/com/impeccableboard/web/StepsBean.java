package com.impeccableboard.web;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

import java.util.List;

/** The phases of a hackathon idea sprint, for the "how it works" section. */
@Named("steps")
@ApplicationScoped
public class StepsBean {
    public record Step(int number, String title, String copy) {
    }

    private static final List<Step> STEPS = List.of(
            new Step(1, "Brainstorming", "The theme drops. Everyone sketches ideas on a private board."),
            new Step(2, "Discussion", "Each board takes the stage in turn. React, don't edit."),
            new Step(3, "Voting", "Pick one, or agree on a new idea together."),
            new Step(4, "Developing", "The winning board becomes everyone's board."),
            new Step(5, "Prototype", "Finish it and ship the demo."));

    public List<Step> getAll() {
        return STEPS;
    }
}
