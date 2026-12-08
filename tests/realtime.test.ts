import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bytesToDataUrl, dataUrlToBytes, filesFor, unseenFiles } from "../src/lib/boardFiles";
import { liveElements } from "../src/lib/exports";
import { isPresenceMessage, isPresenceState, memberColors, mustRepickColor, pickColor, pruneSilent } from "../src/lib/presence";
import { LatestThrottle, PatchBatcher } from "../src/lib/sceneSync";

describe("PatchBatcher", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(10_000); });
  afterEach(() => vi.useRealTimers());

  it("sends the first change at once, then at most one patch per interval with the newest copies", () => {
    const sent: Array<Array<{ id: string; v: number }>> = [];
    const batcher = new PatchBatcher<{ id: string; v: number }>(80, (items) => sent.push(items));
    batcher.add([{ id: "a", v: 1 }]);
    vi.advanceTimersByTime(0);
    expect(sent).toEqual([[{ id: "a", v: 1 }]]);
    // A drag: sixty moves in one second.
    for (let v = 2; v <= 61; v++) { batcher.add([{ id: "a", v }]); vi.advanceTimersByTime(16); }
    vi.advanceTimersByTime(200);
    expect(sent.length).toBeLessThanOrEqual(14);
    expect(sent.at(-1)).toEqual([{ id: "a", v: 61 }]);
  });

  it("holds changes while offline and sends them together when resumed", () => {
    let online = false;
    const sent: string[][] = [];
    const batcher = new PatchBatcher<{ id: string }>(80, (items) => sent.push(items.map((item) => item.id)), () => online);
    batcher.add([{ id: "a" }, { id: "b" }]);
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([]);
    online = true;
    batcher.resume();
    vi.advanceTimersByTime(100);
    expect(sent).toEqual([["a", "b"]]);
  });

  it("re-sends recent changes after the server dropped them", () => {
    const sent: string[][] = [];
    const batcher = new PatchBatcher<{ id: string }>(80, (items) => sent.push(items.map((item) => item.id)));
    batcher.add([{ id: "erased-stroke" }]);
    vi.advanceTimersByTime(0);
    batcher.replayRecent();
    vi.advanceTimersByTime(100);
    expect(sent).toEqual([["erased-stroke"], ["erased-stroke"]]);
  });
});

describe("LatestThrottle", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(10_000); });
  afterEach(() => vi.useRealTimers());

  it("always delivers the last position", () => {
    const seen: number[] = [];
    const throttle = new LatestThrottle<number>(66, (value) => seen.push(value));
    for (let x = 0; x < 30; x++) { throttle.push(x); vi.advanceTimersByTime(10); }
    vi.advanceTimersByTime(100);
    expect(seen.at(-1)).toBe(29);
    expect(seen.length).toBeLessThanOrEqual(6);
  });
});

describe("board files", () => {
  it("round-trips image bytes through a data URL", () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 0, 255, 10]);
    const url = bytesToDataUrl(bytes.buffer, "image/png");
    const back = dataUrlToBytes(url);
    expect(back.mimeType).toBe("image/png");
    expect([...back.bytes]).toEqual([...bytes]);
  });

  it("finds files that only this browser has", () => {
    const files = { f1: { id: "f1", mimeType: "image/png", dataURL: "data:image/png;base64,AA==", created: 1 }, f2: { id: "f2", mimeType: "image/png", dataURL: "data:image/png;base64,AA==", created: 1 } };
    expect(unseenFiles(files, new Set(["f1"])).map((file) => file.id)).toEqual(["f2"]);
    expect(unseenFiles(null, new Set())).toEqual([]);
  });

  it("exports only the files the board still draws", () => {
    const files = { keep: { id: "keep", mimeType: "image/png", dataURL: "x", created: 1 }, gone: { id: "gone", mimeType: "image/png", dataURL: "y", created: 1 } };
    expect(Object.keys(filesFor([{ type: "image", fileId: "keep" }, { type: "rectangle" }], files))).toEqual(["keep"]);
  });
});

describe("liveElements", () => {
  it("drops erased drawings, deleted notes and text left behind by them", () => {
    const elements = [
      { id: "doodle", isDeleted: true },
      { id: "note", isDeleted: true },
      { id: "note-text", containerId: "note" },
      { id: "frame", isDeleted: true },
      { id: "in-frame", frameId: "frame" },
      { id: "kept" },
      { id: "kept-text", containerId: "kept" }
    ];
    expect(liveElements(elements).map((element) => element.id)).toEqual(["kept", "kept-text"]);
  });
});

describe("presence", () => {
  it("gives everyone in the room a different colour", () => {
    const taken: string[] = [];
    for (let index = 0; index < memberColors.length; index++) taken.push(pickColor(`client-${index}`, taken));
    expect(new Set(taken).size).toBe(memberColors.length);
  });

  it("lets the later client give way when two pick the same colour", () => {
    const a = { clientId: "a", name: "A", color: "#e5383b", ready: true };
    const b = { clientId: "b", name: "B", color: "#e5383b", ready: true };
    expect(mustRepickColor(b, [a])).toBe(true);
    expect(mustRepickColor(a, [b])).toBe(false);
  });

  it("tells announcements and cursor messages apart", () => {
    expect(isPresenceState({ clientId: "a", name: "A", color: "#fff", ready: true })).toBe(true);
    expect(isPresenceState({ type: "cursor", clientId: "a", x: 1, y: 2, down: false })).toBe(false);
    expect(isPresenceMessage({ type: "cursor", clientId: "a", x: 1, y: 2, down: false })).toBe(true);
    expect(isPresenceMessage({ clientId: "a", name: "A" })).toBe(false);
  });

  it("removes people who stopped answering, but never yourself", () => {
    const people = { me: { clientId: "me" }, here: { clientId: "here" }, gone: { clientId: "gone" } };
    const seen = new Map([["here", 500], ["gone", 100]]);
    expect(Object.keys(pruneSilent(people, seen, 400, "me"))).toEqual(["me", "here"]);
    expect(pruneSilent(people, new Map([["here", 500], ["gone", 500]]), 400, "me")).toBe(people);
  });
});
