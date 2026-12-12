import { describe, expect, it } from "vitest";
import {
  applyVote, boardIdeas, canvasBinding, galleryLayout, leader, memberIdFor, modeForKit, nextNoteSpot, nextSprintPhase, presentableBoards, tally
} from "../src/lib/sprint";

const note = (id: string, x: number, y: number, text: string, extra: Record<string, unknown> = {}) => [
  { id: `note-${id}`, type: "rectangle", x, y, width: 200, height: 130, backgroundColor: "#fff3a3", boundElements: [{ id: `text-${id}`, type: "text" }], ...extra },
  { id: `text-${id}`, type: "text", x: x + 10, y: y + 10, width: 180, height: 30, text, containerId: `note-${id}`, ...extra }
];

describe("hackathon sprint", () => {
  it("picks the mode from the kit and walks the phases in order", () => {
    expect(modeForKit({ id: "hackathon-sprint" } as any)).toBe("hackathon");
    expect(modeForKit({ id: "notebook" } as any)).toBe("notebook");
    expect(modeForKit(undefined)).toBe("presentation");
    const seen = [];
    for (let phase: any = "lobby"; phase; phase = nextSprintPhase(phase)) seen.push(phase);
    expect(seen).toEqual(["lobby", "brainstorm", "discuss", "vote", "develop", "prototype", "closed"]);
  });

  it("shows your own board, then everyone's, then the shared one", () => {
    expect(canvasBinding("hackathon", "brainstorm")).toBe("own");
    expect(canvasBinding("hackathon", "discuss")).toBe("gallery");
    expect(canvasBinding("hackathon", "vote")).toBe("gallery");
    expect(canvasBinding("hackathon", "develop")).toBe("main");
    expect(canvasBinding("presentation", "private-input")).toBe("main");
  });

  it("lists the sticky notes on a board as ideas, in reading order, skipping deleted ones", () => {
    const board = [...note("b", 300, 0, "Second"), ...note("a", 0, 0, "First"), ...note("c", 0, 200, "Gone", { isDeleted: true })];
    expect(boardIdeas(board).map((idea) => idea.text)).toEqual(["First", "Second"]);
    expect(nextNoteSpot(board)).toEqual({ x: 460, y: 0 });
  });

  it("lays boards side by side without overlapping and fades all but the spotlight", () => {
    const boards = { ann: note("a", 500, 500, "A"), bob: note("b", -40, 900, "B"), empty: [] };
    const owners = { ann: { name: "Ann", color: "" }, bob: { name: "Bob", color: "" } };
    const order = presentableBoards(boards, owners);
    expect(order).toEqual(["ann", "bob"]);
    const { sections, elements } = galleryLayout(boards, order, "bob");
    expect(sections[1].x).toBeGreaterThanOrEqual(sections[0].x + sections[0].width);
    const annNote = elements.find((element) => element.id === "note-a")!;
    expect(annNote.x).toBeGreaterThanOrEqual(sections[0].x);
    expect(annNote.x + annNote.width).toBeLessThanOrEqual(sections[0].x + sections[0].width);
    expect(annNote.opacity).toBeLessThan(100);
    expect(elements.find((element) => element.id === "note-b")!.opacity).toBe(100);
    // The text keeps its place inside its note.
    const annText = elements.find((element) => element.id === "text-a")!;
    expect(annText.x - annNote.x).toBe(10);
  });

  it("counts one vote per person and only names a clear leader", () => {
    let votes = applyVote({}, { type: "vote", voter: "ann", choice: "bob" });
    votes = applyVote(votes, { type: "vote", voter: "bob", choice: "ann" });
    expect(leader(votes)).toBeNull();
    votes = applyVote(votes, { type: "vote", voter: "cat", choice: "bob" });
    votes = applyVote(votes, { type: "vote", voter: "ann", choice: "bob" });
    expect(tally(votes)).toEqual({ bob: 2, ann: 1 });
    expect(leader(votes)).toBe("bob");
    expect(leader(applyVote(votes, { type: "vote", voter: "cat", choice: null }))).toBeNull();
  });

  it("keeps the same member id across reloads", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    expect(memberIdFor("room", storage)).toBe(memberIdFor("room", storage));
    expect(memberIdFor("other", storage)).not.toBe(memberIdFor("room", storage));
  });
});

import { normalizeSession } from "../src/lib/session";
describe("old notebooks", () => {
  it("maps a legacy vote step to grouping, but keeps the sprint's voting phase", () => {
    const base = { schemaVersion: 1, phaseStartedAt: 0, decision: {} } as any;
    expect(normalizeSession({ ...base, phase: "vote" }).phase).toBe("cluster");
    expect(normalizeSession({ ...base, phase: "vote", mode: "hackathon" }).phase).toBe("vote");
  });
});

import { sessionMode } from "../src/lib/sprint";
describe("sessions saved without a mode", () => {
  it("take the mode from the kit they started with", () => {
    expect(sessionMode({ recipe: { id: "hackathon-sprint" } } as any)).toBe("hackathon");
    expect(sessionMode({ recipe: { id: "notebook" } } as any)).toBe("notebook");
    expect(sessionMode({ recipe: { id: "class-presentation" } } as any)).toBe("presentation");
    expect(sessionMode({ mode: "notebook", recipe: { id: "hackathon-sprint" } } as any)).toBe("notebook");
  });
});
