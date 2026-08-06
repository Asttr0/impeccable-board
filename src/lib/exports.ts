import type { ActionItem, AttachmentExportManifest, ExportBundle, SessionState } from "../../shared/protocol";

export interface PortableIssue {
  title: string;
  body: string;
  sourceElementIds: string[];
}

function refs(ids: string[]): string {
  return ids.length ? ids.map((id) => `\`${id}\``).join(", ") : "None linked";
}

function actionLine(action: ActionItem): string {
  const owner = action.owner || "Unassigned";
  const due = action.dueDate ? ` · due ${action.dueDate}` : "";
  return `- [${action.status === "done" ? "x" : " "}] ${action.description || "Untitled action"} — ${owner}${due}`;
}

export function decisionMarkdown(session: SessionState): string {
  const record = session.decision;
  const attachments = session.attachments ?? [];
  return `# ${record.question}\n\n## Decision\n${record.decision}\n\n## Rationale\n${record.rationale}\n\n## Risks or dissent\n${record.dissent || "None recorded."}\n\n## Actions\n${record.actions.map(actionLine).join("\n") || "No actions recorded."}\n\n## Attachments\n${attachments.map((item) => `- ${item.name} (${item.mimeType}, ${item.size} bytes) — encrypted reference; not embedded in this export`).join("\n") || "No attachments recorded."}\n`;
}

export function actionIssue(action: ActionItem, session: SessionState): PortableIssue {
  const record = session.decision;
  const title = action.description.trim() || "Follow up on decision";
  const body = `## Context\n${record.decision}\n\n## Why\n${record.rationale}\n\n## Action\n${title}\n\n- Owner: ${action.owner || "Unassigned"}\n- Due: ${action.dueDate || "Not set"}\n- Source canvas elements: ${refs(action.sourceElementIds)}\n\n## Decision source\n${record.question}\n`;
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
  const actions = record.actions.map((action, index) => `### ${index + 1}. ${action.description || "Untitled action"}\n\n- **Owner:** ${action.owner || "Unassigned"}\n- **Due:** ${action.dueDate || "Not set"}\n- **Status:** ${action.status}\n- **Source canvas elements:** ${refs(action.sourceElementIds)}\n`).join("\n");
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

export function excalidrawExportDocument(session: SessionState, elements: unknown[], source: string) {
  return {
    type: "excalidraw",
    version: 2,
    source,
    elements,
    appState: {},
    files: {},
    impeccableBoard: { attachmentExport: attachmentExportManifest(session) }
  };
}
