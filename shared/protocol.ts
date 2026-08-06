export type RoomRole = "facilitator" | "editor" | "viewer";

export type SessionPhase =
  | "lobby"
  | "private-input"
  | "reveal"
  | "cluster"
  | "vote"
  | "commit"
  | "closed";

export type EnvelopeChannel = "scene" | "session" | "control" | "presence";

export interface EncryptedEnvelope {
  version: 1;
  roomId: string;
  eventId: string;
  channel: EnvelopeChannel;
  nonce: string;
  ciphertext: string;
  createdAt: number;
}

export interface ActionItem {
  id: string;
  description: string;
  owner: string;
  dueDate: string;
  status: "open" | "done";
  sourceElementIds: string[];
}

export type RecipePhase = "private-input" | "reveal" | "cluster" | "vote" | "commit";

export type OutcomeFieldId = "decision" | "rationale" | "dissent" | "actions";

export interface RecipeOutcomeField {
  id: OutcomeFieldId;
  label: string;
  placeholder: string;
  required: boolean;
}

export interface DecisionRecipe {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  questionPrompt: string;
  voteCount: number;
  phaseGuidance: Record<RecipePhase, string>;
  outcomeFields: RecipeOutcomeField[];
}

export interface DecisionRecord {
  question: string;
  decision: string;
  rationale: string;
  dissent: string;
  selectedElementIds: string[];
  voteSummary: Record<string, number>;
  actions: ActionItem[];
  finalizedAt?: number;
}

export interface SessionState {
  schemaVersion: 1;
  phase: SessionPhase;
  phaseStartedAt: number;
  timerEndsAt?: number;
  decision: DecisionRecord;
  submittedVotes: Record<string, string[]>;
  votesRevealed: boolean;
  recipe?: DecisionRecipe;
}

export interface PresenceState {
  clientId: string;
  name: string;
  color: string;
  ready: boolean;
}

export interface ExportBundle {
  schemaVersion: 1;
  exportedAt: number;
  roomId: string;
  session: SessionState;
  scene: unknown[];
}

export interface RoomCapabilities {
  facilitator: string;
  editor: string;
  viewer: string;
}
