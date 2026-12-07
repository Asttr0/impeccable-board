import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Command as CommandIcon, Eye, ListTree, LockKeyhole, NotebookPen, PanelRightClose, PanelRightOpen, ShieldCheck, Signal, UsersRound, Wifi, WifiOff, X } from "lucide-react";
import { Excalidraw, convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { PresenceState, ReactionKind, RoomRole, SessionPhase, SessionState } from "../../shared/protocol";
import { parseRoomSecrets } from "../lib/crypto";
import { highlighterColors, inkColor, noteSkeleton, pairNoteText } from "../lib/notes";
import { applyReaction, isReactionMessage, type ReactionState } from "../lib/reactions";
import { changedElements, reconcileElements } from "../lib/reconcile";
import { parseRecipe } from "../lib/recipes";
import { createSession, daysUntil, nextPhase, normalizeSession, phases } from "../lib/session";
import { loadSparks, nextSpark, type Spark, type SparkDeck } from "../lib/sparks";
import { fetchTemplate, instantiateTemplate, loadTemplates, type CanvasTemplate, type TemplateId } from "../lib/templates";
import { RoomSocket, type DecryptedEvent } from "../lib/socket";
import { Brand } from "./Brand";
import { StructuredBoard } from "./StructuredBoard";
import { CanvasOverlay } from "./room/CanvasOverlay";
import { CommandPalette, type Command } from "./room/CommandPalette";
import { Drawer, type PrivateIdea } from "./room/Panels";
import { SparkCard } from "./room/SparkCard";
import { SprintTimer } from "./room/SprintTimer";
import { drawingTools, ToolDock } from "./room/ToolDock";
import { ViewStore } from "./room/viewStore";

const avatarColors = ["#ff8fab", "#ffd166", "#06d6a0", "#4cc9f0", "#b388eb", "#f4a261", "#2ec4b6", "#e76f51"];

interface ScenePatch { type: "scene-patch"; elements: any[] }
type SessionMessage = { type: "session-state"; state: SessionState };

export function Room({ roomId }: { roomId: string }) {
  const secrets = useMemo(parseRoomSecrets, []);
  const [role, setRole] = useState<RoomRole>("viewer");
  const [status, setStatus] = useState<"connecting" | "online" | "offline">("connecting");
  const [queued, setQueued] = useState(0);
  const [error, setError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [structuredOpen, setStructuredOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [spark, setSpark] = useState<Spark | null>(null);
  const [sparkDeck, setSparkDeck] = useState<SparkDeck | null>(null);
  const [templates, setTemplates] = useState<CanvasTemplate[]>([]);
  const [noteColor, setNoteColor] = useState<string>(highlighterColors[0].fill);
  const [session, setSession] = useState<SessionState | null>(null);
  const [sceneElements, setSceneElements] = useState<any[]>([]);
  const [reactions, setReactions] = useState<ReactionState>({});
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
  const viewStore = useMemo(() => new ViewStore(), []);
  const canvasRef = useRef<HTMLElement>(null);
  const myPresenceRef = useRef<PresenceState | null>(null);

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
      remoteNoticeTimer.current = window.setTimeout(() => setRemoteNotice(`The board received updates at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`), 650);
      queueMicrotask(() => { applyingRemote.current = false; });
      return;
    }
    if (event.channel === "session" || event.channel === "control") {
      if (isReactionMessage(event.payload)) {
        const message = event.payload;
        setReactions((current) => applyReaction(current, message));
        return;
      }
      const message = event.payload as SessionMessage;
      if (message?.type === "session-state") setSession(normalizeSession(message.state));
      return;
    }
    if (event.channel === "presence") {
      const person = event.payload as PresenceState;
      if (!person?.clientId) return;
      setPresence((current) => {
        // Presence isn't stored by the server, so greet newcomers once so they see who is already here.
        if (!current[person.clientId] && myPresenceRef.current && person.clientId !== myPresenceRef.current.clientId) {
          void socketRef.current?.send("presence", myPresenceRef.current);
        }
        return { ...current, [person.clientId]: person };
      });
    }
  }, []);

  useEffect(() => () => { if (remoteNoticeTimer.current) window.clearTimeout(remoteNoticeTimer.current); }, []);

  // Idea sparks are public prompts served by the Java server; load the deck once.
  useEffect(() => {
    let cancelled = false;
    loadSparks().then((deck) => { if (!cancelled) setSparkDeck(deck); }).catch(() => undefined);
    loadTemplates().then((list) => { if (!cancelled) setTemplates(list); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  function shakeSpark() {
    if (!sparkDeck) return setError("Idea sparks are still loading. Try again in a moment.");
    setSpark((current) => nextSpark(sparkDeck.sparks, current ?? undefined));
  }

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
      color: avatarColors[Math.abs(hash(name)) % avatarColors.length],
      ready: true
    };
    myPresenceRef.current = person;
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
      // Older drafts stored the question as plain text.
    }
    const initial = createSession(question, recipe);
    setSession(initial);
    void send("control", { type: "session-state", state: initial });
    sessionStorage.removeItem(`impeccable-board:draft:${roomId}`);
  }, [joined, role, roomId, send, session]);

  // The dot grid is CSS on the canvas wrapper; keep it lined up with the canvas as it pans and zooms.
  useEffect(() => viewStore.subscribe(() => {
    const node = canvasRef.current;
    if (!node) return;
    const { scrollX, scrollY, zoom } = viewStore.get();
    node.style.setProperty("--grid-size", `${24 * zoom}px`);
    node.style.setProperty("--grid-x", `${scrollX * zoom}px`);
    node.style.setProperty("--grid-y", `${scrollY * zoom}px`);
  }), [viewStore, joined]);

  function join(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Pick a name with at least two characters.");
    localStorage.setItem("impeccable-board:name", name.trim());
    setName(name.trim());
    setJoined(true);
    setError("");
  }

  const sceneSignatureRef = useRef("");
  const onSceneChange = useCallback((elements: readonly any[], appState: any) => {
    viewStore.fromAppState(appState);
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
  }, [role, send, viewStore]);

  async function setPhase(phase: SessionPhase) {
    if (!session || role !== "facilitator") return;
    const next: SessionState = { ...session, phase, phaseStartedAt: Date.now(), timerEndsAt: undefined };
    if (phase === "closed") next.decision = { ...next.decision, finalizedAt: Date.now() };
    setSession(next);
    await send("control", { type: "session-state", state: next });
  }

  function updateSession(next: SessionState) {
    setSession(next);
    void send(role === "facilitator" ? "control" : "session", { type: "session-state", state: next });
  }

  function react(elementId: string, kind: ReactionKind | null) {
    const message = { type: "reaction" as const, clientId: clientId.current, elementId, kind };
    setReactions((current) => applyReaction(current, message));
    void send("session", message);
  }

  /** Add generated elements to the scene. Excalidraw's onChange then syncs them to everyone. */
  async function addToScene(skeletons: any[], select = true) {
    const api = apiRef.current;
    if (!api) return [];
    // Labels are wrapped using measured text width, so the handwriting font must be loaded first.
    await document.fonts.load("20px Excalifont").catch(() => undefined);
    const generated = pairNoteText(convertToExcalidrawElements(skeletons as any, { regenerateIds: false }) as any[]);
    const existing = api.getSceneElementsIncludingDeleted();
    api.updateScene({
      elements: [...existing, ...generated],
      appState: select ? { selectedElementIds: Object.fromEntries(generated.filter((element) => !element.containerId).map((element) => [element.id, true])) } : undefined
    });
    return generated;
  }

  function placeNote(text = "New idea ✏️", fill = noteColor) {
    const { x, y } = viewStore.center();
    const jitter = () => Math.round((Math.random() - 0.5) * 60);
    void addToScene([noteSkeleton({ id: crypto.randomUUID(), x: x - 100 + jitter(), y: y - 65 + jitter(), text, fill })]);
    apiRef.current?.setActiveTool({ type: "selection" });
  }

  async function placeTemplate(id: TemplateId) {
    // Drop the template beside whatever is already on the board so it never covers notes.
    const existing = (apiRef.current?.getSceneElements() ?? []) as any[];
    const center = viewStore.center();
    const x = existing.length ? Math.max(...existing.map((element) => element.x + element.width)) + 160 : center.x - 520;
    const y = existing.length ? Math.min(...existing.map((element) => element.y)) : center.y - 300;
    let skeletons;
    try { skeletons = instantiateTemplate(await fetchTemplate(id), x, y, activeSession.decision.question); }
    catch (cause) { return setError(cause instanceof Error ? cause.message : "That template could not be loaded."); }
    const generated = await addToScene(skeletons, false);
    if (generated.length) apiRef.current?.scrollToContent(generated, { fitToViewport: true, animate: true, viewportZoomFactor: 0.9 });
  }

  async function revealIdeas(selected: PrivateIdea[]) {
    if (!apiRef.current || !selected.length) return;
    const { x, y } = viewStore.center();
    const me = Object.values(presence).find((person) => person.clientId === clientId.current);
    const fill = highlighterColors[Math.abs(hash(me?.name ?? name)) % highlighterColors.length].fill;
    const startX = x - 330 + Math.round(Math.random() * 80);
    const startY = y - 160 + Math.round(Math.random() * 80);
    await addToScene(selected.map((idea, index) => noteSkeleton({ id: idea.id, x: startX + (index % 3) * 220, y: startY + Math.floor(index / 3) * 150, text: idea.text, fill })), false);
    setIdeas((current) => current.filter((idea) => !selected.some((item) => item.id === idea.id)));
  }

  function setTool(tool: string) {
    if (tool === "image") apiRef.current?.setActiveTool({ type: "image", insertOnCanvasDirectly: false });
    else apiRef.current?.setActiveTool({ type: tool });
  }

  // Ctrl/Cmd+K opens our command menu. Capture it before Excalidraw's own link shortcut.
  useEffect(() => {
    if (!joined) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [joined]);

  if (!secrets) return <MissingSecrets />;
  if (!joined) return <LobbyGate name={name} setName={setName} join={join} status={status} error={error} />;

  const activeSession = session ?? createSession("Waiting for the host to open this notebook…");
  const canEdit = role !== "viewer" && activeSession.phase !== "closed";
  const canvasLocked = !canEdit || activeSession.phase === "private-input";
  const people = Object.values(presence).map((person) => person.name).filter(Boolean);
  const days = daysUntil(activeSession.deadline);
  const advance = () => { const next = nextPhase(activeSession.phase); if (next) void setPhase(next); };

  const commands: Command[] = [
    ...(!canvasLocked ? [
      { id: "note", label: "Add a sticky note", group: "Board", run: () => placeNote() },
      ...drawingTools.map((tool) => ({ id: `tool-${tool.id}`, label: `${tool.label} tool`, group: "Tools", hint: tool.key, run: () => setTool(tool.id) })),
      ...templates.map((template) => ({ id: `tpl-${template.id}`, label: `Template: ${template.name}`, group: "Templates", run: () => void placeTemplate(template.id) }))
    ] : []),
    { id: "spark", label: "Give me an idea spark", group: "Brainstorm", run: () => shakeSpark() },
    { id: "fit", label: "Zoom to fit the whole board", group: "View", run: () => apiRef.current?.scrollToContent(undefined, { fitToViewport: true, animate: true }) },
    { id: "drawer", label: drawerOpen ? "Hide the notebook panel" : "Show the notebook panel", group: "View", run: () => setDrawerOpen((open) => !open) },
    { id: "list", label: structuredOpen ? "Back to the canvas" : "Show the board as a list", group: "View", run: () => setStructuredOpen((open) => !open) },
    { id: "library", label: "Open the shape library", group: "Board", run: () => apiRef.current?.toggleSidebar({ name: "default" }) },
    ...(role === "facilitator" && nextPhase(activeSession.phase) ? [{ id: "next", label: `Next step: ${phases.find((phase) => phase.id === nextPhase(activeSession.phase))?.label ?? "Close notebook"}`, group: "Session", run: advance }] : []),
    ...(role === "facilitator" ? [3, 5, 10].map((minutes) => ({ id: `timer-${minutes}`, label: `Start a ${minutes}-minute sprint`, group: "Timer", run: () => updateSession({ ...activeSession, timerEndsAt: Date.now() + minutes * 60_000 }) })) : [])
  ];

  return (
    <main className="room-shell">
      <header className="room-header">
        <Brand compact />
        <div className="room-question" title={activeSession.decision.question}>
          <NotebookPen size={18} aria-hidden="true" />
          <strong>{activeSession.decision.question}</strong>
        </div>
        <SprintTimer endsAt={activeSession.timerEndsAt} canControl={role === "facilitator" && activeSession.phase !== "closed"} onSet={(timerEndsAt) => updateSession({ ...activeSession, timerEndsAt })} />
        {days !== null && <span className={`deadline-chip ${days < 0 ? "is-late" : days <= 3 ? "is-close" : ""}`} title={`Due ${activeSession.deadline}`}>📌 {days < 0 ? `${-days} days late` : days === 0 ? "Due today" : `${days} days left`}</span>}
        <Connection status={status} queued={queued} />
        <div className="presence" aria-label={`${people.length} people here`}>
          {Object.values(presence).slice(0, 5).map((person) => (
            <span key={person.clientId} title={person.name} style={{ "--avatar": person.color } as React.CSSProperties}>{initials(person.name)}</span>
          ))}
          {Object.keys(presence).length > 5 && <span className="presence__more">+{Object.keys(presence).length - 5}</span>}
        </div>
        <span className={`role-chip role-chip--${role}`}>{role === "facilitator" ? <ShieldCheck size={14} /> : role === "editor" ? <UsersRound size={14} /> : <Eye size={14} />}{role === "facilitator" ? "host" : role}</span>
        <button className="icon-button" onClick={() => setPaletteOpen(true)} aria-label="Open command menu (Ctrl+K)" title="Command menu (Ctrl+K)"><CommandIcon size={18} /></button>
        <button className={`icon-button ${structuredOpen ? "is-active" : ""}`} onClick={() => setStructuredOpen((open) => !open)} aria-label={structuredOpen ? "Show canvas" : "Show board as a list"} aria-pressed={structuredOpen} title="List view"><ListTree size={18} /></button>
        <button className="icon-button" onClick={() => setDrawerOpen((open) => !open)} aria-label={drawerOpen ? "Hide notebook panel" : "Show notebook panel"} title="Notebook panel">
          {drawerOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
        </button>
      </header>

      <PhaseTabs session={activeSession} role={role} onAdvance={advance} />

      <div className={`room-workspace ${drawerOpen ? "room-workspace--drawer" : ""}`}>
        <section ref={canvasRef} className={`canvas-wrap ${structuredOpen ? "canvas-wrap--structured" : ""}`} aria-label={structuredOpen ? "Board as a list" : "Shared brainstorm canvas"}>
          {activeSession.phase === "private-input" && <div className="canvas-private-veil"><LockKeyhole size={20} /><span>Board paused while everyone thinks solo</span><small>Write your ideas in the notebook on the right →</small></div>}
          <div className="canvas-engine" aria-hidden={structuredOpen}>
            <Excalidraw
              excalidrawAPI={(api) => { apiRef.current = api; }}
              onChange={onSceneChange}
              viewModeEnabled={canvasLocked}
              theme="light"
              name="Brainstorm"
              initialData={{ elements: elementsRef.current, appState: { viewBackgroundColor: "transparent", currentItemRoughness: 0, currentItemStrokeColor: inkColor, currentItemFontFamily: 5, currentItemRoundness: "round" } as any }}
              UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, changeViewBackgroundColor: false } }}
            />
          </div>
          {!structuredOpen && (
            <>
              <ToolDock store={viewStore} disabled={canvasLocked} noteColor={noteColor} setNoteColor={setNoteColor} onTool={setTool} onNote={() => placeNote()} templates={templates}
                onTemplate={(id) => void placeTemplate(id)} onSpark={() => shakeSpark()} onLibrary={() => apiRef.current?.toggleSidebar({ name: "default" })} />
              <CanvasOverlay store={viewStore} elements={sceneElements} reactions={reactions} myId={clientId.current}
                canReact={role !== "viewer" && activeSession.phase !== "private-input" && activeSession.phase !== "lobby" && activeSession.phase !== "closed"} onReact={react} />
            </>
          )}
          {spark && sparkDeck && <SparkCard spark={spark} kinds={sparkDeck.kinds} onShuffle={() => shakeSpark()} onClose={() => setSpark(null)}
            onPin={activeSession.phase === "private-input" ? () => { setIdeas((current) => [...current, { id: crypto.randomUUID(), text: spark.text }]); setSpark(null); } : canvasLocked ? undefined : () => { placeNote(spark.text, "#ffffff"); setSpark(null); }} />}
          {structuredOpen && <StructuredBoard elements={sceneElements} api={apiRef.current} readOnly={canvasLocked} />}
        </section>

        {drawerOpen && (
          <Drawer
            roomId={roomId}
            roomKey={secrets.key}
            capability={secrets.capability}
            role={role}
            session={activeSession}
            ideas={ideas}
            setIdeas={setIdeas}
            revealIdeas={revealIdeas}
            api={apiRef.current}
            elements={sceneElements}
            reactions={reactions}
            people={people}
            updateSession={updateSession}
            setPhase={setPhase}
            openSpark={() => shakeSpark()}
          />
        )}
      </div>
      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}
      {error && <div className="error-toast" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
      <p className="sr-only" aria-live="polite">Step: {activeSession.phase}. Connection: {status}. {remoteNotice}</p>
    </main>
  );
}

function LobbyGate({ name, setName, join, status, error }: { name: string; setName: (name: string) => void; join: (event: React.FormEvent) => void; status: string; error: string }) {
  return (
    <main className="lobby-gate">
      <div className="lobby-gate__brand"><Brand /></div>
      <section className="lobby-ticket">
        <h1>Pull up a chair ✏️</h1>
        <p>Your name is only visible to your group. Nobody else, not even the server, can read this notebook.</p>
        <form onSubmit={join}>
          <label htmlFor="display-name">What should your group call you?</label>
          <input id="display-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" maxLength={40} autoFocus />
          <button className="button button--primary button--wide" disabled={status !== "online"}>Join the brainstorm <ArrowRight size={19} /></button>
          {status !== "online" && <span className="join-status"><Signal size={16} /> Opening the encrypted notebook…</span>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
        <div className="lobby-steps" aria-label="How it works">{phases.map((phase, index) => <span key={phase.id}><b>{index + 1}</b>{phase.short}</span>)}</div>
      </section>
    </main>
  );
}

function MissingSecrets() {
  return (
    <main className="missing-room">
      <LockKeyhole size={42} /><h1>This link is missing a piece.</h1>
      <p>The notebook key lives after the <code>#</code> in your invite link. Ask whoever shared it to copy the whole thing.</p>
      <a className="button button--primary" href="/">Start a new notebook</a>
    </main>
  );
}

function Connection({ status, queued }: { status: string; queued: number }) {
  return <span className={`connection connection--${status}`} title={status === "online" ? "End-to-end encrypted" : undefined}>{status === "online" ? <Wifi size={15} /> : <WifiOff size={15} />}{status === "online" ? "Live" : queued ? `Offline · ${queued} queued` : status}</span>;
}

function PhaseTabs({ session, role, onAdvance }: { session: SessionState; role: RoomRole; onAdvance: () => void }) {
  const activeIndex = session.phase === "lobby" ? -1 : session.phase === "closed" ? phases.length : phases.findIndex((phase) => phase.id === session.phase);
  return (
    <nav className="phase-tabs" aria-label="Brainstorm steps">
      <ol>
        {phases.map((phase, index) => (
          <li key={phase.id} className={`tab-${index} ${index === activeIndex ? "is-active" : index < activeIndex ? "is-complete" : ""}`} aria-current={index === activeIndex ? "step" : undefined}>
            <span>{index < activeIndex ? <Check size={13} /> : index + 1}</span><strong>{phase.label}</strong>
          </li>
        ))}
      </ol>
      {session.phase !== "closed" && role === "facilitator" && (
        <button className="advance-button" onClick={onAdvance}>{session.phase === "lobby" ? "Start brainstorm" : session.phase === "commit" ? "Close notebook" : "Next step"}<ArrowRight size={16} /></button>
      )}
      {session.phase === "closed" && <span className="final-chip"><Check size={15} /> Plan saved</span>}
    </nav>
  );
}

function hash(value: string): number { return [...value].reduce((total, char) => ((total << 5) - total) + char.charCodeAt(0), 0); }
function initials(value: string): string { return value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(); }
