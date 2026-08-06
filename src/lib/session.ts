import type { DecisionRecipe, SessionPhase, SessionState } from "../../shared/protocol";

export const phases: Array<{ id: SessionPhase; label: string; short: string }> = [
  { id: "private-input", label: "Think privately", short: "Think" },
  { id: "reveal", label: "Reveal ideas", short: "Reveal" },
  { id: "cluster", label: "Find patterns", short: "Cluster" },
  { id: "vote", label: "Choose together", short: "Vote" },
  { id: "commit", label: "Commit the outcome", short: "Commit" }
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
      voteSummary: {},
      actions: []
    },
    submittedVotes: {},
    votesRevealed: false,
    attachments: [],
    recipe
  };
}

export function nextPhase(current: SessionPhase): SessionPhase | null {
  if (current === "lobby") return "private-input";
  const index = phases.findIndex((phase) => phase.id === current);
  return index >= 0 && index < phases.length - 1 ? phases[index + 1].id : current === "commit" ? "closed" : null;
}

export function summarizeVotes(votes: Record<string, string[]>): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const selections of Object.values(votes)) {
    for (const id of selections) summary[id] = (summary[id] ?? 0) + 1;
  }
  return summary;
}
