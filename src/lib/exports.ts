import type { ActionItem, AttachmentExportManifest, ExportBundle, SessionState } from "../../shared/protocol";
import { recipeField } from "./recipes";

export interface PortableIssue {
  title: string;
  body: string;
  sourceElementIds: string[];
}

interface SceneElement { id: string; isDeleted?: boolean; containerId?: string | null; frameId?: string | null }

/**
 * What is actually on the board now: no erased or deleted elements, and no text left
 * behind by a deleted note or shape, or a deleted frame's contents.
 * Exports must use this, never the raw element log.
 */
export function liveElements<T extends SceneElement>(elements: readonly T[]): T[] {
  const live = new Set(elements.filter((element) => !element.isDeleted).map((element) => element.id));
  return elements.filter((element) => !element.isDeleted
    && (!element.containerId || live.has(element.containerId))
    && (!element.frameId || live.has(element.frameId)));
}

function refs(ids: string[]): string {
  return ids.length ? ids.map((id) => `\`${id}\``).join(", ") : "None linked";
}

function actionLine(action: ActionItem): string {
  const owner = action.owner || "Unassigned";
  const due = action.dueDate ? ` · due ${action.dueDate}` : "";
  return `- [${action.status === "done" ? "x" : " "}] ${action.description || "Untitled task"} — ${owner}${due}`;
}

/** A Markdown project brief students can hand in or paste into a doc. */
export function decisionMarkdown(session: SessionState, contributors: string[] = []): string {
  const record = session.decision;
  const label = (id: "decision" | "rationale" | "dissent" | "actions") => recipeField(session.recipe, id).label;
  const attachments = session.attachments ?? [];
  const deadline = session.deadline ? `\n**Due:** ${session.deadline}\n` : "";
  const team = contributors.length ? `\n**Team:** ${contributors.join(", ")}\n` : "";
  return `# ${record.question}\n${deadline}${team}\n## ${label("decision")}\n${record.decision || "Not written yet."}\n\n## ${label("rationale")}\n${record.rationale || "Not written yet."}\n\n## ${label("dissent")}\n${record.dissent || "None recorded."}\n\n## ${label("actions")}\n${record.actions.map(actionLine).join("\n") || "No tasks yet."}\n\n## Files\n${attachments.map((item) => `- ${item.name} (${item.mimeType}, ${item.size} bytes) — encrypted reference; not embedded in this export`).join("\n") || "No files shared."}\n`;
}

export function actionIssue(action: ActionItem, session: SessionState): PortableIssue {
  const record = session.decision;
  const title = action.description.trim() || "Project task";
  const body = `## Project\n${record.decision}\n\n## Why\n${record.rationale}\n\n## Task\n${title}\n\n- Owner: ${action.owner || "Unassigned"}\n- Due: ${action.dueDate || "Not set"}\n- Source canvas elements: ${refs(action.sourceElementIds)}\n\n## Brainstorm question\n${record.question}\n`;
  return { title, body, sourceElementIds: [...action.sourceElementIds] };
}

export function githubIssueBundle(roomId: string, session: SessionState) {
  return {
    schemaVersion: 1 as const,
    exportedAt: Date.now(),
    roomId,
    summary: {
      title: session.decision.question,
      body: decisionMarkdown(session),
      sourceElementIds: [...session.decision.selectedElementIds]
    },
    actionIssues: session.decision.actions.map((action) => actionIssue(action, session))
  };
}

export function linearMarkdown(session: SessionState): string {
  const record = session.decision;
  const actions = record.actions.map((action, index) => `### ${index + 1}. ${action.description || "Untitled task"}\n\n- **Owner:** ${action.owner || "Unassigned"}\n- **Due:** ${action.dueDate || "Not set"}\n- **Status:** ${action.status}\n- **Source canvas elements:** ${refs(action.sourceElementIds)}\n`).join("\n");
  return `${decisionMarkdown(session)}\n## Linear-ready action issues\n\n${actions || "No actions recorded.\n"}`;
}

export function exportBundle(roomId: string, session: SessionState, scene: unknown[]): ExportBundle {
  return { schemaVersion: 1, exportedAt: Date.now(), roomId, session, scene, attachments: attachmentExportManifest(session) };
}

export function attachmentExportManifest(session: SessionState): AttachmentExportManifest {
  return {
    mode: "referenced",
    includedInExport: false,
    note: "Attachment ciphertext remains on the room server and requires an active room link and encryption key. No attachment bytes are embedded in this file.",
    items: [...(session.attachments ?? [])]
  };
}

export function excalidrawExportDocument(session: SessionState, elements: unknown[], source: string, files: Record<string, unknown> = {}) {
  return {
    type: "excalidraw",
    version: 2,
    source,
    elements,
    appState: {},
    files,
    impeccableBoard: { attachmentExport: attachmentExportManifest(session) }
  };
}
