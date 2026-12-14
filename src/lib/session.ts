import type { DecisionRecipe, SessionPhase, SessionState } from "../../shared/protocol";

export const phases: Array<{ id: SessionPhase; label: string; short: string }> = [
  { id: "private-input", label: "Brainstorm solo", short: "Solo" },
  { id: "reveal", label: "Share your ideas", short: "Share" },
  { id: "cluster", label: "Group and react", short: "Group" },
  { id: "commit", label: "Plan the project", short: "Plan" }
];

export function createSession(question: string, recipe?: DecisionRecipe): SessionState {
  return {
    schemaVersion: 1,
    phase: "lobby",
    phaseStartedAt: Date.now(),
    decision: {
      question,
      decision: "",
      rationale: "",
      dissent: "",
      selectedElementIds: [],
      actions: []
    },
    attachments: [],
    recipe
  };
}

export function nextPhase(current: SessionPhase): SessionPhase | null {
  if (current === "lobby") return "private-input";
  const index = phases.findIndex((phase) => phase.id === current);
  return index >= 0 && index < phases.length - 1 ? phases[index + 1].id : current === "commit" ? "closed" : null;
}

/**
 * Rooms created before voting was removed may still replay a "vote" phase. Treat it as grouping.
 * The hackathon sprint has its own voting phase, so leave that one alone.
 */
export function normalizeSession(state: SessionState): SessionState {
  const phase = state.phase === "vote" && state.mode !== "hackathon" && state.recipe?.id !== "hackathon-sprint" ? "cluster" : state.phase;
  return phase === state.phase ? state : { ...state, phase };
}

/** Whole days from `today` until an ISO date, or null when no valid date is set. */
export function daysUntil(isoDate: string | undefined, today = new Date()): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [year, month, day] = isoDate.split("-").map(Number);
  const due = Date.UTC(year, month - 1, day);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86_400_000);
}
