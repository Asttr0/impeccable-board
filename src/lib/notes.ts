// Sticky notes are a rectangle `note-<id>` with a bound text label `text-<id>`.
// The fixed id pair lets the structured view and task linking find a note's text.

export const highlighterColors = [
  { id: "yellow", label: "Yellow", fill: "#fff3a3" },
  { id: "pink", label: "Pink", fill: "#ffc8de" },
  { id: "green", label: "Green", fill: "#c8f0d0" },
  { id: "blue", label: "Blue", fill: "#c6e4ff" },
  { id: "purple", label: "Purple", fill: "#ddd2ff" },
  { id: "orange", label: "Orange", fill: "#ffd9b3" }
] as const;

export const inkColor = "#2b2d42";

export interface NoteOptions {
  id: string;
  x: number;
  y: number;
  text: string;
  fill?: string;
  width?: number;
  height?: number;
  fontSize?: number;
}

export function noteSkeleton({ id, x, y, text, fill = highlighterColors[0].fill, width = 200, height = 130, fontSize = 20 }: NoteOptions) {
  return {
    type: "rectangle" as const,
    id: `note-${id}`,
    x,
    y,
    width,
    height,
    backgroundColor: fill,
    strokeColor: "transparent",
    fillStyle: "solid" as const,
    roughness: 0,
    strokeWidth: 1,
    roundness: { type: 3 as const },
    label: { text, fontSize, strokeColor: inkColor, textAlign: "left" as const, verticalAlign: "top" as const }
  };
}

type Element = Record<string, any>;

/**
 * convertToExcalidrawElements gives label text a random id. Rename each note's
 * bound text to `text-<id>` and keep the container and text pointing at each other.
 */
export function pairNoteText<T extends Element>(elements: T[]): T[] {
  const renames = new Map<string, string>();
  for (const element of elements) {
    const id = String(element.id);
    if (element.type !== "rectangle" || !id.startsWith("note-")) continue;
    const bound = (element.boundElements ?? []).find((item: Element) => item.type === "text");
    if (bound) renames.set(String(bound.id), `text-${id.slice(5)}`);
  }
  if (!renames.size) return elements;
  return elements.map((element) => {
    const renamed = renames.get(String(element.id));
    if (renamed) return { ...element, id: renamed };
    if (element.boundElements?.length) {
      return { ...element, boundElements: element.boundElements.map((item: Element) => renames.has(String(item.id)) ? { ...item, id: renames.get(String(item.id)) } : item) };
    }
    return element;
  });
}

/** Readable label for any canvas element, used for tasks and reactions. */
export function elementLabel(element?: Element, elements: readonly Element[] = []): string {
  if (!element) return "Canvas object";
  const id = String(element.id);
  if (element.type === "text") {
    if (element.containerId) {
      const container = elements.find((candidate) => candidate.id === element.containerId);
      if (container) return elementLabel(container, elements);
    }
    return element.text?.trim().slice(0, 60) || "Text";
  }
  const boundText = (element.boundElements ?? []).find((item: Element) => item.type === "text");
  const text = elements.find((candidate) => candidate.id === (boundText?.id ?? (id.startsWith("note-") ? `text-${id.slice(5)}` : "")));
  if (text?.text?.trim()) return text.text.trim().replace(/\s+/g, " ").slice(0, 60);
  if (element.type === "frame") return element.name?.slice(0, 60) || "Section";
  if (id.startsWith("note-")) return "Sticky note";
  return `${element.type?.[0]?.toUpperCase() ?? ""}${element.type?.slice(1) ?? "Canvas object"}`;
}
