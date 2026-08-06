import { describe, expect, it } from "vitest";
import { moveElementsToFrame, structuredBoardItems, updateElementText } from "../src/lib/structured";

const elements = [
  { id: "note-a", type: "rectangle", version: 1 },
  { id: "text-a", type: "text", text: "Reduce setup time", version: 1 },
  { id: "frame-one", type: "frame", name: "Onboarding", version: 1 },
  { id: "arrow-one", type: "arrow", startBinding: { elementId: "note-a" }, endBinding: { elementId: "frame-one" }, version: 1 },
  { id: "deleted", type: "text", text: "Gone", isDeleted: true, version: 2 }
];

describe("structured board model", () => {
  it("names notes, clusters, and connector relationships meaningfully", () => {
    const items = structuredBoardItems(elements);
    expect(items.find((item) => item.id === "note-a")).toMatchObject({ kind: "note", name: "Reduce setup time", elementIds: ["note-a", "text-a"] });
    expect(items.find((item) => item.id === "frame-one")).toMatchObject({ kind: "cluster", name: "Onboarding" });
    expect(items.find((item) => item.id === "arrow-one")?.name).toBe("Arrow from Reduce setup time to Onboarding");
    expect(items.some((item) => item.id === "deleted")).toBe(false);
  });

  it("updates text and cluster membership with Excalidraw-compatible versions", () => {
    const edited = updateElementText(elements, "text-a", "One-click setup");
    expect(edited.find((element) => element.id === "text-a")).toMatchObject({ text: "One-click setup", originalText: "One-click setup", version: 2 });
    const moved = moveElementsToFrame(edited, ["note-a", "text-a"], "frame-one");
    expect(moved.filter((element) => ["note-a", "text-a"].includes(element.id)).every((element) => element.frameId === "frame-one")).toBe(true);
  });
});
