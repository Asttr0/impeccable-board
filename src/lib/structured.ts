export type BoardItemKind = "note" | "text" | "cluster" | "connector" | "shape";

export interface StructuredBoardItem {
  id: string;
  elementIds: string[];
  textElementId?: string;
  kind: BoardItemKind;
  name: string;
  frameId: string | null;
}

type CanvasElement = Record<string, any>;

function visible(element: CanvasElement): boolean {
  return Boolean(element?.id) && !element.isDeleted;
}

function shortText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 120) : "";
}

export function structuredBoardItems(elements: readonly CanvasElement[]): StructuredBoardItem[] {
  const active = elements.filter(visible);
  const byId = new Map(active.map((element) => [String(element.id), element]));
  const pairedText = new Set<string>();
  const items: StructuredBoardItem[] = [];

  for (const element of active) {
    const id = String(element.id);
    if (id.startsWith("note-") && element.type === "rectangle") {
      const textId = `text-${id.slice(5)}`;
      const textElement = byId.get(textId);
      if (textElement?.type === "text") pairedText.add(textId);
      items.push({
        id,
        elementIds: textElement ? [id, textId] : [id],
        textElementId: textElement ? textId : undefined,
        kind: "note",
        name: shortText(textElement?.text) || "Untitled note",
        frameId: String(element.frameId ?? textElement?.frameId ?? "") || null
      });
    }
  }

  for (const element of active) {
    const id = String(element.id);
    if (pairedText.has(id) || (id.startsWith("note-") && element.type === "rectangle")) continue;
    if (element.type === "text") {
      items.push({ id, elementIds: [id], textElementId: id, kind: "text", name: shortText(element.text) || "Untitled text", frameId: String(element.frameId ?? "") || null });
      continue;
    }
    if (element.type === "frame") {
      items.push({ id, elementIds: [id], kind: "cluster", name: shortText(element.name) || "Untitled cluster", frameId: null });
      continue;
    }
    if (element.type === "arrow" || element.type === "line") {
      const start = element.startBinding?.elementId ? labelForElement(byId.get(String(element.startBinding.elementId)), byId) : "unbound start";
      const end = element.endBinding?.elementId ? labelForElement(byId.get(String(element.endBinding.elementId)), byId) : "unbound end";
      const kind = element.type === "arrow" ? "Arrow" : "Connector";
      items.push({ id, elementIds: [id], kind: "connector", name: `${kind} from ${start} to ${end}`, frameId: String(element.frameId ?? "") || null });
      continue;
    }
    items.push({ id, elementIds: [id], kind: "shape", name: `${titleCase(String(element.type ?? "shape"))} ${shortText(element.name) || id.slice(0, 8)}`, frameId: String(element.frameId ?? "") || null });
  }
  return items;
}

function labelForElement(element: CanvasElement | undefined, byId: Map<string, CanvasElement>): string {
  if (!element) return "missing object";
  if (element.type === "text") return shortText(element.text) || "untitled text";
  const id = String(element.id);
  if (id.startsWith("note-")) return shortText(byId.get(`text-${id.slice(5)}`)?.text) || "untitled note";
  if (element.type === "frame") return shortText(element.name) || "untitled cluster";
  return `${String(element.type ?? "object")} ${id.slice(0, 8)}`;
}

function titleCase(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : "Shape";
}

export function updateElementText(elements: readonly CanvasElement[], elementId: string, text: string): CanvasElement[] {
  return elements.map((element) => element.id === elementId ? revised(element, { text, originalText: text }) : element);
}

export function moveElementsToFrame(elements: readonly CanvasElement[], elementIds: string[], frameId: string | null): CanvasElement[] {
  const targets = new Set(elementIds);
  return elements.map((element) => targets.has(String(element.id)) ? revised(element, { frameId }) : element);
}

function revised(element: CanvasElement, changes: CanvasElement): CanvasElement {
  return {
    ...element,
    ...changes,
    version: Number(element.version ?? 0) + 1,
    versionNonce: crypto.getRandomValues(new Uint32Array(1))[0],
    updated: Date.now()
  };
}
