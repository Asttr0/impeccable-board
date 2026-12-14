import type { ClaimMessage, PresentationSection, SessionPhase, SessionState } from "../../shared/protocol";
import { boardText, live, type BoardOwner } from "./sprint";

// The class presentation: split the work, then stitch it back into one talk.
// Brief (the lobby) → Research (private boards) → Outline (one shared storyline, everyone
// claims a section) → Build (everyone makes their slides as frames) → Wrap-up (the deck).

type Element = Record<string, any>;

export const presentationPhases: Array<{ id: SessionPhase; label: string }> = [
  { id: "lobby", label: "Brief" },
  { id: "research", label: "Research" },
  { id: "outline", label: "Outline" },
  { id: "build", label: "Build" },
  { id: "closed", label: "Wrap-up" }
];

export function nextPresentationPhase(current: SessionPhase): SessionPhase | null {
  const index = presentationPhases.findIndex((phase) => phase.id === current);
  return index >= 0 && index < presentationPhases.length - 1 ? presentationPhases[index + 1].id : null;
}

export function isPresentationPhase(phase: SessionPhase): boolean {
  return presentationPhases.some((item) => item.id === phase);
}

export const TALK_LENGTHS = [5, 10, 15, 20];
export const MAX_SECTIONS = 8;

export function defaultSections(): PresentationSection[] {
  return ["Introduction", "Part 1", "Part 2", "Part 3", "Conclusion"].map((title) => ({ id: `section-${crypto.randomUUID()}`, title }));
}

export function sectionsOf(session: Pick<SessionState, "sections"> | null | undefined): PresentationSection[] {
  return session?.sections?.length ? session.sections : [];
}

/* ---------- Who presents what ---------- */

/** Section id → member id. */
export type ClaimState = Record<string, string>;

export function isClaim(value: unknown): value is ClaimMessage {
  const message = value as ClaimMessage;
  return Boolean(message) && message.type === "claim" && typeof message.section === "string" && typeof message.member === "string" && typeof message.claim === "boolean";
}

/** The latest claim wins; giving a section back only works for whoever holds it. */
export function applyClaim(state: ClaimState, message: ClaimMessage): ClaimState {
  const next = { ...state };
  if (message.claim) next[message.section] = message.member;
  else if (next[message.section] === message.member) delete next[message.section];
  return next;
}

/** Minutes per section: the talk split evenly, to the half minute. */
export function minutesPerSection(talkMinutes: number | undefined, count: number): number {
  if (!talkMinutes || !count) return 0;
  return Math.max(0.5, Math.round((talkMinutes / count) * 2) / 2);
}

export function formatMinutes(value: number): string {
  if (!value) return "";
  const whole = Math.floor(value);
  return value === whole ? `${whole} min` : `${whole ? `${whole}½` : "½"} min`;
}

/* ---------- Slides: 16:9 frames on your own board ---------- */

export const SLIDE = { width: 640, height: 360, gapX: 60, gapY: 140 };
export const SLIDE_MARK = "slide";

export function isSlide(element: Element): boolean {
  return element?.type === "frame" && !element.isDeleted && Boolean(element.customData?.[SLIDE_MARK]?.section);
}

export function slideSection(element: Element): string | null {
  return element?.customData?.[SLIDE_MARK]?.section ?? null;
}

/** Your slides for one section, left to right. */
export function slidesFor(elements: readonly Element[] | undefined, section: string): Element[] {
  return live(elements ?? []).filter((element) => isSlide(element) && slideSection(element) === section).sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Where a new slide goes on your board: one row per section, to the right of your research
 * notes (so nothing overlaps), next to that section's last slide.
 */
export function nextSlideSpot(elements: readonly Element[] | undefined, sections: PresentationSection[], section: string): { x: number; y: number; index: number } {
  const all = live(elements ?? []);
  const slides = all.filter(isSlide);
  let left: number;
  if (slides.length) left = Math.min(...slides.map((element) => element.x));
  else {
    const others = all.filter((element) => !element.frameId);
    left = Math.max(900, others.length ? Math.max(...others.map((element) => element.x + (element.width ?? 0))) + 200 : 0);
  }
  const row = Math.max(0, sections.findIndex((item) => item.id === section));
  const existing = slidesFor(elements, section);
  const x = existing.length ? Math.max(...existing.map((element) => element.x + element.width)) + SLIDE.gapX : left;
  return { x, y: row * (SLIDE.height + SLIDE.gapY), index: existing.length + 1 };
}

/** Every slide on every board, as { owner, frame } so the deck can be put together. */
function allSlides(boards: Record<string, Element[]>): Array<{ owner: string; frame: Element; elements: Element[] }> {
  const result: Array<{ owner: string; frame: Element; elements: Element[] }> = [];
  for (const [owner, board] of Object.entries(boards)) {
    const elements = live(board);
    for (const frame of elements.filter(isSlide)) {
      result.push({ owner, frame, elements: elements.filter((element) => element.frameId === frame.id || element.id === frame.id || (element.containerId && elements.some((child) => child.id === element.containerId && child.frameId === frame.id))) });
    }
  }
  return result;
}

export interface DeckRow { section: PresentationSection; owner?: string; y: number; slides: number }

/**
 * The whole talk on one canvas: a row per section, in storyline order, with the slides made
 * for it. The presenter's slides come first; anyone else's for that section follow.
 */
export function deckLayout(boards: Record<string, Element[]>, sections: PresentationSection[], claims: ClaimState): { elements: Element[]; rows: DeckRow[] } {
  const slides = allSlides(boards);
  const elements: Element[] = [];
  const rows: DeckRow[] = [];
  let y = 0;
  for (const section of sections) {
    const owner = claims[section.id];
    const mine = slides
      .filter((slide) => slideSection(slide.frame) === section.id)
      .sort((a, b) => Number(b.owner === owner) - Number(a.owner === owner) || a.frame.y - b.frame.y || a.frame.x - b.frame.x);
    rows.push({ section, owner, y, slides: mine.length });
    let x = 0;
    for (const slide of mine) {
      const dx = x - slide.frame.x;
      const dy = y - slide.frame.y;
      for (const element of slide.elements) elements.push({ ...element, x: element.x + dx, y: element.y + dy, locked: true });
      x += SLIDE.width + SLIDE.gapX;
    }
    y += SLIDE.height + SLIDE.gapY;
  }
  return { elements, rows };
}

/** The frames of the deck, in presenting order (for exporting one image per slide). */
export function deckSlides(deck: readonly Element[]): Element[] {
  return deck.filter((element) => element.type === "frame").sort((a, b) => a.y - b.y || a.x - b.x);
}

/* ---------- The outline board ---------- */

export const OUTLINE_MARK = "outlineSection";
export const OUTLINE = { width: 300, height: 440, gap: 40 };

export function outlineFrameX(index: number): number {
  return index * (OUTLINE.width + OUTLINE.gap);
}

/* ---------- Running order ---------- */

export interface RunningRow { section: PresentationSection; presenter: string; minutes: number; slides: number }

export function runningOrder(session: Pick<SessionState, "sections" | "talkMinutes">, claims: ClaimState, owners: Record<string, BoardOwner>, boards: Record<string, Element[]>): RunningRow[] {
  const sections = sectionsOf(session);
  const minutes = minutesPerSection(session.talkMinutes, sections.length);
  const slides = allSlides(boards);
  return sections.map((section) => ({
    section,
    presenter: claims[section.id] ? owners[claims[section.id]]?.name || "Someone" : "",
    minutes,
    slides: slides.filter((slide) => slideSection(slide.frame) === section.id).length
  }));
}

export function presentationMarkdown(session: Pick<SessionState, "decision" | "talkMinutes" | "deadline" | "sections">, rows: RunningRow[], deck: readonly Element[]): string {
  const escape = (value: string) => value.replace(/\|/g, "\\|");
  const table = rows.length
    ? `| # | Section | Presenter | Time | Slides |\n| ---: | --- | --- | --- | ---: |\n${rows.map((row, index) => `| ${index + 1} | ${escape(row.section.title)} | ${escape(row.presenter || "Nobody yet")} | ${formatMinutes(row.minutes) || "–"} | ${row.slides} |`).join("\n")}`
    : "No sections yet.";
  const lines = boardText(deck);
  return `# ${session.decision.question}\n\n`
    + (session.talkMinutes ? `**Talk:** ${session.talkMinutes} minutes\n\n` : "")
    + (session.deadline ? `**Due:** ${session.deadline}\n\n` : "")
    + `## Who presents what\n\n${table}\n\n`
    + `## Slide text\n\n${lines.length ? lines.map((line) => `- ${line}`).join("\n") : "The slides have no text yet."}\n`;
}
