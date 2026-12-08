import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Command as CommandIcon, Eye, ListTree, LockKeyhole, NotebookPen, PanelRightClose, PanelRightOpen, ShieldCheck, Signal, UsersRound, Wifi, WifiOff, X } from "lucide-react";
import { Excalidraw, convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { PresenceMessage, PresenceState, ReactionKind, RoomRole, SceneFileMessage, SessionPhase, SessionState } from "../../shared/protocol";
import { downloadDecryptedBytes, uploadEncryptedBytes } from "../lib/attachments";
import { bytesToDataUrl, dataUrlToBytes, unseenFiles, type BoardFile } from "../lib/boardFiles";
import { parseRoomSecrets } from "../lib/crypto";
import { isPresenceMessage, isPresenceState, mustRepickColor, pickColor, pruneSilent } from "../lib/presence";
import { LatestThrottle, PatchBatcher } from "../lib/sceneSync";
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
import { RemoteCursors, type CursorTarget } from "./room/RemoteCursors";
import { SparkCard } from "./room/SparkCard";
import { SprintTimer } from "./room/SprintTimer";
import { drawingTools, ToolDock } from "./room/ToolDock";
import { ViewStore } from "./room/viewStore";

interface ScenePatch { type: "scene-patch"; elements: any[] }
type SessionMessage = { type: "session-state"; state: SessionState };

/** Board changes go out at most this often (the server allows 30 stored events a second). */
const SCENE_INTERVAL_MS = 80;
/** Pointer positions go out at most this often; the receiving side glides between them. */
const CURSOR_INTERVAL_MS = 66;
/** Everyone re-announces this often, and is dropped from the room after missing a few. */
const HEARTBEAT_MS = 15_000;
const SILENT_AFTER_MS = 50_000;
/** Errors fade out on their own instead of covering the board for the rest of the session. */
const TOAST_MS = 6000;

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
  const presenceRef = useRef<Record<string, PresenceState>>({});
  const lastSeen = useRef(new Map<string, number>());
  const cursorTargets = useRef(new Map<string, CursorTarget | null>());
  /** Image data by Excalidraw file id, kept here too so it survives until the canvas mounts. */
  const filesRef = useRef<Record<string, BoardFile>>({});
  /** File ids this client already has or is already fetching/sharing: never upload those again. */
  const filesSeen = useRef(new Set<string>());
  const pendingRemote = useRef(new Map<string, any>());
  const applyScheduled = useRef(false);
  const roleRef = useRef<RoomRole>("viewer");
  roleRef.current = role;

  const send = useCallback(async (channel: "scene" | "session" | "control" | "presence", payload: unknown) => {
    await socketRef.current?.send(channel, payload);
  }, []);

  /** Cursors and "I'm here" pings: relayed live, never stored, dropped while offline. */
  const sendEphemeral = useCallback((payload: PresenceState | PresenceMessage) => {
    void socketRef.current?.send("presence", payload, { ephemeral: true });
  }, []);

  const batcher = useMemo(() => new PatchBatcher<any>(
    SCENE_INTERVAL_MS,
    (elements) => void socketRef.current?.send("scene", { type: "scene-patch", elements }),
    () => Boolean(socketRef.current?.isOpen)
  ), []);
  useEffect(() => () => batcher.dispose(), [batcher]);

  const cursorSender = useMemo(() => new LatestThrottle<{ x: number | null; y: number | null; down: boolean }>(
    CURSOR_INTERVAL_MS,
    (cursor) => sendEphemeral({ type: "cursor", clientId: clientId.current, ...cursor })
  ), [sendEphemeral]);
  useEffect(() => () => cursorSender.dispose(), [cursorSender]);

  const replacePresence = useCallback((next: Record<string, PresenceState>) => {
    if (next === presenceRef.current) return;
    presenceRef.current = next;
    setPresence(next);
  }, []);

  /**
   * Remote board changes are merged into whatever the canvas shows at that moment, once per
   * frame. Merging into a copy could lose an edit made locally in between, and repainting
   * for every message makes busy boards stutter.
   */
  const applyRemoteChanges = useCallback(() => {
    applyScheduled.current = false;
    if (!pendingRemote.current.size) return;
    const patch = [...pendingRemote.current.values()];
    pendingRemote.current.clear();
    const api = apiRef.current;
    const base = api ? api.getSceneElementsIncludingDeleted() : elementsRef.current;
    const reconciled = reconcileElements(base, patch);
    for (const element of reconciled) versionsRef.current.set(element.id, `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`);
    elementsRef.current = reconciled;
    setSceneElements(reconciled);
    if (api) {
      applyingRemote.current = true;
      api.updateScene({ elements: reconciled });
      queueMicrotask(() => { applyingRemote.current = false; });
    }
    if (remoteNoticeTimer.current) window.clearTimeout(remoteNoticeTimer.current);
    remoteNoticeTimer.current = window.setTimeout(() => setRemoteNotice(`The board received updates at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`), 650);
  }, []);

  const scheduleRemoteApply = useCallback(() => {
    if (!apiRef.current) return applyRemoteChanges();
    if (applyScheduled.current) return;
    applyScheduled.current = true;
    // rAF pauses in background tabs; the timeout keeps those up to date too.
    requestAnimationFrame(() => { if (applyScheduled.current) applyRemoteChanges(); });
    window.setTimeout(() => { if (applyScheduled.current) applyRemoteChanges(); }, 120);
  }, [applyRemoteChanges]);

  const addBoardFile = useCallback((file: BoardFile) => {
    filesSeen.current.add(file.id);
    filesRef.current[file.id] = file;
    apiRef.current?.addFiles([file]);
  }, []);

  /** Someone else shared an image: fetch the encrypted bytes and give them to the canvas. */
  const receiveBoardFile = useCallback(async (message: SceneFileMessage) => {
    if (!secrets || filesRef.current[message.fileId]) return;
    filesSeen.current.add(message.fileId);
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const bytes = await downloadDecryptedBytes(roomId, secrets.key, secrets.capability, message.attachmentId, message.mimeType);
        addBoardFile({ id: message.fileId, mimeType: message.mimeType, dataURL: bytesToDataUrl(bytes, message.mimeType), created: message.created });
        return;
      } catch (cause) {
        if (attempt === 3) console.warn("[room] could not load a shared image", cause);
        else await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
  }, [addBoardFile, roomId, secrets]);

  /** This client put an image on the canvas: encrypt it, store it, and tell everyone where it is. */
  const shareBoardFile = useCallback(async (file: BoardFile) => {
    if (!secrets) return;
    filesSeen.current.add(file.id);
    filesRef.current[file.id] = file;
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { mimeType, bytes } = dataUrlToBytes(file.dataURL);
        const attachmentId = crypto.randomUUID();
        await uploadEncryptedBytes(roomId, secrets.key, secrets.capability, attachmentId, mimeType, bytes.buffer);
        const message: SceneFileMessage = { type: "scene-file", fileId: file.id, attachmentId, mimeType, created: file.created ?? Date.now() };
        await socketRef.current?.send("scene", message);
        return;
      } catch (cause) {
        lastError = cause;
        // Quota and size errors won't fix themselves; network hiccups usually do.
        const status = (cause as { status?: number }).status;
        if (status && status >= 400 && status < 500 && status !== 429) break;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
    setError(`An image couldn't be shared with the group${lastError instanceof Error && lastError.message ? `: ${lastError.message}` : "."}`);
  }, [roomId, secrets]);

  const announce = useCallback(() => {
    if (myPresenceRef.current) sendEphemeral(myPresenceRef.current);
  }, [sendEphemeral]);

  /** Someone's socket closed. Ask who is still here and drop whoever doesn't answer. */
  const rollCall = useCallback(() => {
    const startedAt = Date.now();
    sendEphemeral({ type: "roll-call", clientId: clientId.current });
    window.setTimeout(() => {
      replacePresence(pruneSilent(presenceRef.current, lastSeen.current, startedAt, clientId.current));
      for (const id of cursorTargets.current.keys()) if (!presenceRef.current[id]) cursorTargets.current.delete(id);
    }, 4000);
  }, [replacePresence, sendEphemeral]);

  const handleEvent = useCallback((event: DecryptedEvent) => {
    if (event.channel === "scene") {
      const message = event.payload as ScenePatch | SceneFileMessage;
      if (message?.type === "scene-file") { void receiveBoardFile(message); return; }
      if (message?.type !== "scene-patch" || !Array.isArray(message.elements)) return;
      for (const element of message.elements) {
        if (!element?.id) continue;
        const queued = pendingRemote.current.get(element.id);
        if (!queued || reconcileElements([queued], [element])[0] === element) pendingRemote.current.set(element.id, element);
      }
      scheduleRemoteApply();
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
      const payload = event.payload;
      const me = myPresenceRef.current;
      if (isPresenceMessage(payload)) {
        if (payload.clientId === clientId.current) return;
        lastSeen.current.set(payload.clientId, Date.now());
        if (payload.type === "cursor") {
          cursorTargets.current.set(payload.clientId, payload.x === null || payload.y === null ? null : { x: payload.x, y: payload.y, down: payload.down, at: Date.now() });
          // A cursor from someone we haven't heard announce themselves: ask them to.
          if (!presenceRef.current[payload.clientId] && me) announce();
        } else if (payload.type === "leave") {
          cursorTargets.current.delete(payload.clientId);
          const { [payload.clientId]: _gone, ...rest } = presenceRef.current;
          replacePresence(rest);
        } else if (payload.type === "roll-call") {
          announce();
        }
        return;
      }
      if (!isPresenceState(payload) || payload.clientId === clientId.current) return;
      lastSeen.current.set(payload.clientId, Date.now());
      const isNew = !presenceRef.current[payload.clientId];
      replacePresence({ ...presenceRef.current, [payload.clientId]: payload });
      if (me && mustRepickColor(me, [payload])) {
        // Same colour as someone who was here first: take a free one and tell everyone.
        const taken = Object.values(presenceRef.current).filter((person) => person.clientId !== me.clientId).map((person) => person.color);
        myPresenceRef.current = { ...me, color: pickColor(me.clientId, taken) };
        replacePresence({ ...presenceRef.current, [me.clientId]: myPresenceRef.current });
        announce();
      } else if (isNew && me) {
        // Presence isn't stored by the server, so greet newcomers so they see who is already here.
        announce();
      }
    }
  }, [announce, receiveBoardFile, replacePresence, scheduleRemoteApply]);

  useEffect(() => () => { if (remoteNoticeTimer.current) window.clearTimeout(remoteNoticeTimer.current); }, []);

  // Errors disappear by themselves; they never stay on screen for the whole session.
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [error]);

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
    let undecryptable = 0;
    const socket = new RoomSocket(
      roomId,
      secrets.key,
      secrets.capability,
      (nextStatus, nextQueued) => {
        setStatus(nextStatus);
        setQueued(nextQueued);
        if (nextStatus === "online") batcher.resume();
      },
      setRole,
      handleEvent,
      (problem) => {
        // The server dropped an update: send the latest copy of what changed again, quietly.
        if (problem.kind === "rate-limited") batcher.replayRecent();
        else if (problem.kind === "undecryptable") {
          undecryptable++;
          console.warn(`[room] ${undecryptable} update(s) could not be decrypted with this link and were skipped.`);
        } else setError(problem.message);
      },
      () => rollCall()
    );
    socketRef.current = socket;
    socket.connect();
    return () => socket.close();
  }, [roomId, secrets, handleEvent, batcher, rollCall]);

  useEffect(() => {
    localStorage.setItem(`impeccable-board:ideas:${roomId}`, JSON.stringify(ideas));
  }, [ideas, roomId]);

  useEffect(() => {
    if (!joined || status !== "online") return;
    const others = Object.values(presenceRef.current).filter((person) => person.clientId !== clientId.current);
    const person: PresenceState = {
      clientId: clientId.current,
      name,
      // Keep our colour across reconnects; otherwise take one nobody here is using.
      color: myPresenceRef.current?.color ?? pickColor(clientId.current, others.map((other) => other.color)),
      ready: true
    };
    myPresenceRef.current = person;
    replacePresence({ ...presenceRef.current, [person.clientId]: person });
    sendEphemeral(person);
  }, [joined, name, replacePresence, sendEphemeral, status]);

  // Heartbeat and clean-up, so people who closed the tab or lost their connection disappear.
  useEffect(() => {
    if (!joined) return;
    const heartbeat = window.setInterval(() => {
      announce();
      const silentSince = Date.now() - SILENT_AFTER_MS;
      replacePresence(pruneSilent(presenceRef.current, lastSeen.current, silentSince, clientId.current));
      for (const id of cursorTargets.current.keys()) if (!presenceRef.current[id]) cursorTargets.current.delete(id);
    }, HEARTBEAT_MS);
    const leave = () => sendEphemeral({ type: "leave", clientId: clientId.current });
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener("pagehide", leave);
    };
  }, [announce, joined, replacePresence, sendEphemeral]);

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
  const onSceneChange = useCallback((elements: readonly any[], appState: any, files?: Record<string, BoardFile>) => {
    viewStore.fromAppState(appState);
    // Images pasted or dropped here exist only in this browser until they are uploaded.
    if (roleRef.current !== "viewer") for (const file of unseenFiles(files, filesSeen.current)) void shareBoardFile(file);
    // Excalidraw calls onChange on every render (pointer moves, app state). Only
    // touch React state when the elements really changed, or the two re-render each other forever.
    const signature = elements.map((element) => `${element.id}:${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`).join("|");
    if (signature === sceneSignatureRef.current) return;
    sceneSignatureRef.current = signature;
    elementsRef.current = [...elements];
    setSceneElements([...elements]);
    if (applyingRemote.current || roleRef.current === "viewer") return;
    const patch = changedElements(versionsRef.current, elements);
    if (patch.length) batcher.add(patch);
  }, [batcher, shareBoardFile, viewStore]);

  const onPointerUpdate = useCallback((payload: { pointer: { x: number; y: number }; button: "down" | "up" }) => {
    cursorSender.push({ x: payload.pointer.x, y: payload.pointer.y, down: payload.button === "down" });
  }, [cursorSender]);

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
        <section ref={canvasRef} className={`canvas-wrap ${structuredOpen ? "canvas-wrap--structured" : ""}`} aria-label={structuredOpen ? "Board as a list" : "Shared brainstorm canvas"}
          onPointerLeave={() => cursorSender.push({ x: null, y: null, down: false })}>
          {activeSession.phase === "private-input" && <div className="canvas-private-veil"><LockKeyhole size={20} /><span>Board paused while everyone thinks solo</span><small>Write your ideas in the notebook on the right →</small></div>}
          <div className="canvas-engine" aria-hidden={structuredOpen}>
            <Excalidraw
              excalidrawAPI={(api) => {
                apiRef.current = api;
                // Images or changes that arrived while the canvas was mounting.
                const files = Object.values(filesRef.current);
                if (files.length) api.addFiles(files as any);
                if (pendingRemote.current.size) scheduleRemoteApply();
              }}
              onChange={onSceneChange}
              onPointerUpdate={onPointerUpdate}
              viewModeEnabled={canvasLocked}
              theme="light"
              name="Brainstorm"
              initialData={{ elements: elementsRef.current, files: filesRef.current as any, appState: { viewBackgroundColor: "transparent", currentItemRoughness: 0, currentItemStrokeColor: inkColor, currentItemFontFamily: 5, currentItemRoundness: "round" } as any }}
              UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, changeViewBackgroundColor: false } }}
            />
          </div>
          {!structuredOpen && (
            <>
              <ToolDock store={viewStore} disabled={canvasLocked} noteColor={noteColor} setNoteColor={setNoteColor} onTool={setTool} onNote={() => placeNote()} templates={templates}
                onTemplate={(id) => void placeTemplate(id)} onSpark={() => shakeSpark()} onLibrary={() => apiRef.current?.toggleSidebar({ name: "default" })} />
              <CanvasOverlay store={viewStore} elements={sceneElements} reactions={reactions} myId={clientId.current}
                canReact={role !== "viewer" && activeSession.phase !== "private-input" && activeSession.phase !== "lobby" && activeSession.phase !== "closed"} onReact={react} />
              <RemoteCursors store={viewStore} targets={cursorTargets} people={Object.values(presence)} myId={clientId.current} />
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
