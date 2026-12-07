import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, Check, Copy, Download, Eye, EyeOff, FileJson, FileText, Github, Link2,
  ListTree, LockKeyhole, Menu, Plus, Radio, ShieldCheck, Signal, Trash2, UsersRound, Wifi, WifiOff, X
} from "lucide-react";
import { Excalidraw, convertToExcalidrawElements, exportToBlob, exportToSvg } from "@excalidraw/excalidraw";
import type { ActionItem, PresenceState, RoomRole, SessionPhase, SessionState } from "../../shared/protocol";
import { parseRoomSecrets } from "../lib/crypto";
import { actionIssue, decisionMarkdown, excalidrawExportDocument, exportBundle, githubIssueBundle, linearMarkdown } from "../lib/exports";
import { changedElements, reconcileElements } from "../lib/reconcile";
import { parseRecipe, recipeField } from "../lib/recipes";
import { createSession, nextPhase, phases, summarizeVotes } from "../lib/session";
import { RoomSocket, type DecryptedEvent } from "../lib/socket";
import { Brand } from "./Brand";
import { AttachmentsPanel } from "./AttachmentsPanel";
import { StructuredBoard } from "./StructuredBoard";

const palette = ["#ff4f64", "#ffc53d", "#00a878", "#2a63ff", "#8557d3", "#df6b20", "#008fa8", "#c53a9d"];

interface PrivateIdea { id: string; text: string }
interface ScenePatch { type: "scene-patch"; elements: any[] }
type SessionMessage = { type: "session-state"; state: SessionState } | { type: "vote"; clientId: string; selections: string[] };

export function Room({ roomId }: { roomId: string }) {
  const secrets = useMemo(parseRoomSecrets, []);
  const [role, setRole] = useState<RoomRole>("viewer");
  const [status, setStatus] = useState<"connecting" | "online" | "offline">("connecting");
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [structuredOpen, setStructuredOpen] = useState(false);
  const [session, setSession] = useState<SessionState | null>(null);
  const [sceneElements, setSceneElements] = useState<any[]>([]);
  const [remoteNotice, setRemoteNotice] = useState("");
  const [presence, setPresence] = useState<Record<string, PresenceState>>({});
  const [ideas, setIdeas] = useState<PrivateIdea[]>(() => {
    try { return JSON.parse(localStorage.getItem(`impeccable-board:ideas:${roomId}`) ?? "[]") as PrivateIdea[]; }
    catch { return []; }
  });
  const [name, setName] = useState(() => localStorage.getItem("impeccable-board:name") ?? "");
  const [joined, setJoined] = useState(false);
  const clientId = useRef(crypto.randomUUID());
  const socketRef = useRef<RoomSocket | undefined>(undefined);
  const apiRef = useRef<any>(null);
  const elementsRef = useRef<any[]>([]);
  const versionsRef = useRef(new Map<string, string>());
  const applyingRemote = useRef(false);
  const remoteNoticeTimer = useRef<number>();

  const send = useCallback(async (channel: "scene" | "session" | "control" | "presence", payload: unknown) => {
    await socketRef.current?.send(channel, payload);
  }, []);

  const handleEvent = useCallback((event: DecryptedEvent) => {
    if (event.channel === "scene") {
      const patch = event.payload as ScenePatch;
      if (patch.type !== "scene-patch") return;
      const reconciled = reconcileElements(elementsRef.current, patch.elements);
      elementsRef.current = reconciled;
      setSceneElements(reconciled);
      for (const element of reconciled) versionsRef.current.set(element.id, `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`);
      applyingRemote.current = true;
      apiRef.current?.updateScene({ elements: reconciled });
      if (remoteNoticeTimer.current) window.clearTimeout(remoteNoticeTimer.current);
      remoteNoticeTimer.current = window.setTimeout(() => setRemoteNotice(`The board received remote updates at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`), 650);
      queueMicrotask(() => { applyingRemote.current = false; });
      return;
    }
    if (event.channel === "session" || event.channel === "control") {
      const message = event.payload as SessionMessage;
      if (message.type === "session-state") setSession(message.state);
      if (message.type === "vote") {
        setSession((current) => current ? {
          ...current,
          submittedVotes: { ...current.submittedVotes, [message.clientId]: message.selections }
        } : current);
      }
      return;
    }
    if (event.channel === "presence") {
      const person = event.payload as PresenceState;
      setPresence((current) => ({ ...current, [person.clientId]: person }));
    }
  }, []);

  useEffect(() => () => { if (remoteNoticeTimer.current) window.clearTimeout(remoteNoticeTimer.current); }, []);

  useEffect(() => {
    if (!secrets) return;
    const socket = new RoomSocket(
      roomId,
      secrets.key,
      secrets.capability,
      (nextStatus, nextQueued) => { setStatus(nextStatus); setQueued(nextQueued); },
      setRole,
      handleEvent,
      setError
    );
    socketRef.current = socket;
    socket.connect();
    return () => socket.close();
  }, [roomId, secrets, handleEvent]);

  useEffect(() => {
    localStorage.setItem(`impeccable-board:ideas:${roomId}`, JSON.stringify(ideas));
  }, [ideas, roomId]);

  useEffect(() => {
    if (!joined || status !== "online") return;
    const person: PresenceState = {
      clientId: clientId.current,
      name,
      color: palette[Math.abs(hash(name)) % palette.length],
      ready: true
    };
    setPresence((current) => ({ ...current, [person.clientId]: person }));
    void send("presence", person);
  }, [joined, name, send, status]);

  useEffect(() => {
    if (!joined || role !== "facilitator" || session) return;
    const draft = sessionStorage.getItem(`impeccable-board:draft:${roomId}`);
    if (!draft) return;
    let question = draft;
    let recipe;
    try {
      const parsed = JSON.parse(draft) as { question?: unknown; recipe?: unknown };
      if (typeof parsed.question === "string") question = parsed.question;
      if (parsed.recipe) recipe = parseRecipe(parsed.recipe);
    } catch {
      // Legacy MVP drafts stored the question as plain text.
    }
    const initial = createSession(question, recipe);
    setSession(initial);
    void send("control", { type: "session-state", state: initial });
    sessionStorage.removeItem(`impeccable-board:draft:${roomId}`);
  }, [joined, role, roomId, send, session]);

  function join(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Choose a name with at least two characters.");
    localStorage.setItem("impeccable-board:name", name.trim());
    setName(name.trim());
    setJoined(true);
    setError("");
  }

  const sceneSignatureRef = useRef("");
  const onSceneChange = useCallback((elements: readonly any[]) => {
    // Excalidraw calls onChange on every render (pointer moves, app state). Only
    // touch React state when the elements really changed, or the two re-render each other forever.
    const signature = elements.map((element) => `${element.id}:${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`).join("|");
    if (signature === sceneSignatureRef.current) return;
    sceneSignatureRef.current = signature;
    elementsRef.current = [...elements];
    setSceneElements([...elements]);
    if (applyingRemote.current || role === "viewer") return;
    const patch = changedElements(versionsRef.current, elements);
    if (patch.length) void send("scene", { type: "scene-patch", elements: patch });
  }, [role, send]);

  async function setPhase(phase: SessionPhase) {
    if (!session || role !== "facilitator") return;
    const next: SessionState = {
      ...session,
      phase,
      phaseStartedAt: Date.now(),
      votesRevealed: phase === "commit" || phase === "closed" ? true : session.votesRevealed,
      decision: phase === "commit" || phase === "closed"
        ? { ...session.decision, voteSummary: summarizeVotes(session.submittedVotes) }
        : session.decision
    };
    if (phase === "closed") next.decision = { ...next.decision, finalizedAt: Date.now() };
    setSession(next);
    await send("control", { type: "session-state", state: next });
  }

  function updateSession(next: SessionState) {
    setSession(next);
    void send(role === "facilitator" ? "control" : "session", { type: "session-state", state: next });
  }

  function recordLocalVote(selections: string[]) {
    setSession((current) => current ? {
      ...current,
      submittedVotes: { ...current.submittedVotes, [clientId.current]: selections }
    } : current);
  }

  async function revealIdeas(selected: PrivateIdea[]) {
    if (!apiRef.current || !selected.length) return;
    const existing = elementsRef.current.filter((element) => !element.isDeleted);
    const startX = apiRef.current.getAppState().scrollX * -1 + 220;
    const startY = apiRef.current.getAppState().scrollY * -1 + 180;
    const skeletons = selected.flatMap((idea, index) => {
      const x = startX + (index % 3) * 220;
      const y = startY + Math.floor(index / 3) * 150;
      return [
        { type: "rectangle" as const, id: `note-${idea.id}`, x, y, width: 190, height: 112, backgroundColor: index % 2 ? "#ffc53d" : "#ff8a98", strokeColor: "#171a2c", fillStyle: "solid" as const, roundness: { type: 3 as const } },
        { type: "text" as const, id: `text-${idea.id}`, x: x + 16, y: y + 16, width: 158, height: 72, text: idea.text, fontSize: 20, strokeColor: "#171a2c" }
      ];
    });
    const generated = convertToExcalidrawElements(skeletons as any);
    apiRef.current.updateScene({ elements: [...existing, ...generated] });
    setIdeas((current) => current.filter((idea) => !selected.some((item) => item.id === idea.id)));
  }

  if (!secrets) return <MissingSecrets />;
  if (!joined) return <LobbyGate name={name} setName={setName} join={join} status={status} error={error} />;

  const activeSession = session ?? createSession("Waiting for the facilitator to open this decision room…");
  const canEdit = role !== "viewer" && activeSession.phase !== "closed";

  return (
    <main className="room-shell">
      <header className="room-header">
        <Brand compact />
        <div className="room-question" title={activeSession.decision.question}>
          <span className="room-question__mark" aria-hidden="true" />
          <strong>{activeSession.decision.question}</strong>
        </div>
        <Connection status={status} queued={queued} />
        <div className="presence" aria-label={`${Object.keys(presence).length} participants`}>
          {Object.values(presence).slice(0, 4).map((person) => (
            <span key={person.clientId} title={person.name} style={{ "--avatar": person.color } as React.CSSProperties}>{initials(person.name)}</span>
          ))}
          {Object.keys(presence).length > 4 && <span className="presence__more">+{Object.keys(presence).length - 4}</span>}
        </div>
        <span className={`role-chip role-chip--${role}`}>{role === "facilitator" ? <ShieldCheck size={15} /> : role === "editor" ? <UsersRound size={15} /> : <Eye size={15} />}{role}</span>
        <button className={`icon-button structured-toggle ${structuredOpen ? "is-active" : ""}`} onClick={() => setStructuredOpen((open) => !open)} aria-label={structuredOpen ? "Show visual canvas" : "Show structured board view"} aria-pressed={structuredOpen}>
          <ListTree size={20} />
        </button>
        <button className="icon-button drawer-toggle" onClick={() => setDrawerOpen((open) => !open)} aria-label={drawerOpen ? "Hide session panel" : "Show session panel"}>
          {drawerOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      <PhaseBar session={activeSession} role={role} onAdvance={() => { const next = nextPhase(activeSession.phase); if (next) void setPhase(next); }} />

      <div className={`room-workspace ${drawerOpen ? "room-workspace--drawer" : ""}`}>
        <section className={`canvas-wrap ${structuredOpen ? "canvas-wrap--structured" : ""}`} aria-label={structuredOpen ? "Structured shared whiteboard" : "Shared whiteboard canvas"}>
          {activeSession.phase === "private-input" && <div className="canvas-private-veil"><LockKeyhole size={22} /><span>Shared canvas paused</span><small>Your ideas stay in the private tray.</small></div>}
          <div className="canvas-engine" aria-hidden={structuredOpen}>
            <Excalidraw
              excalidrawAPI={(api) => { apiRef.current = api; }}
              onChange={onSceneChange}
              viewModeEnabled={!canEdit || activeSession.phase === "private-input"}
              theme="light"
              name="Impeccable Board"
              UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false } }}
            />
          </div>
          {structuredOpen && <StructuredBoard elements={sceneElements} api={apiRef.current} readOnly={!canEdit || activeSession.phase === "private-input"} phase={activeSession.phase} voteCount={activeSession.recipe?.voteCount ?? 3} />}
          <div className="canvas-register canvas-register--top" aria-hidden="true" />
          <div className="canvas-register canvas-register--bottom" aria-hidden="true" />
        </section>

        {drawerOpen && (
          <OutcomeDrawer
            roomId={roomId}
            roomKey={secrets.key}
            capability={secrets.capability}
            clientId={clientId.current}
            role={role}
            session={activeSession}
            ideas={ideas}
            setIdeas={setIdeas}
            revealIdeas={revealIdeas}
            api={apiRef.current}
            elements={sceneElements}
            send={send}
            updateSession={updateSession}
            recordLocalVote={recordLocalVote}
            setPhase={setPhase}
          />
        )}
      </div>
      {error && <div className="error-toast" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
      <p className="sr-only" aria-live="polite">Session phase: {activeSession.phase}. Connection: {status}. {remoteNotice}</p>
    </main>
  );
}

function LobbyGate({ name, setName, join, status, error }: { name: string; setName: (name: string) => void; join: (event: React.FormEvent) => void; status: string; error: string }) {
  return (
    <main className="lobby-gate">
      <div className="lobby-gate__brand"><Brand /></div>
      <section className="lobby-ticket">
        <div className="lobby-ticket__signal"><Radio size={48} strokeWidth={1.5} /><i /><i /><i /></div>
        <h1>You have a place in this room.</h1>
        <p>Your name and cursor color exist only inside this encrypted session.</p>
        <form onSubmit={join}>
          <label htmlFor="display-name">What should the team call you?</label>
          <input id="display-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" maxLength={40} autoFocus />
          <button className="button button--primary button--wide" disabled={status !== "online"}>Enter the room <ArrowRight size={19} /></button>
          {status !== "online" && <span className="join-status"><Signal size={16} /> Opening encrypted channel…</span>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
        <div className="lobby-steps" aria-label="Session phases">{phases.map((phase, index) => <span key={phase.id}><b>{index + 1}</b>{phase.short}</span>)}</div>
      </section>
    </main>
  );
}

function MissingSecrets() {
  return (
    <main className="missing-room">
      <LockKeyhole size={42} /><h1>This link is incomplete.</h1>
      <p>The room key and capability must remain after the <code>#</code> in your invitation link.</p>
      <a className="button button--primary" href="/">Create a new room</a>
    </main>
  );
}

function Connection({ status, queued }: { status: string; queued: number }) {
  return <span className={`connection connection--${status}`}>{status === "online" ? <Wifi size={16} /> : <WifiOff size={16} />}{status === "online" ? "Encrypted" : queued ? `Offline · ${queued} queued` : status}</span>;
}

function PhaseBar({ session, role, onAdvance }: { session: SessionState; role: RoomRole; onAdvance: () => void }) {
  const activeIndex = session.phase === "lobby" ? -1 : session.phase === "closed" ? phases.length : phases.findIndex((phase) => phase.id === session.phase);
  return (
    <nav className="phase-bar" aria-label="Session progress">
      <ol>
        {phases.map((phase, index) => (
          <li key={phase.id} className={index === activeIndex ? "is-active" : index < activeIndex ? "is-complete" : ""} aria-current={index === activeIndex ? "step" : undefined}>
            <span>{index < activeIndex ? <Check size={15} /> : index + 1}</span><strong>{phase.short}</strong>
          </li>
        ))}
      </ol>
      {session.phase !== "closed" && role === "facilitator" && (
        <button className="advance-button" onClick={onAdvance}>{session.phase === "lobby" ? "Start session" : session.phase === "commit" ? "Finalize" : "Next phase"}<ArrowRight size={17} /></button>
      )}
      {session.phase === "closed" && <span className="final-chip"><Check size={16} /> Decision finalized</span>}
    </nav>
  );
}

interface DrawerProps {
  roomId: string;
  roomKey: string;
  capability: string;
  clientId: string;
  role: RoomRole;
  session: SessionState;
  ideas: PrivateIdea[];
  setIdeas: React.Dispatch<React.SetStateAction<PrivateIdea[]>>;
  revealIdeas: (ideas: PrivateIdea[]) => Promise<void>;
  api: any;
  elements: any[];
  send: (channel: "scene" | "session" | "control" | "presence", payload: unknown) => Promise<void>;
  updateSession: (session: SessionState) => void;
  recordLocalVote: (selections: string[]) => void;
  setPhase: (phase: SessionPhase) => Promise<void>;
}

function OutcomeDrawer(props: DrawerProps) {
  const { session } = props;
  return (
    <aside className={`outcome-drawer phase-${session.phase}`} aria-label="Session panel">
      <div className="drawer-heading">
        <h2>{phaseTitle(session.phase)}</h2>
        <p>{session.recipe && session.phase !== "lobby" && session.phase !== "closed" ? session.recipe.phaseGuidance[session.phase] : phaseDescription(session.phase)}</p>
      </div>
      {session.phase === "lobby" && <LobbyPanel role={props.role} />}
      {session.phase === "private-input" && <PrivatePanel ideas={props.ideas} setIdeas={props.setIdeas} />}
      {session.phase === "reveal" && <RevealPanel ideas={props.ideas} reveal={props.revealIdeas} />}
      {session.phase === "cluster" && <ClusterPanel />}
      {session.phase === "vote" && <VotePanel {...props} />}
      {(session.phase === "commit" || session.phase === "closed") && <CommitPanel {...props} />}
      <AttachmentsPanel roomId={props.roomId} roomKey={props.roomKey} capability={props.capability} role={props.role} session={props.session} updateSession={props.updateSession} />
    </aside>
  );
}

function LobbyPanel({ role }: { role: RoomRole }) {
  return <div className="drawer-body lobby-panel"><div className="privacy-seal"><LockKeyhole size={24} /><strong>The server cannot read this room.</strong><span>Content is encrypted before it leaves each browser.</span></div><p>{role === "facilitator" ? "When everyone is here, start the first private thinking pass from the phase bar." : "The facilitator will begin when everyone is ready."}</p></div>;
}

function PrivatePanel({ ideas, setIdeas }: { ideas: PrivateIdea[]; setIdeas: React.Dispatch<React.SetStateAction<PrivateIdea[]>> }) {
  const [draft, setDraft] = useState("");
  function add() {
    if (!draft.trim()) return;
    setIdeas((current) => [...current, { id: crypto.randomUUID(), text: draft.trim() }]);
    setDraft("");
  }
  return (
    <div className="drawer-body">
      <div className="local-only"><EyeOff size={17} /><span>Only on this device</span></div>
      <div className="idea-composer">
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") add(); }} placeholder="One thought at a time…" maxLength={280} rows={4} />
        <button className="button button--ink" onClick={add} disabled={!draft.trim()}><Plus size={18} /> Add private idea</button>
      </div>
      <div className="private-ideas">
        {ideas.length === 0 && <p className="empty-copy">Your ideas will stack here. Nothing is shared until you choose reveal.</p>}
        {ideas.map((idea, index) => <div className="private-idea" key={idea.id}><span>{index + 1}</span><p>{idea.text}</p><button onClick={() => setIdeas((current) => current.filter((item) => item.id !== idea.id))} aria-label="Delete idea"><Trash2 size={15} /></button></div>)}
      </div>
    </div>
  );
}

function RevealPanel({ ideas, reveal }: { ideas: PrivateIdea[]; reveal: (ideas: PrivateIdea[]) => Promise<void> }) {
  const [selected, setSelected] = useState<string[]>([]);
  const chosen = ideas.filter((idea) => selected.includes(idea.id));
  return (
    <div className="drawer-body">
      <div className="boundary-note"><Eye size={18} /><p><strong>Reveal is permanent.</strong> Selected ideas will enter the shared encrypted canvas.</p></div>
      {ideas.length === 0 ? <p className="empty-copy">You have no private ideas waiting. You can still help cluster what others reveal.</p> : (
        <div className="reveal-list">
          {ideas.map((idea) => <label key={idea.id}><input type="checkbox" checked={selected.includes(idea.id)} onChange={() => setSelected((current) => current.includes(idea.id) ? current.filter((id) => id !== idea.id) : [...current, idea.id])} /><span>{idea.text}</span></label>)}
          <button className="button button--signal button--wide" disabled={!chosen.length} onClick={() => { void reveal(chosen); setSelected([]); }}>Reveal {chosen.length || "selected"} <ArrowRight size={18} /></button>
        </div>
      )}
    </div>
  );
}

function ClusterPanel() {
  return <div className="drawer-body cluster-help"><p>Move related notes together. Draw a frame around each group and give the pattern a plain-language name.</p><ul><li><span /> Look for repeated needs</li><li><span /> Keep disagreement visible</li><li><span /> Name the idea, not the people</li></ul><div className="cluster-tip"><strong>Tip</strong><span>Hold Shift to select several notes, then drag them as one group.</span></div></div>;
}

function VotePanel({ clientId, session, api, elements, send, recordLocalVote }: DrawerProps) {
  const [selected, setSelected] = useState<string[]>(session.submittedVotes[clientId] ?? []);
  const submitted = Boolean(session.submittedVotes[clientId]);
  const voteCount = session.recipe?.voteCount ?? 3;
  function captureSelection() {
    const ids = Object.keys(api?.getAppState().selectedElementIds ?? {});
    setSelected(ids.slice(0, voteCount));
  }
  async function submit() {
    recordLocalVote(selected);
    await send("session", { type: "vote", clientId, selections: selected });
  }
  return (
    <div className="drawer-body vote-panel">
      <div className="vote-counter"><strong>{selected.length}</strong><span>of {voteCount} votes placed</span></div>
      <p>Select up to {voteCount} objects on the canvas, then add that selection to your ballot.</p>
      <button className="button button--ink button--wide" onClick={captureSelection} disabled={submitted}>Use current selection</button>
      <div className="ballot">
        {selected.map((id) => <div key={id}><span className="vote-dot" /><span>{elementLabel(elements.find((element) => element.id === id), elements)}</span><button onClick={() => setSelected((current) => current.filter((item) => item !== id))} disabled={submitted}><X size={15} /></button></div>)}
        {!selected.length && <span className="empty-copy">Your ballot is empty.</span>}
      </div>
      <button className="button button--signal button--wide" onClick={() => void submit()} disabled={!selected.length || submitted}>{submitted ? <><Check size={18} /> Ballot submitted</> : "Submit private ballot"}</button>
      <small>{Object.keys(session.submittedVotes).length} ballots submitted. Results appear when voting closes.</small>
    </div>
  );
}

function CommitPanel({ roomId, role, session, elements, api, updateSession, setPhase }: DrawerProps) {
  const decision = session.decision;
  const editable = role !== "viewer" && session.phase !== "closed";
  const decisionField = recipeField(session.recipe, "decision");
  const rationaleField = recipeField(session.recipe, "rationale");
  const dissentField = recipeField(session.recipe, "dissent");
  const actionsField = recipeField(session.recipe, "actions");
  function update(field: keyof typeof decision, value: unknown) {
    updateSession({ ...session, decision: { ...decision, [field]: value } });
  }
  function addAction() {
    const action: ActionItem = { id: crypto.randomUUID(), description: "", owner: "", dueDate: "", status: "open", sourceElementIds: [] };
    update("actions", [...decision.actions, action]);
  }
  function updateAction(id: string, field: keyof ActionItem, value: string | string[]) {
    update("actions", decision.actions.map((action) => action.id === id ? { ...action, [field]: value } : action));
  }
  const requiredComplete = [decisionField, rationaleField, dissentField].every((field) => !field.required || String(decision[field.id]).trim());
  return (
    <div className="drawer-body commit-panel">
      {session.votesRevealed && Object.keys(decision.voteSummary).length > 0 && <VoteResults summary={decision.voteSummary} elements={elements} />}
      <label>{decisionField.label}{decisionField.required && <span aria-label="required"> *</span>}<textarea value={decision.decision} onChange={(event) => update("decision", event.target.value)} disabled={!editable} placeholder={decisionField.placeholder} rows={3} /></label>
      <label>{rationaleField.label}{rationaleField.required && <span aria-label="required"> *</span>}<textarea value={decision.rationale} onChange={(event) => update("rationale", event.target.value)} disabled={!editable} placeholder={rationaleField.placeholder} rows={3} /></label>
      <label>{dissentField.label}{dissentField.required && <span aria-label="required"> *</span>}<textarea value={decision.dissent} onChange={(event) => update("dissent", event.target.value)} disabled={!editable} placeholder={dissentField.placeholder} rows={2} /></label>
      <div className="actions-heading"><strong>{actionsField.label}</strong>{editable && <button onClick={addAction}><Plus size={16} /> Add</button>}</div>
      <div className="action-list">
        {decision.actions.map((action) => <div className="action-row" key={action.id}><input aria-label="Action description" value={action.description} onChange={(event) => updateAction(action.id, "description", event.target.value)} disabled={!editable} placeholder={actionsField.placeholder} /><input aria-label="Action owner" value={action.owner} onChange={(event) => updateAction(action.id, "owner", event.target.value)} disabled={!editable} placeholder="Owner" /><input aria-label="Due date" type="date" value={action.dueDate} onChange={(event) => updateAction(action.id, "dueDate", event.target.value)} disabled={!editable} /><button className="action-link" type="button" disabled={!editable} onClick={() => updateAction(action.id, "sourceElementIds", Object.keys(api?.getAppState().selectedElementIds ?? {}))}><Link2 size={14} /> {action.sourceElementIds.length ? `${action.sourceElementIds.length} linked` : "Link selection"}</button></div>)}
      </div>
      {role === "facilitator" && session.phase === "commit" && <button className="button button--signal button--wide" onClick={() => void setPhase("closed")} disabled={!requiredComplete}><LockKeyhole size={18} /> Finalize decision</button>}
      {session.phase === "closed" && <ExportActions roomId={roomId} session={session} elements={elements} />}
    </div>
  );
}

function VoteResults({ summary, elements }: { summary: Record<string, number>; elements: any[] }) {
  const results = Object.entries(summary).sort((a, b) => b[1] - a[1]);
  return <section className="vote-results"><h3>Voting signal</h3>{results.map(([id, count], index) => <div key={id}><span className={`result-rank result-rank--${index + 1}`}>{index + 1}</span><strong>{elementLabel(elements.find((element) => element.id === id), elements)}</strong><b>{count}</b></div>)}</section>;
}

function ExportActions({ roomId, session, elements }: { roomId: string; session: SessionState; elements: any[] }) {
  const bundle = exportBundle(roomId, session, elements);
  function download(name: string, blob: Blob) { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  async function image(kind: "png" | "svg") {
    const appState = { exportWithDarkMode: false, exportBackground: true } as any;
    if (kind === "png") download("impeccable-board.png", await exportToBlob({ elements, appState, files: null, mimeType: "image/png" }));
    else download("impeccable-board.svg", new Blob([(await exportToSvg({ elements, appState, files: null })).outerHTML], { type: "image/svg+xml" }));
  }
  return (
    <section className="exports"><h3>Take the outcome with you.</h3><div>
      <button onClick={() => download("decision.json", new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }))}><FileJson size={18} /> JSON</button>
      <button onClick={() => download("decision.md", new Blob([decisionMarkdown(session)], { type: "text/markdown" }))}><FileText size={18} /> Markdown</button>
      <button onClick={() => download("github-issues.json", new Blob([JSON.stringify(githubIssueBundle(roomId, session), null, 2)], { type: "application/json" }))}><Github size={18} /> GitHub issues</button>
      <button onClick={() => download("linear-actions.md", new Blob([linearMarkdown(session)], { type: "text/markdown" }))}><FileText size={18} /> Linear Markdown</button>
      <button onClick={() => download("board.excalidraw", new Blob([JSON.stringify(excalidrawExportDocument(session, elements, location.origin), null, 2)], { type: "application/json" }))}><Download size={18} /> Excalidraw</button>
      <button onClick={() => void image("png")}><Download size={18} /> PNG</button>
      <button onClick={() => void image("svg")}><Download size={18} /> SVG</button>
    </div>{session.decision.actions.length > 0 && <details className="issue-handoffs"><summary>Copy individual action issues</summary>{session.decision.actions.map((action) => { const issue = actionIssue(action, session); return <div key={action.id}><span>{issue.title}</span><button onClick={() => void navigator.clipboard.writeText(issue.body)}><Copy size={14} /> Copy body</button></div>; })}</details>}</section>
  );
}

function phaseTitle(phase: SessionPhase): string { return ({ lobby: "Gather the room", "private-input": "Make space to think", reveal: "Choose what becomes shared", cluster: "Turn signals into patterns", vote: "Place your signal", commit: "Write the outcome", closed: "Decision captured" })[phase]; }
function phaseDescription(phase: SessionPhase): string { return ({ lobby: "Start only when the people and the question are ready.", "private-input": "Write without watching anyone else. These ideas never leave this device.", reveal: "Publish deliberately. Unrevealed ideas remain yours alone.", cluster: "Move, name, connect and preserve the disagreements.", vote: "Select the ideas that best answer the room's question.", commit: "A decision without a reason disappears. Record both.", closed: "The board is now read-only and ready to export." })[phase]; }
function hash(value: string): number { return [...value].reduce((total, char) => ((total << 5) - total) + char.charCodeAt(0), 0); }
function initials(value: string): string { return value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(); }
function elementLabel(element?: any, elements: any[] = []): string { if (!element) return "Canvas object"; if (element.type === "text") return element.text?.slice(0, 48) || "Text"; if (element.type === "rectangle" && String(element.id).startsWith("note-")) { const text = elements.find((candidate) => candidate.id === `text-${String(element.id).slice(5)}`); return text?.text?.slice(0, 48) || "Note"; } if (element.type === "frame") return element.name?.slice(0, 48) || "Cluster"; return `${element.type?.[0]?.toUpperCase() ?? ""}${element.type?.slice(1) ?? "Canvas object"}`; }
