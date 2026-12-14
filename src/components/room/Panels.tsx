import { useState } from "react";
import {
  ArrowRight, CalendarDays, CalendarPlus, Check, Copy, Download, Eye, EyeOff, FileJson, FileText, Github, LockKeyhole,
  Plus, StickyNote, Trash2, Wand2
} from "lucide-react";
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw";
import type { ActionItem, RoomRole, SessionPhase, SessionState } from "../../../shared/protocol";
import { projectCalendar } from "../../lib/calendar";
import { filesFor } from "../../lib/boardFiles";
import { actionIssue, decisionMarkdown, excalidrawExportDocument, exportBundle, githubIssueBundle, liveElements } from "../../lib/exports";
import { elementLabel } from "../../lib/notes";
import { hottest, reactionCounts, reactionKinds, type ReactionState } from "../../lib/reactions";
import { recipeField } from "../../lib/recipes";
import { daysUntil } from "../../lib/session";
import { AttachmentsPanel } from "../AttachmentsPanel";

export interface PrivateIdea { id: string; text: string }

export interface DrawerProps {
  roomId: string;
  roomKey: string;
  capability: string;
  role: RoomRole;
  session: SessionState;
  ideas: PrivateIdea[];
  setIdeas: React.Dispatch<React.SetStateAction<PrivateIdea[]>>;
  revealIdeas: (ideas: PrivateIdea[]) => Promise<void>;
  api: any;
  elements: any[];
  reactions: ReactionState;
  people: string[];
  updateSession: (session: SessionState) => void;
  setPhase: (phase: SessionPhase) => Promise<void>;
  openSpark: () => void;
}

const titles: Partial<Record<SessionPhase, [string, string]>> = {
  lobby: ["Warm up", "Wait for everyone, then the host starts the solo brainstorm."],
  "private-input": ["Brainstorm solo", "Write without peeking at anyone else. These notes stay on your device until you share them."],
  reveal: ["Share your ideas", "Pick which notes go on the board. Anything you don't share stays private."],
  cluster: ["Group and react", "Drag similar notes together, draw sections around them, and stamp the ones you love."],
  commit: ["Plan the project", "Turn the best ideas into a plan: what, why, who and when."],
  closed: ["Notebook closed", "The board is read-only now. Take the plan with you."]
};

export function Drawer(props: DrawerProps) {
  const { session } = props;
  const [title, fallback] = titles[session.phase] ?? titles.cluster!;
  const guidance = (session.recipe?.phaseGuidance as Partial<Record<SessionPhase, string>> | undefined)?.[session.phase] ?? fallback;
  return (
    <aside className={`notebook-drawer phase-${session.phase}`} aria-label="Session notebook">
      <div className="drawer-heading">
        {session.recipe && <small>{session.recipe.name}</small>}
        <h2>{title}</h2>
        <p>{guidance}</p>
      </div>
      {session.phase === "lobby" && <LobbyPanel {...props} />}
      {session.phase === "private-input" && <SoloPanel {...props} />}
      {session.phase === "reveal" && <SharePanel {...props} />}
      {session.phase === "cluster" && <GroupPanel {...props} />}
      {(session.phase === "commit" || session.phase === "closed") && <PlanPanel {...props} />}
      <AttachmentsPanel roomId={props.roomId} roomKey={props.roomKey} capability={props.capability} role={props.role} session={props.session} updateSession={props.updateSession} />
    </aside>
  );
}

function LobbyPanel({ role, people }: DrawerProps) {
  return (
    <div className="drawer-body">
      <div className="privacy-seal"><LockKeyhole size={22} /><div><strong>Only your group can read this notebook.</strong><span>Everything is encrypted in your browser before it's sent.</span></div></div>
      <h3 className="hand">Who's here</h3>
      <ul className="roll-call">{people.map((person) => <li key={person}><Check size={14} /> {person}</li>)}</ul>
      <p className="empty-copy">{role === "facilitator" ? "When everyone has joined, press Start brainstorm at the top. Tip: set a sprint timer so nobody overthinks it." : "The host will start the brainstorm when everyone's here."}</p>
    </div>
  );
}

function SoloPanel({ ideas, setIdeas, openSpark }: DrawerProps) {
  const [draft, setDraft] = useState("");
  function add() {
    if (!draft.trim()) return;
    setIdeas((current) => [...current, { id: crypto.randomUUID(), text: draft.trim() }]);
    setDraft("");
  }
  return (
    <div className="drawer-body">
      <div className="local-only"><EyeOff size={16} /><span>Only on this device</span></div>
      <div className="idea-composer">
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") add(); }} placeholder="One idea per note… (Ctrl+Enter to add)" maxLength={280} rows={3} />
        <div className="idea-composer__row">
          <button className="button button--ink" onClick={add} disabled={!draft.trim()}><Plus size={17} /> Add note</button>
          <button className="button button--ghost" onClick={openSpark}><Wand2 size={17} /> I'm stuck</button>
        </div>
      </div>
      <div className="private-ideas">
        {ideas.length === 0 && <p className="empty-copy">Your notes pile up here. Aim for quantity: 5 quick ideas beat 1 perfect one.</p>}
        {ideas.map((idea, index) => (
          <div className={`private-idea private-idea--${index % 5}`} key={idea.id}>
            <p>{idea.text}</p>
            <button onClick={() => setIdeas((current) => current.filter((item) => item.id !== idea.id))} aria-label="Delete note"><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      {ideas.length > 0 && <p className="tally">{ideas.length} {ideas.length === 1 ? "idea" : "ideas"} so far ✨</p>}
    </div>
  );
}

function SharePanel({ ideas, revealIdeas }: DrawerProps) {
  const [selected, setSelected] = useState<string[]>(() => ideas.map((idea) => idea.id));
  const chosen = ideas.filter((idea) => selected.includes(idea.id));
  return (
    <div className="drawer-body">
      <div className="boundary-note"><Eye size={17} /><p>Shared notes land on the board for everyone. You can't un-share them.</p></div>
      {ideas.length === 0 ? <p className="empty-copy">Nothing left in your pile. Help arrange what others share, or add notes straight onto the board.</p> : (
        <div className="reveal-list">
          {ideas.map((idea) => (
            <label key={idea.id}>
              <input type="checkbox" checked={selected.includes(idea.id)} onChange={() => setSelected((current) => current.includes(idea.id) ? current.filter((id) => id !== idea.id) : [...current, idea.id])} />
              <span>{idea.text}</span>
            </label>
          ))}
          <button className="button button--signal button--wide" disabled={!chosen.length} onClick={() => { void revealIdeas(chosen); setSelected([]); }}>Share {chosen.length || ""} {chosen.length === 1 ? "note" : "notes"} <ArrowRight size={17} /></button>
        </div>
      )}
    </div>
  );
}

function GroupPanel({ reactions, elements, api }: DrawerProps) {
  const top = hottest(reactions, 5);
  return (
    <div className="drawer-body">
      <ul className="checklist-hand">
        <li>Drag notes that belong together into piles.</li>
        <li>Use the <b>Section</b> tool to box each pile and give it a name.</li>
        <li>Click a note and stamp it: {reactionKinds.map((kind) => <span key={kind.id} title={kind.label}>{kind.emoji}</span>)}</li>
      </ul>
      <h3 className="hand">Most loved so far</h3>
      {top.length === 0 && <p className="empty-copy">No stamps yet. Click any note on the board to react.</p>}
      <ol className="hot-list">
        {top.map((entry) => {
          const element = elements.find((candidate) => candidate.id === entry.elementId);
          const counts = reactionCounts(reactions, entry.elementId);
          return (
            <li key={entry.elementId}>
              <button onClick={() => element && api?.scrollToContent([element], { animate: true, fitToViewport: false })}>
                <strong>{elementLabel(element, elements)}</strong>
                <span>{reactionKinds.filter((kind) => counts[kind.id]).map((kind) => `${kind.emoji}${counts[kind.id]}`).join(" ")}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PlanPanel(props: DrawerProps) {
  const { role, session, elements, api, updateSession, setPhase, roomId, people } = props;
  const decision = session.decision;
  const editable = role !== "viewer" && session.phase !== "closed";
  const fields = (["decision", "rationale", "dissent"] as const).map((id) => recipeField(session.recipe, id));
  const tasksField = recipeField(session.recipe, "actions");
  const days = daysUntil(session.deadline);

  function update(field: keyof typeof decision, value: unknown) {
    updateSession({ ...session, decision: { ...decision, [field]: value } });
  }
  function addTask(description = "", sourceElementIds: string[] = []) {
    const task: ActionItem = { id: crypto.randomUUID(), description, owner: "", dueDate: "", status: "open", sourceElementIds };
    update("actions", [...decision.actions, task]);
  }
  function addFromSelection() {
    const ids = Object.keys(api?.getAppState().selectedElementIds ?? {});
    const roots = [...new Set(ids.map((id) => elements.find((element) => element.id === id)).filter(Boolean).map((element: any) => element.containerId ?? element.id))];
    if (!roots.length) return;
    const tasks = roots.map((id) => ({ id: crypto.randomUUID(), description: elementLabel(elements.find((element) => element.id === id), elements), owner: "", dueDate: "", status: "open" as const, sourceElementIds: [id] }));
    update("actions", [...decision.actions, ...tasks]);
  }
  function updateTask(id: string, field: keyof ActionItem, value: string) {
    update("actions", decision.actions.map((task) => task.id === id ? { ...task, [field]: value } : task));
  }
  const requiredComplete = fields.every((field) => !field.required || String(decision[field.id]).trim());
  const done = decision.actions.filter((task) => task.status === "done").length;

  return (
    <div className="drawer-body plan-panel">
      <label className="deadline-field">
        <CalendarDays size={18} />
        <span>Project due</span>
        <input type="date" value={session.deadline ?? ""} onChange={(event) => updateSession({ ...session, deadline: event.target.value || undefined })} disabled={!editable} />
        {days !== null && <b className={days < 0 ? "is-late" : days <= 3 ? "is-close" : ""}>{days < 0 ? `${-days}d late` : days === 0 ? "today!" : `${days}d left`}</b>}
      </label>
      {fields.map((field) => (
        <label key={field.id} className="ruled-field">{field.label}{field.required && <span aria-label="required"> *</span>}
          <textarea value={String(decision[field.id])} onChange={(event) => update(field.id, event.target.value)} disabled={!editable} placeholder={field.placeholder} rows={field.id === "decision" ? 2 : 3} />
        </label>
      ))}
      <div className="actions-heading">
        <strong className="hand">{tasksField.label}</strong>
        {decision.actions.length > 0 && <span className="progress-pill">{done}/{decision.actions.length} done</span>}
      </div>
      {editable && (
        <div className="task-adders">
          <button onClick={() => addTask()}><Plus size={15} /> Task</button>
          <button onClick={addFromSelection}><StickyNote size={15} /> From selected notes</button>
        </div>
      )}
      <div className="task-list">
        {decision.actions.map((task) => (
          <div className={`task-row ${task.status === "done" ? "is-done" : ""}`} key={task.id}>
            <input type="checkbox" aria-label="Done" checked={task.status === "done"} onChange={(event) => updateTask(task.id, "status", event.target.checked ? "done" : "open")} disabled={role === "viewer"} />
            <input aria-label="Task" value={task.description} onChange={(event) => updateTask(task.id, "description", event.target.value)} disabled={!editable} placeholder={tasksField.placeholder} />
            <input aria-label="Who" list="room-people" value={task.owner} onChange={(event) => updateTask(task.id, "owner", event.target.value)} disabled={!editable} placeholder="Who?" />
            <input aria-label="Due date" type="date" value={task.dueDate} onChange={(event) => updateTask(task.id, "dueDate", event.target.value)} disabled={!editable} />
            {editable && <button aria-label="Remove task" onClick={() => update("actions", decision.actions.filter((item) => item.id !== task.id))}><Trash2 size={14} /></button>}
          </div>
        ))}
        <datalist id="room-people">{people.map((person) => <option key={person} value={person} />)}</datalist>
      </div>
      {role === "facilitator" && session.phase === "commit" && <button className="button button--signal button--wide" onClick={() => void setPhase("closed")} disabled={!requiredComplete}><LockKeyhole size={17} /> Close the notebook</button>}
      <ExportActions roomId={roomId} session={session} elements={elements} people={people} api={api} />
    </div>
  );
}

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportActions({ roomId, session, elements, people, api }: { roomId: string; session: SessionState; elements: any[]; people: string[]; api: any }) {
  /** The board exactly as it is now: read from the live canvas, without erased or deleted drawings. */
  function board() {
    const current = liveElements((api?.getSceneElements?.() ?? elements) as any[]);
    return { elements: current, files: filesFor(current, api?.getFiles?.()) };
  }
  async function image(kind: "png" | "svg") {
    const { elements: visible, files } = board();
    const appState = { exportWithDarkMode: false, exportBackground: true, viewBackgroundColor: "#fffdf7" } as any;
    if (kind === "png") download("brainstorm.png", await exportToBlob({ elements: visible, appState, files, mimeType: "image/png" }));
    else download("brainstorm.svg", new Blob([(await exportToSvg({ elements: visible, appState, files })).outerHTML], { type: "image/svg+xml" }));
  }
  const hasDates = Boolean(session.deadline) || session.decision.actions.some((task) => task.dueDate);
  return (
    <section className="exports">
      <h3 className="hand">Take it with you</h3>
      <div>
        <button onClick={() => download("project-brief.md", new Blob([decisionMarkdown(session, people)], { type: "text/markdown" }))}><FileText size={17} /> Project brief</button>
        <button onClick={() => download("project-plan.ics", new Blob([projectCalendar(roomId, session)], { type: "text/calendar" }))} disabled={!hasDates} title={hasDates ? "Add deadlines to your calendar" : "Set a due date first"}><CalendarPlus size={17} /> Calendar</button>
        <button onClick={() => void image("png")}><Download size={17} /> PNG</button>
        <button onClick={() => void image("svg")}><Download size={17} /> SVG</button>
        <button onClick={() => { const current = board(); download("board.excalidraw", new Blob([JSON.stringify(excalidrawExportDocument(session, current.elements, location.origin, current.files), null, 2)], { type: "application/json" })); }}><Download size={17} /> Board file</button>
        <button onClick={() => download("project.json", new Blob([JSON.stringify(exportBundle(roomId, session, board().elements), null, 2)], { type: "application/json" }))}><FileJson size={17} /> JSON</button>
        <button onClick={() => download("github-issues.json", new Blob([JSON.stringify(githubIssueBundle(roomId, session), null, 2)], { type: "application/json" }))}><Github size={17} /> GitHub issues</button>
      </div>
      {session.decision.actions.length > 0 && (
        <details className="issue-handoffs"><summary>Copy a task as an issue</summary>
          {session.decision.actions.map((task) => { const issue = actionIssue(task, session); return <div key={task.id}><span>{issue.title}</span><button onClick={() => void navigator.clipboard.writeText(issue.body)}><Copy size={13} /> Copy</button></div>; })}
        </details>
      )}
    </section>
  );
}
