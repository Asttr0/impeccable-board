package com.impeccableboard.spark;

import jakarta.enterprise.context.ApplicationScoped;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Idea sparks. They are public prompts, so the server serves them; the notebook fetches the list once and shuffles it locally. */
@ApplicationScoped
public class SparkCatalog {
    /** Label and emoji for each kind, in display order. */
    public static final Map<String, List<String>> KINDS = kinds();

    static final List<Spark> SPARKS = List.of(
            new Spark("what-if", "What if it had to work with no internet at all?"),
            new Spark("what-if", "What if you only had $20 and one weekend?"),
            new Spark("what-if", "What if it was a game instead of a tool?"),
            new Spark("what-if", "What if your professor had to use it every day?"),
            new Spark("what-if", "What if it lived inside a group chat?"),
            new Spark("what-if", "What if it had to be explained in one emoji?"),
            new Spark("what-if", "What if it was 10 times bigger? Or 10 times smaller?"),
            new Spark("what-if", "What if it had to run on a campus noticeboard?"),
            new Spark("constraint", "It must take less than 30 seconds to use."),
            new Spark("constraint", "No screens allowed: paper, sound or objects only."),
            new Spark("constraint", "It has to work for someone who doesn't speak your language."),
            new Spark("constraint", "Make it work with one hand, on a crowded bus."),
            new Spark("constraint", "It must be finished in 3 weeks by 3 people."),
            new Spark("constraint", "It can't collect any personal data."),
            new Spark("constraint", "Use something that already exists on campus."),
            new Spark("flip", "Write the worst possible idea. Now flip each part of it."),
            new Spark("flip", "What would make this problem much worse? Do the opposite."),
            new Spark("flip", "Who loses if this works? Could you help them too?"),
            new Spark("flip", "Start from the ending: what does success look like in a year?"),
            new Spark("flip", "Remove the most obvious feature. What's left?"),
            new Spark("mashup", "Combine your idea with a dating app. What survives?"),
            new Spark("mashup", "Cross it with a cooking show."),
            new Spark("mashup", "Mix it with the library. Or the gym."),
            new Spark("mashup", "Borrow one trick from your favourite video game."),
            new Spark("mashup", "Pair two sticky notes on the board at random. Make them one idea."),
            new Spark("audience", "Design it for first-year students in their first week."),
            new Spark("audience", "Design it for your grandparents."),
            new Spark("audience", "Design it for international students."),
            new Spark("audience", "Design it for the night-shift campus staff."),
            new Spark("audience", "Design it for someone who hates technology."),
            new Spark("audience", "Design it for a 10-year-old visiting campus."));

    private static Map<String, List<String>> kinds() {
        Map<String, List<String>> kinds = new LinkedHashMap<>();
        kinds.put("what-if", List.of("What if…", "💭"));
        kinds.put("constraint", List.of("Constraint", "🧩"));
        kinds.put("flip", List.of("Flip it", "🔄"));
        kinds.put("mashup", List.of("Mash-up", "🧪"));
        kinds.put("audience", List.of("New audience", "👀"));
        return kinds;
    }

    public List<Spark> all() {
        return SPARKS;
    }
}
