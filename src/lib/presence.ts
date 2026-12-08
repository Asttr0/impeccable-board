import type { PresenceMessage, PresenceState } from "../../shared/protocol";

/** Distinct, saturated colours that stay readable with white text on a cursor label. */
export const memberColors = [
  "#e5383b", "#1f7aec", "#0a9d58", "#8e44ec", "#f08c00", "#d6336c",
  "#0b9fb5", "#5c6ac4", "#7a8b00", "#b8590f", "#c2255c", "#2b8a3e"
] as const;

function hash(value: string): number {
  let total = 0;
  for (const char of value) total = ((total << 5) - total + char.charCodeAt(0)) | 0;
  return Math.abs(total);
}

/** A colour nobody else in the room is using, starting from one derived from the client id. */
export function pickColor(clientId: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const start = hash(clientId) % memberColors.length;
  for (let offset = 0; offset < memberColors.length; offset++) {
    const color = memberColors[(start + offset) % memberColors.length];
    if (!used.has(color)) return color;
  }
  return memberColors[start];
}

/**
 * Two people who joined at the same moment can pick the same colour. The one with the larger
 * client id gives way, so both sides agree without another round trip.
 */
export function mustRepickColor(me: PresenceState, others: Iterable<PresenceState>): boolean {
  for (const other of others) {
    if (other.clientId !== me.clientId && other.color === me.color && other.clientId < me.clientId) return true;
  }
  return false;
}

export function isPresenceState(value: unknown): value is PresenceState {
  const item = value as PresenceState | null;
  return Boolean(item && typeof item === "object" && !("type" in item) && typeof item.clientId === "string" && typeof item.name === "string");
}

export function isPresenceMessage(value: unknown): value is PresenceMessage {
  const item = value as PresenceMessage | null;
  return Boolean(item && typeof item === "object" && typeof item.clientId === "string"
    && (item.type === "cursor" || item.type === "leave" || item.type === "roll-call"));
}

/** Drops people who haven't been heard from since `since` (everyone but `keep`). */
export function pruneSilent<T extends { clientId: string }>(people: Record<string, T>, lastSeen: ReadonlyMap<string, number>, since: number, keep: string): Record<string, T> {
  const next: Record<string, T> = {};
  let changed = false;
  for (const [id, person] of Object.entries(people)) {
    if (id === keep || (lastSeen.get(id) ?? 0) >= since) next[id] = person;
    else changed = true;
  }
  return changed ? next : people;
}
