import { describe, expect, it } from "vitest";
import {
  applyClaim, deckLayout, formatMinutes, minutesPerSection, nextPresentationPhase, nextSlideSpot, runningOrder, SLIDE
} from "../src/lib/presentation";
import { canvasBinding } from "../src/lib/sprint";

const sections = [{ id: "a", title: "Intro" }, { id: "b", title: "Middle" }, { id: "c", title: "End" }];
const slide = (id: string, section: string, x: number, y: number) => ({ id, type: "frame", x, y, width: SLIDE.width, height: SLIDE.height, customData: { slide: { section } } });

describe("class presentation", () => {
  it("walks brief, research, outline, build, wrap-up", () => {
    expect(nextPresentationPhase("lobby")).toBe("research");
    expect(nextPresentationPhase("research")).toBe("outline");
    expect(nextPresentationPhase("outline")).toBe("build");
    expect(nextPresentationPhase("build")).toBe("closed");
    expect(nextPresentationPhase("closed")).toBeNull();
    expect(canvasBinding("presentation", "research")).toBe("own");
    expect(canvasBinding("presentation", "outline")).toBe("main");
    expect(canvasBinding("presentation", "build")).toBe("own");
    expect(canvasBinding("presentation", "closed")).toBe("deck");
  });

  it("lets the latest claim win and only the holder give a part back", () => {
    let state = applyClaim({}, { type: "claim", section: "a", member: "noor", claim: true });
    state = applyClaim(state, { type: "claim", section: "a", member: "sam", claim: true });
    expect(state.a).toBe("sam");
    state = applyClaim(state, { type: "claim", section: "a", member: "noor", claim: false });
    expect(state.a).toBe("sam");
    state = applyClaim(state, { type: "claim", section: "a", member: "sam", claim: false });
    expect(state.a).toBeUndefined();
  });

  it("splits the talk evenly to the half minute", () => {
    expect(minutesPerSection(15, 6)).toBe(2.5);
    expect(minutesPerSection(10, 3)).toBe(3.5);
    expect(minutesPerSection(undefined, 3)).toBe(0);
    expect(formatMinutes(2.5)).toBe("2½ min");
    expect(formatMinutes(3)).toBe("3 min");
  });

  it("puts new slides to the right of your notes, one row per part", () => {
    const notes = [{ id: "n", type: "rectangle", x: 0, y: 0, width: 200, height: 130 }];
    const first = nextSlideSpot(notes, sections, "b");
    expect(first.x).toBeGreaterThanOrEqual(900);
    expect(first.y).toBe(SLIDE.height + SLIDE.gapY);
    const second = nextSlideSpot([...notes, slide("s1", "b", first.x, first.y)], sections, "b");
    expect(second.x).toBe(first.x + SLIDE.width + SLIDE.gapX);
    expect(second.index).toBe(2);
  });

  it("stitches everyone's slides into one deck in storyline order", () => {
    const boards = {
      noor: [slide("n1", "a", 900, 0), { id: "t", type: "text", frameId: "n1", x: 920, y: 20, width: 100, height: 20 }],
      sam: [slide("s1", "c", 900, 1000), slide("s2", "b", 900, 500)]
    };
    const { elements, rows } = deckLayout(boards, sections, { a: "noor", b: "sam", c: "sam" });
    expect(rows.map((row) => row.slides)).toEqual([1, 1, 1]);
    const frames = elements.filter((element) => element.type === "frame").sort((a, b) => a.y - b.y);
    expect(frames.map((frame) => frame.id)).toEqual(["n1", "s2", "s1"]);
    const text = elements.find((element) => element.id === "t")!;
    expect(text.x - frames[0].x).toBe(20);
    expect(elements.every((element) => element.locked)).toBe(true);
    const order = runningOrder({ sections, talkMinutes: 9 }, { a: "noor" }, { noor: { name: "Noor", color: "" } }, boards);
    expect(order[0]).toMatchObject({ presenter: "Noor", minutes: 3, slides: 1 });
    expect(order[1].presenter).toBe("");
  });
});
