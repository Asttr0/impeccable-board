export type RoomRole = "facilitator" | "editor" | "viewer";

export type SessionPhase =
  | "lobby"
  | "private-input"
  | "reveal"
  | "cluster"
  | "commit"
  | "closed"
  // Hackathon idea sprint
  | "brainstorm"
  | "discuss"
  | "vote"
  | "develop"
  | "prototype"
  // Class presentation (Brief is the lobby, Wrap-up is "closed")
  | "research"
  | "outline"
  | "build";

/** The three kinds of session a host can start. */
export type SessionMode = "hackathon" | "presentation" | "notebook";

/** A vote option the host added that isn't anyone's board. */
export interface SprintOption {
  id: string;
  title: string;
}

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
  /** Missing on sessions made before modes existed: those use the classic four steps. */
  mode?: SessionMode;
  /** Hackathon: the theme everyone works on, revealed when the host starts. */
  theme?: string;
  /** Hackathon discussion: whose board everyone is looking at (a member id). */
  spotlight?: string;
  /** Hackathon vote: ideas the host added on top of everyone's boards. */
  options?: SprintOption[];
  /** Hackathon: the board (member id) or option id the group chose to build. */
  winner?: string;
  /** Presentation: how long the talk is, in minutes. */
  talkMinutes?: number;
  /** Presentation: the storyline, in order (intro, sections, conclusion). */
  sections?: PresentationSection[];
}

/** Presentation: one part of the talk. Who presents it is a ClaimMessage. */
export interface PresentationSection {
  id: string;
  title: string;
}

/** Presentation: someone takes (or gives back) a section of the talk. Sent on the session channel. */
export interface ClaimMessage {
  type: "claim";
  section: string;
  member: string;
  claim: boolean;
}

/**
 * Hackathon brainstorm: a change to one person's private board. Boards travel encrypted
 * like the shared one; the app only shows them to the group once discussion starts.
 */
export interface BoardPatchMessage {
  type: "board-patch";
  owner: string;
  name: string;
  color: string;
  elements: any[];
}

/** Hackathon vote. One per member; a later one replaces it. `choice: null` takes it back. */
export interface VoteMessage {
  type: "vote";
  voter: string;
  choice: string | null;
}

export type ReactionKind = "fire" | "idea" | "love" | "hmm";

/** Sent on the session channel when someone stamps a note. `kind: null` removes their stamp. */
export interface ReactionMessage {
  type: "reaction";
  clientId: string;
  elementId: string;
  kind: ReactionKind | null;
  /** When it was sent, so only fresh reactions float across the screen. */
  at?: number;
}

export interface PresenceState {
  clientId: string;
  name: string;
  color: string;
  ready: boolean;
}

/**
 * Ephemeral messages on the presence channel (relayed, never stored).
 * A bare PresenceState (no `type`) is the original "I'm here" announcement.
 */
export type PresenceMessage =
  /** Live pointer position in scene coordinates; `x`/`y` null when the pointer left the canvas. */
  | { type: "cursor"; clientId: string; x: number | null; y: number | null; down: boolean }
  /** Someone left the page on purpose. */
  | { type: "leave"; clientId: string }
  /** Ask everyone to re-announce, so people whose socket closed can be pruned. */
  | { type: "roll-call"; clientId: string };

/**
 * Sent on the scene channel after an image pasted onto the canvas has been encrypted and
 * uploaded as an attachment, so every member can download it and draw the image.
 */
export interface SceneFileMessage {
  type: "scene-file";
  /** Excalidraw's file id, referenced by image elements. */
  fileId: string;
  attachmentId: string;
  mimeType: string;
  created: number;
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
