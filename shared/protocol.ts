export type RoomRole = "facilitator" | "editor" | "viewer";

export type SessionPhase =
  | "lobby"
  | "private-input"
  | "reveal"
  | "cluster"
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

export interface AttachmentReference {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  ciphertextSize: number;
  createdAt: number;
  storage: "referenced";
  embeddedInExcalidraw: false;
}

export interface AttachmentQuota {
  usedBytes: number;
  fileCount: number;
  maxFileBytes: number;
  maxRoomBytes: number;
  maxFilesPerRoom: number;
}

export interface AttachmentExportManifest {
  mode: "referenced";
  includedInExport: false;
  note: string;
  items: AttachmentReference[];
}

export type RecipePhase = "private-input" | "reveal" | "cluster" | "commit";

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
  phaseGuidance: Record<RecipePhase, string>;
  outcomeFields: RecipeOutcomeField[];
}

export interface DecisionRecord {
  question: string;
  decision: string;
  rationale: string;
  dissent: string;
  selectedElementIds: string[];
  actions: ActionItem[];
  finalizedAt?: number;
}

export interface SessionState {
  schemaVersion: 1;
  phase: SessionPhase;
  phaseStartedAt: number;
  timerEndsAt?: number;
  decision: DecisionRecord;
  /** ISO date (YYYY-MM-DD) the project is due; drives the countdown and calendar export. */
  deadline?: string;
  recipe?: DecisionRecipe;
  attachments?: AttachmentReference[];
}

export type ReactionKind = "fire" | "idea" | "love" | "hmm";

/** Sent on the session channel when someone stamps a note. `kind: null` removes their stamp. */
export interface ReactionMessage {
  type: "reaction";
  clientId: string;
  elementId: string;
  kind: ReactionKind | null;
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
  attachments: AttachmentExportManifest;
}

export interface RoomCapabilities {
  facilitator: string;
  editor: string;
  viewer: string;
}
