import type { BoardPatchMessage, DecisionRecipe, SessionMode, SessionPhase, SessionState, VoteMessage } from "../../shared/protocol";
import { elementLabel } from "./notes";

// The hackathon idea sprint: everyone brainstorms on a private board, the group walks
// through each board, votes, and builds the winner together on one shared board.

export const sprintPhases: Array<{ id: SessionPhase; label: string }> = [
  { id: "brainstorm", label: "Brainstorming" },
  { id: "discuss", label: "Discussion" },
  { id: "vote", label: "Voting" },
  { id: "develop", label: "Developing" }
];

const kitModes: Record<string, SessionMode> = {
  "hackathon-sprint": "hackathon",
  "class-presentation": "presentation",
  notebook: "notebook"
};

/** Which mode a new session gets from the kit chosen on the start page. */
export function modeForKit(recipe?: DecisionRecipe | null): SessionMode {
  return (recipe && kitModes[recipe.id]) || "presentation";
}

/** The session's mode. Sessions saved without one fall back to the kit they were started with. */
export function sessionMode(session: SessionState | null | undefined): SessionMode {
  return session?.mode ?? modeForKit(session?.recipe);
}

/**
 * Modes that use the staged look: animated transition screens, the curtain between phases,
 * the top bar with phases. (The classic four-step notebook is the only one that doesn't.)
 */
export function isStaged(mode: SessionMode | null | undefined): boolean {
  return mode === "hackathon" || mode === "notebook" || mode === "presentation";
}

export function nextSprintPhase(current: SessionPhase): SessionPhase | null {
  if (current === "lobby") return "brainstorm";
  // Sessions saved while the sprint still had a separate prototype step.
  if (current === "prototype") return "closed";
  const index = sprintPhases.findIndex((phase) => phase.id === current);
  if (index < 0) return null;
  return index < sprintPhases.length - 1 ? sprintPhases[index + 1].id : "closed";
}

/** Which board the canvas shows: your own private one, everyone's side by side, or the shared one. */
export type CanvasBinding = "own" | "gallery" | "main" | "archive" | "deck";

export function canvasBinding(mode: SessionMode, phase: SessionPhase): CanvasBinding {
  if (mode === "presentation") {
    // Research and build happen on your own board; the outline is shared; the wrap-up is the deck.
    if (phase === "lobby" || phase === "research" || phase === "build") return "own";
    if (phase === "outline") return "main";
    if (phase === "closed") return "deck";
    return "main";
  }
  if (mode !== "hackathon") return "main";
  if (phase === "lobby" || phase === "brainstorm") return "own";
  if (phase === "discuss" || phase === "vote") return "gallery";
  return "main";
}

type Element = Record<string, any>;

export function live(elements: readonly Element[] = []): Element[] {
  return elements.filter((element) => !element.isDeleted);
}

/** Marks a sticky note as an idea added from the ideas sidebar (stored in Excalidraw's customData). */
export const IDEA_MARK = { sprintIdea: true } as const;

export function isIdea(element: Element): boolean {
  return element.type === "rectangle" && String(element.id).startsWith("note-") && element.customData?.sprintIdea === true;
}

/**
 * The ideas on a board, in reading order, with their text. Only notes added from the ideas
 * sidebar count: any other sticky note on the board is just a note.
 */
export function boardIdeas(elements: readonly Element[] = []): Array<{ id: string; text: string; fill: string }> {
  const all = live(elements);
  return all
    .filter(isIdea)
    .sort((a, b) => (Math.round(a.y / 60) - Math.round(b.y / 60)) || a.x - b.x)
    .map((element) => ({ id: String(element.id), text: elementLabel(element, all), fill: String(element.backgroundColor ?? "") }));
}

/** Where the next idea from the sidebar lands: a tidy grid to the right of what's on the board. */
export function nextNoteSpot(elements: readonly Element[] = []): { x: number; y: number } {
  const notes = boardIdeas(elements).length;
  const column = notes % 3;
  const row = Math.floor(notes / 3);
  return { x: column * 230, y: row * 160 };
}

export interface BoardOwner { name: string; color: string }

export function isBoardPatch(value: unknown): value is BoardPatchMessage {
  const message = value as BoardPatchMessage;
  return Boolean(message) && message.type === "board-patch" && typeof message.owner === "string" && Array.isArray(message.elements);
}

export function isVote(value: unknown): value is VoteMessage {
  const message = value as VoteMessage;
  return Boolean(message) && message.type === "vote" && typeof message.voter === "string" && (message.choice === null || typeof message.choice === "string");
}

export function bounds(elements: readonly Element[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (!elements.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const element of elements) {
    const xs = [element.x, element.x + (element.width ?? 0)];
    const ys = [element.y, element.y + (element.height ?? 0)];
    if (Array.isArray(element.points)) for (const [px, py] of element.points) { xs.push(element.x + px); ys.push(element.y + py); }
    minX = Math.min(minX, ...xs); maxX = Math.max(maxX, ...xs);
    minY = Math.min(minY, ...ys); maxY = Math.max(maxY, ...ys);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Boards that have something on them, in an order every member computes the same way
 * (by member id), so "next board" means the same board on every screen.
 */
export function presentableBoards(boards: Record<string, Element[]>, _owners?: Record<string, BoardOwner>): string[] {
  return Object.keys(boards)
    .filter((owner) => live(boards[owner]).length > 0)
    .sort((a, b) => a.localeCompare(b));
}

export interface GallerySection { owner: string; x: number; y: number; width: number; height: number }

const SECTION_PAD = 60;
const SECTION_GAP = 160;
const MIN_SECTION = { width: 520, height: 360 };

/**
 * Lays every board out side by side, each in its own section, for the discussion.
 * Elements keep their ids and are only moved, so arrows and labels stay attached.
 * The board in the spotlight is at full strength; the others fade back.
 */
export function galleryLayout(boards: Record<string, Element[]>, order: string[], spotlight?: string) {
  const sections: GallerySection[] = [];
  const elements: Element[] = [];
  let cursor = 0;
  for (const owner of order) {
    const items = live(boards[owner]);
    const box = bounds(items);
    if (!box) continue;
    const width = Math.max(MIN_SECTION.width, box.maxX - box.minX + SECTION_PAD * 2);
    const height = Math.max(MIN_SECTION.height, box.maxY - box.minY + SECTION_PAD * 2);
    const dx = cursor + (width - (box.maxX - box.minX)) / 2 - box.minX;
    const dy = (height - (box.maxY - box.minY)) / 2 - box.minY;
    const dim = spotlight && spotlight !== owner;
    for (const element of items) {
      elements.push({ ...element, x: element.x + dx, y: element.y + dy, opacity: dim ? Math.min(element.opacity ?? 100, 22) : element.opacity ?? 100, locked: true });
    }
    sections.push({ owner, x: cursor, y: 0, width, height });
    cursor += width + SECTION_GAP;
  }
  return { sections, elements };
}

/** voter → choice, newest vote wins. */
export type VoteState = Record<string, string>;

export function applyVote(state: VoteState, message: VoteMessage): VoteState {
  const next = { ...state };
  if (message.choice) next[message.voter] = message.choice;
  else delete next[message.voter];
  return next;
}

export function tally(votes: VoteState): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const choice of Object.values(votes)) counts[choice] = (counts[choice] ?? 0) + 1;
  return counts;
}

/** The most-voted choice, or null on a tie or with no votes: then the host decides. */
export function leader(votes: VoteState): string | null {
  const ranked = Object.entries(tally(votes)).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || (ranked[1] && ranked[1][1] === ranked[0][1])) return null;
  return ranked[0][0];
}

/** A vote choice for one idea: whose board it is on and which note it is. */
export function ideaChoice(owner: string, noteId: string): string {
  return `idea:${owner}:${noteId}`;
}

export function parseIdeaChoice(choice: string | undefined | null): { owner: string; noteId: string } | null {
  const match = /^idea:([^:]+):(.+)$/.exec(choice ?? "");
  return match ? { owner: match[1], noteId: match[2] } : null;
}

export interface IdeaCard { id: string; owner: string; noteId: string; text: string; fill: string }

/** Every idea on every board, board by board, for the vote. */
export function allIdeas(boards: Record<string, Element[]>, order: string[]): IdeaCard[] {
  return order.flatMap((owner) => boardIdeas(boards[owner]).map((idea) => ({
    id: ideaChoice(owner, idea.id), owner, noteId: idea.id, text: idea.text, fill: idea.fill
  })));
}

/** What the group chose to build, in words. */
export function winnerTitle(session: Pick<SessionState, "winner" | "options">, boards: Record<string, Element[]>, owners: Record<string, BoardOwner> = {}): string {
  const winner = session.winner ?? "";
  const option = session.options?.find((item) => item.id === winner);
  if (option) return option.title;
  const idea = parseIdeaChoice(winner);
  if (idea) {
    const found = boardIdeas(boards[idea.owner]).find((item) => item.id === idea.noteId);
    return found?.text ?? boardTitle(boards[idea.owner] ?? [], owners[idea.owner]);
  }
  return boardTitle(boards[winner] ?? [], owners[winner]);
}

/** The member whose board the group builds on, if the winner came from a board. */
export function winnerOwner(winner: string | undefined): string | null {
  if (!winner) return null;
  if (winner.startsWith("option-")) return null;
  return parseIdeaChoice(winner)?.owner ?? winner;
}

/** A short title for a board: its first idea, or whose board it is. */
export function boardTitle(elements: readonly Element[], owner?: BoardOwner): string {
  return boardIdeas(elements)[0]?.text ?? (owner?.name ? `${owner.name}'s board` : "A board");
}

/** One id per person per notebook, kept in this browser so a reload keeps your board and vote. */
export function memberIdFor(roomId: string, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): string {
  const key = `impeccable-board:member:${roomId}`;
  try {
    const saved = storage.getItem(key);
    if (saved && /^[\w-]{8,64}$/.test(saved)) return saved;
    const fresh = crypto.randomUUID();
    storage.setItem(key, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

/** Everything written on a board, as plain lines: notes and free text, top to bottom. */
export function boardText(elements: readonly Element[] = []): string[] {
  const all = live(elements);
  const lines: Array<{ y: number; x: number; text: string }> = [];
  for (const element of all) {
    if (element.type !== "text") continue;
    const text = String(element.text ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const container = element.containerId ? all.find((item) => item.id === element.containerId) : null;
    if (element.containerId && !container) continue;
    lines.push({ y: (container ?? element).y ?? 0, x: (container ?? element).x ?? 0, text });
  }
  return lines.sort((a, b) => (Math.round(a.y / 60) - Math.round(b.y / 60)) || a.x - b.x).map((line) => line.text);
}

/** A Markdown write-up of the whole sprint: theme, every idea with its votes, the winner and the final board. */
export function sprintMarkdown(
  session: Pick<SessionState, "decision" | "theme" | "winner" | "options">,
  ideas: IdeaCard[],
  owners: Record<string, BoardOwner>,
  votes: Record<string, number>,
  winner: string,
  board: readonly Element[]
): string {
  const escape = (value: string) => value.replace(/\|/g, "\\|");
  const rows = [
    ...ideas.map((idea) => ({ id: idea.id, text: idea.text, by: owners[idea.owner]?.name || "Someone" })),
    ...(session.options ?? []).map((option) => ({ id: option.id, text: option.title, by: "Added in the vote" }))
  ].sort((a, b) => (votes[b.id] ?? 0) - (votes[a.id] ?? 0));
  const table = rows.length
    ? `| Idea | By | Votes |\n| --- | --- | ---: |\n${rows.map((row) => `| ${escape(row.text)}${row.id === session.winner ? " (chosen)" : ""} | ${escape(row.by)} | ${votes[row.id] ?? 0} |`).join("\n")}`
    : "No ideas were added.";
  const lines = boardText(board);
  return `# ${session.decision.question}\n\n`
    + (session.theme ? `**Theme:** ${session.theme}\n\n` : "")
    + `**What we built:** ${session.winner ? winner : "Not chosen yet"}\n\n`
    + `## Ideas\n\n${table}\n\n`
    + `## Final board\n\n${lines.length ? lines.map((line) => `- ${line}`).join("\n") : "The board has no text."}\n`;
}
