import { describe, expect, it } from "vitest";
import type { SessionState } from "../shared/protocol";
import { actionIssue, excalidrawExportDocument, exportBundle, githubIssueBundle, linearMarkdown } from "../src/lib/exports";
import { createSession } from "../src/lib/session";

function finalizedSession(): SessionState {
  const session = createSession("Which launch plan should we use?");
  return {
    ...session,
    phase: "closed",
    decision: {
      ...session.decision,
      decision: "Use the staged launch.",
      rationale: "It limits irreversible risk.",
      actions: [{
        id: "action-1",
        description: "Publish the rollout checklist",
        owner: "Noor",
        dueDate: "2026-08-10",
        status: "open",
        sourceElementIds: ["note-a", "frame-risk"]
      }]
    }
  };
}

describe("integration-free decision exports", () => {
  it("creates one GitHub-ready issue body per action with canvas references", () => {
    const session = finalizedSession();
    const bundle = githubIssueBundle("room-1", session);
    expect(bundle.actionIssues).toHaveLength(1);
    expect(bundle.actionIssues[0].body).toContain("`note-a`");
    expect(bundle.actionIssues[0].body).toContain("Noor");
    expect(bundle).not.toHaveProperty("token");
  });

  it("creates a standalone action issue and Linear-compatible Markdown", () => {
    const session = finalizedSession();
    const issue = actionIssue(session.decision.actions[0], session);
    expect(issue.title).toBe("Publish the rollout checklist");
    expect(linearMarkdown(session)).toContain("Source canvas elements:** `note-a`, `frame-risk`");
  });

  it("marks encrypted attachments as referenced and never embeds bytes", () => {
    const session = { ...finalizedSession(), attachments: [{ id: "file-1", name: "diagram.png", mimeType: "image/png", size: 1200, ciphertextSize: 1229, createdAt: 1, storage: "referenced" as const, embeddedInExcalidraw: false as const }] };
    const bundle = exportBundle("room-1", session, []);
    const excalidraw = excalidrawExportDocument(session, [], "https://board.example");
    expect(bundle.attachments).toMatchObject({ mode: "referenced", includedInExport: false, items: [{ id: "file-1" }] });
    expect(excalidraw.files).toEqual({});
    expect(excalidraw.impeccableBoard.attachmentExport).toMatchObject({ mode: "referenced", includedInExport: false });
    expect(JSON.stringify(excalidraw)).not.toContain("data:image/png;base64");
  });
});
