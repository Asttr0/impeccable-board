package com.impeccableboard.web;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

import java.util.List;

/** The four steps of a notebook, for the "how it works" sections. */
@Named("steps")
@ApplicationScoped
public class StepsBean {
    public record Step(int number, String title, String copy) {
    }

    private static final List<Step> STEPS = List.of(
            new Step(1, "Solo", "Jot ideas privately. Stuck? Shake for an idea spark."),
            new Step(2, "Share", "Everyone's notes land on the board at once."),
            new Step(3, "Group", "Sort them into sections and stamp favourites 🔥💡❤️🤔."),
            new Step(4, "Plan", "Pick the idea, split the tasks, set the deadline."));

    public List<Step> getAll() {
        return STEPS;
    }
}
