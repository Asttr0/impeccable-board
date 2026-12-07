package com.impeccableboard.template;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonObject;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Canvas templates as Excalidraw element skeletons, laid out from (0, 0).
 * They are public layouts, so the server builds them. The browser moves them to where
 * they are dropped, gives every id a fresh suffix, and swaps {@link #TOPIC} for the
 * notebook's topic, which the server never sees.
 */
@ApplicationScoped
public class TemplateCatalog {
    /** Placeholder for the (encrypted) notebook topic, filled in by the browser. */
    public static final String TOPIC = "{{topic}}";
    static final String INK = "#2b2d42";
    static final List<String> HIGHLIGHTERS = List.of("#fff3a3", "#ffc8de", "#c8f0d0", "#c6e4ff", "#ddd2ff", "#ffd9b3");

    private static final List<CanvasTemplate> TEMPLATES = List.of(
            new CanvasTemplate("mind-map", "Mind map", "One topic in the middle, ideas branching out.", "🕸️"),
            new CanvasTemplate("kickoff", "Project kickoff", "Goal, scope, roles and milestones.", "🚀"),
            new CanvasTemplate("swot", "SWOT", "Strengths, weaknesses, opportunities, threats.", "🧭"),
            new CanvasTemplate("persona", "User persona", "Who you're building for and what they need.", "🙋"),
            new CanvasTemplate("research", "Research plan", "Question, sources, method and timeline.", "🔎"),
            new CanvasTemplate("week", "Week planner", "Five days, one column each.", "🗓️"));

    public List<CanvasTemplate> all() {
        return TEMPLATES;
    }

    public Optional<JsonArray> skeletons(String id) {
        Builder b = new Builder();
        return Optional.ofNullable(switch (id) {
            case "mind-map" -> b.mindMap();
            case "kickoff" -> b.columns(List.of(
                    col("🎯 Goal", "What are we making?", "How will we know it's good?"),
                    col("📦 Scope", "Must have", "Nice to have", "Not doing"),
                    col("🧑‍🤝‍🧑 Roles", "Who leads?", "Who designs / writes / builds?"),
                    col("🏁 Milestones", "Draft due", "Final due")), 260, 40);
            case "swot" -> {
                b.section(0, 0, 340, "💪 Strengths", List.of("What are we good at?"), HIGHLIGHTERS.get(2));
                b.section(380, 0, 340, "🩹 Weaknesses", List.of("Where could we struggle?"), HIGHLIGHTERS.get(1));
                b.section(0, 260, 340, "🌱 Opportunities", List.of("What could help us?"), HIGHLIGHTERS.get(3));
                b.section(380, 260, 340, "⚡ Threats", List.of("What could get in the way?"), HIGHLIGHTERS.get(5));
                yield b.build();
            }
            case "persona" -> b.columns(List.of(
                    col("🙋 Who", "Name, age, what they study"),
                    col("🎯 Goals", "What do they want to get done?"),
                    col("😤 Frustrations", "What annoys them today?"),
                    col("📅 A day in their life", "Morning", "Evening")), 260, 40);
            case "research" -> b.columns(List.of(
                    col("❓ Question", "What exactly are we asking?"),
                    col("📚 Sources", "Paper / book / dataset", "Who reads it?"),
                    col("🧪 Method", "How will we answer it?"),
                    col("⏳ Timeline", "Week 1", "Week 2", "Week 3")), 260, 40);
            case "week" -> b.columns(List.of("Mon", "Tue", "Wed", "Thu", "Fri").stream().map(day -> col(day, "To do")).toList(), 220, 24);
            default -> null;
        });
    }

    private record Column(String name, List<String> prompts) {
    }

    private static Column col(String name, String... prompts) {
        return new Column(name, List.of(prompts));
    }

    /** Builds one template; ids are only unique within it. */
    private static final class Builder {
        private final JsonArrayBuilder out = Json.createArrayBuilder();
        private final AtomicInteger counter = new AtomicInteger();

        private String id(String prefix) {
            return prefix + "-" + counter.incrementAndGet();
        }

        JsonArray build() {
            return out.build();
        }

        /** A sticky note: same shape as noteSkeleton in src/lib/notes.ts. */
        JsonObject note(double x, double y, double width, double height, int fontSize, String text, String fill) {
            return Json.createObjectBuilder()
                    .add("type", "rectangle").add("id", "note-" + id("t"))
                    .add("x", x).add("y", y).add("width", width).add("height", height)
                    .add("backgroundColor", fill).add("strokeColor", "transparent").add("fillStyle", "solid")
                    .add("roughness", 0).add("strokeWidth", 1)
                    .add("roundness", Json.createObjectBuilder().add("type", 3))
                    .add("label", Json.createObjectBuilder().add("text", text).add("fontSize", fontSize)
                            .add("strokeColor", INK).add("textAlign", "left").add("verticalAlign", "top"))
                    .build();
        }

        /** A labelled section (Excalidraw frame) holding starter notes. */
        void section(double x, double y, double width, String name, List<String> prompts, String fill) {
            JsonArrayBuilder children = Json.createArrayBuilder();
            for (int i = 0; i < prompts.size(); i++) {
                JsonObject note = note(x + 20, y + 24 + i * 150, width - 40, 130, 18, prompts.get(i), fill);
                out.add(note);
                children.add(note.getString("id"));
            }
            out.add(Json.createObjectBuilder().add("type", "frame").add("id", id("frame"))
                    .add("x", x).add("y", y).add("width", width).add("height", Math.max(200, 48 + prompts.size() * 150))
                    .add("name", name).add("children", children));
        }

        JsonArray columns(List<Column> columns, double width, double gap) {
            for (int i = 0; i < columns.size(); i++) {
                section(i * (width + gap), 0, width, columns.get(i).name(), columns.get(i).prompts(), HIGHLIGHTERS.get(i % HIGHLIGHTERS.size()));
            }
            return build();
        }

        JsonArray mindMap() {
            double cx = 420, cy = 300;
            out.add(Json.createObjectBuilder().add("type", "ellipse").add("id", id("center"))
                    .add("x", cx - 140).add("y", cy - 70).add("width", 280).add("height", 140)
                    .add("backgroundColor", "#ffffff").add("strokeColor", INK).add("strokeWidth", 2)
                    .add("fillStyle", "solid").add("roughness", 0)
                    .add("label", Json.createObjectBuilder().add("text", TOPIC).add("fontSize", 22).add("strokeColor", INK)));
            JsonArrayBuilder arrows = Json.createArrayBuilder();
            for (int i = 0; i < 6; i++) {
                double angle = Math.PI * 2 * i / 6 - Math.PI / 2;
                double nx = round(cx + Math.cos(angle) * 360 - 90);
                double ny = round(cy + Math.sin(angle) * 250 - 55);
                out.add(note(nx, ny, 180, 110, 18, "Branch idea", HIGHLIGHTERS.get(i % HIGHLIGHTERS.size())));
                // Plain arrows from the edge of the topic bubble towards each note (no binding, so they never cross the label).
                double bx = nx + 90, by = ny + 55;
                double a = Math.atan2(by - cy, bx - cx);
                double sx = round(cx + Math.cos(a) * 150), sy = round(cy + Math.sin(a) * 78);
                double ex = round(bx - Math.cos(a) * 105), ey = round(by - Math.sin(a) * 70);
                arrows.add(Json.createObjectBuilder().add("type", "arrow").add("id", id("arrow"))
                        .add("x", sx).add("y", sy).add("width", Math.abs(ex - sx)).add("height", Math.abs(ey - sy))
                        .add("points", Json.createArrayBuilder().add(Json.createArrayBuilder().add(0).add(0))
                                .add(Json.createArrayBuilder().add(ex - sx).add(ey - sy)))
                        .add("strokeColor", INK).add("strokeWidth", 2).add("roughness", 0).add("endArrowhead", jakarta.json.JsonValue.NULL));
            }
            arrows.build().forEach(out::add);
            return build();
        }

        private static double round(double value) {
            return Math.round(value * 100) / 100.0;
        }
    }

}
