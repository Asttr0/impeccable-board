import type { ReactionKind, ReactionMessage } from "../../shared/protocol";

export const reactionKinds: Array<{ id: ReactionKind; emoji: string; label: string }> = [
  { id: "fire", emoji: "🔥", label: "Love this" },
  { id: "idea", emoji: "💡", label: "Sparks an idea" },
  { id: "love", emoji: "❤️", label: "Want to work on it" },
  { id: "hmm", emoji: "🤔", label: "Has questions" }
];

/** elementId → clientId → that person's stamp. One stamp per person per note. */
export type ReactionState = Record<string, Record<string, ReactionKind>>;

export function applyReaction(state: ReactionState, message: ReactionMessage): ReactionState {
  const current = { ...(state[message.elementId] ?? {}) };
  if (message.kind) current[message.clientId] = message.kind;
  else delete current[message.clientId];
  const next = { ...state, [message.elementId]: current };
  if (!Object.keys(current).length) delete next[message.elementId];
  return next;
}

export function reactionCounts(state: ReactionState, elementId: string): Partial<Record<ReactionKind, number>> {
  const counts: Partial<Record<ReactionKind, number>> = {};
  for (const kind of Object.values(state[elementId] ?? {})) counts[kind] = (counts[kind] ?? 0) + 1;
  return counts;
}

/** Notes ranked by how many stamps they got, most popular first. "hmm" counts as interest too. */
export function hottest(state: ReactionState, limit = 3): Array<{ elementId: string; total: number }> {
  return Object.entries(state)
    .map(([elementId, people]) => ({ elementId, total: Object.keys(people).length }))
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total || a.elementId.localeCompare(b.elementId))
    .slice(0, limit);
}

export function isReactionMessage(value: unknown): value is ReactionMessage {
  const message = value as ReactionMessage;
  return Boolean(message) && message.type === "reaction" && typeof message.clientId === "string" && typeof message.elementId === "string"
    && (message.kind === null || reactionKinds.some((kind) => kind.id === message.kind));
}
