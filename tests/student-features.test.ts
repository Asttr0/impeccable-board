import { describe, expect, it } from "vitest";
import { projectCalendar } from "../src/lib/calendar";
import { decisionMarkdown } from "../src/lib/exports";
import { elementLabel, noteSkeleton, pairNoteText } from "../src/lib/notes";
import { applyReaction, hottest, isReactionMessage, reactionCounts } from "../src/lib/reactions";
import { readFileSync } from "node:fs";
import type { DecisionRecipe } from "../shared/protocol";
import { createSession, daysUntil, nextPhase, normalizeSession } from "../src/lib/session";
import { loadSparks, nextSpark, type Spark } from "../src/lib/sparks";
import { instantiateTemplate } from "../src/lib/templates";

describe("brainstorm flow", () => {
  it("runs solo → share → group → plan → closed with no voting step", () => {
    const order: string[] = [];
    let phase = nextPhase("lobby");
    while (phase) { order.push(phase); phase = nextPhase(phase); }
    expect(order).toEqual(["private-input", "reveal", "cluster", "commit", "closed"]);
    expect(createSession("Topic?")).not.toHaveProperty("submittedVotes");
  });

  it("moves rooms stuck in the old vote phase to grouping", () => {
    const legacy = { ...createSession("Old room"), phase: "vote" as any };
    expect(normalizeSession(legacy).phase).toBe("cluster");
  });

  it("counts days until the deadline", () => {
    expect(daysUntil("2026-12-10", new Date(2026, 11, 7))).toBe(3);
    expect(daysUntil("2026-12-01", new Date(2026, 11, 7))).toBe(-6);
    expect(daysUntil("", new Date())).toBeNull();
  });
});

describe("reactions", () => {
  it("keeps one stamp per person per note and ranks the hottest notes", () => {
    let state = applyReaction({}, { type: "reaction", clientId: "a", elementId: "n1", kind: "fire" });
    state = applyReaction(state, { type: "reaction", clientId: "a", elementId: "n1", kind: "idea" });
    state = applyReaction(state, { type: "reaction", clientId: "b", elementId: "n1", kind: "idea" });
    state = applyReaction(state, { type: "reaction", clientId: "b", elementId: "n2", kind: "hmm" });
    expect(reactionCounts(state, "n1")).toEqual({ idea: 2 });
    expect(hottest(state)[0]).toEqual({ elementId: "n1", total: 2 });
    state = applyReaction(state, { type: "reaction", clientId: "b", elementId: "n2", kind: null });
    expect(state.n2).toBeUndefined();
  });

  it("rejects malformed reaction messages", () => {
    expect(isReactionMessage({ type: "reaction", clientId: "a", elementId: "n", kind: "fire" })).toBe(true);
    expect(isReactionMessage({ type: "reaction", clientId: "a", elementId: "n", kind: "<script>" })).toBe(false);
  });
});

describe("sticky notes and templates", () => {
  it("renames a note's bound label to the text-<id> pair", () => {
    const paired = pairNoteText([
      { id: "note-1", type: "rectangle", boundElements: [{ id: "random", type: "text" }] },
      { id: "random", type: "text", containerId: "note-1", text: "Pizza app" }
    ]);
    expect(paired[0].boundElements[0].id).toBe("text-1");
    expect(paired[1].id).toBe("text-1");
    expect(elementLabel(paired[0], paired)).toBe("Pizza app");
    expect(elementLabel(paired[1], paired)).toBe("Pizza app");
  });

  it("places a server template: moved, fresh ids, frame children kept, topic filled in", () => {
    const fromServer = [
      { type: "ellipse", id: "center-1", x: 280, y: 230, label: { text: "{{topic}}" } },
      { type: "rectangle", id: "note-t-2", x: 20, y: 24 },
      { type: "frame", id: "frame-3", x: 0, y: 0, children: ["note-t-2"] }
    ];
    const placed = instantiateTemplate(fromServer, 100, 50, "Campus food", "abc");
    expect(placed.map((item) => item.id)).toEqual(["center-1-abc", "note-t-2-abc", "frame-3-abc"]);
    expect(placed[1]).toMatchObject({ x: 120, y: 74 });
    expect(placed[2].children).toEqual(["note-t-2-abc"]);
    expect(placed[0].label.text).toBe("Campus food");
    expect(fromServer[0].label.text).toBe("{{topic}}");
    expect(instantiateTemplate(fromServer, 0, 0, "  ")[0].label.text).toBe("Our topic");
    expect(placed[1].id.startsWith("note-")).toBe(true);
  });

  it("makes sticky notes with the note-<id> naming", () => {
    expect(noteSkeleton({ id: "x", x: 0, y: 0, text: "hi" }).id).toBe("note-x");
  });

  it("never repeats the current spark", () => {
    const sparks: Spark[] = [{ kind: "what-if", text: "A" }, { kind: "flip", text: "B" }, { kind: "mashup", text: "C" }];
    const first = sparks[0];
    for (let i = 0; i < 20; i++) expect(nextSpark(sparks, first, () => i / 20)?.text).not.toBe(first.text);
    expect(nextSpark([first], first)).toBeNull();
  });

  it("reads the spark deck served by the Java server", async () => {
    const fake = (async () => new Response(JSON.stringify({
      kinds: { "what-if": ["What if…", "💭"] },
      sparks: [{ kind: "what-if", text: "No internet?" }, { kind: "unknown", text: "dropped" }]
    }))) as unknown as typeof fetch;
    const deck = await loadSparks(fake);
    expect(deck.kinds["what-if"]).toEqual({ label: "What if…", emoji: "💭" });
    expect(deck.sparks).toEqual([{ kind: "what-if", text: "No internet?" }]);
  });
});

const kits = JSON.parse(readFileSync(new URL("../shared/fixtures/project-kits.json", import.meta.url), "utf8")) as DecisionRecipe[];

describe("project exports", () => {
  const session = {
    ...createSession("What should our group project be about?", kits[0]),
    deadline: "2027-01-15",
    decision: {
      ...createSession("What should our group project be about?").decision,
      decision: "A campus food-waste map",
      actions: [
        { id: "t1", description: "Interview canteen staff, then summarize; quickly", owner: "Noor", dueDate: "2027-01-05", status: "open" as const, sourceElementIds: [] },
        { id: "t2", description: "Done already", owner: "Sam", dueDate: "2027-01-02", status: "done" as const, sourceElementIds: [] }
      ]
    }
  };

  it("writes the brief with the kit's own labels", () => {
    const brief = decisionMarkdown(session, ["Noor", "Sam"]);
    expect(brief).toContain("## What we're building\nA campus food-waste map");
    expect(brief).toContain("**Due:** 2027-01-15");
    expect(brief).toContain("**Team:** Noor, Sam");
  });

  it("exports open tasks and the deadline as all-day calendar events", () => {
    const ics = projectCalendar("room-1", session, new Date("2026-12-07T10:00:00Z"));
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270115");
    expect(ics).toContain("DTEND;VALUE=DATE:20270116");
    expect(ics).toContain("Interview canteen staff\\, then summarize\\; quickly (Noor)");
    expect(ics).not.toContain("Done already");
    expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });

  it("folds long multilingual lines by UTF-8 bytes without splitting emoji", () => {
    const long = { ...session, decision: { ...session.decision, decision: "Карта пищевых отходов 🍎🍌🍇 для кампуса и общежитий 🚲📚 ".repeat(3) } };
    const lines = projectCalendar("room-1", long).split("\r\n");
    expect(lines.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(lines.join("").includes("\uFFFD")).toBe(false);
    const unfolded = projectCalendar("room-1", long).replace(/\r\n /g, "");
    expect(unfolded).toContain("🍎🍌🍇");
  });
});
