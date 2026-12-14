import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Command as CommandIcon, Eye, ListTree, LockKeyhole, NotebookPen, PanelRightClose, PanelRightOpen, ShieldCheck, Signal, UsersRound, Wifi, WifiOff, X } from "lucide-react";
import { Excalidraw, convertToExcalidrawElements, exportToBlob, exportToSvg } from "@excalidraw/excalidraw";
import type { BoardPatchMessage, DecisionRecipe, PresentationSection, PresenceMessage, PresenceState, ReactionKind, RoomRole, SceneFileMessage, SessionMode, SessionPhase, SessionState } from "../../shared/protocol";
import { downloadDecryptedBytes, uploadEncryptedBytes } from "../lib/attachments";
import { bytesToDataUrl, dataUrlToBytes, filesFor, unseenFiles, type BoardFile } from "../lib/boardFiles";
import { excalidrawExportDocument, exportBundle, liveElements } from "../lib/exports";
import { parseRoomSecrets } from "../lib/crypto";
import { isPresenceMessage, isPresenceState, mustRepickColor, pickColor, pruneSilent } from "../lib/presence";
import { LatestThrottle, PatchBatcher } from "../lib/sceneSync";
import { highlighterColors, inkColor, noteSkeleton, pairNoteText } from "../lib/notes";
import { applyReaction, isReactionMessage, reactionKinds, type ReactionState } from "../lib/reactions";
import { changedElements, reconcileElements } from "../lib/reconcile";
import { parseRecipe } from "../lib/recipes";
import { createSession, daysUntil, nextPhase, normalizeSession, phases } from "../lib/session";
import { loadSparks, nextSpark, type Spark, type SparkDeck } from "../lib/sparks";
import { fetchTemplate, instantiateTemplate, loadTemplates, type CanvasTemplate, type TemplateId } from "../lib/templates";
import { RoomSocket, type DecryptedEvent } from "../lib/socket";
import {
  allIdeas, applyVote, boardIdeas, boardText, canvasBinding, galleryLayout, IDEA_MARK, isBoardPatch, isStaged, isVote, live, modeForKit, nextNoteSpot, nextSprintPhase,
  presentableBoards, sessionMode, sprintMarkdown, tally, winnerOwner, winnerTitle,
  type BoardOwner, type CanvasBinding, type VoteState
} from "../lib/sprint";
import { Plasma } from "./sprint/Plasma";
import {
  applyClaim, deckLayout, deckSlides, defaultSections, isClaim, isPresentationPhase, MAX_SECTIONS, nextPresentationPhase, nextSlideSpot,
  OUTLINE, OUTLINE_MARK, outlineFrameX, presentationMarkdown, runningOrder, sectionsOf, SLIDE, SLIDE_MARK, type ClaimState
} from "../lib/presentation";
import { setStageLook } from "../lib/plasma";
import { fetchLibrary, INCOMING_LIBRARY_KEY, rememberReturn, savedLibrary, saveLibrary, takeIncomingLibrary, cameBackFromLibrary } from "../lib/library";
import { Curtain, curtainFor, usePhaseCurtain } from "./sprint/Curtain";
import { SprintRoom } from "./sprint/SprintRoom";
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

export function Room({ roomId, memberId }: { roomId: string; memberId: string }) {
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
    try { return JSON.parse(localStorage.getItem(`impeccable-board:ideas:${roomId}:${memberId}`) ?? "[]") as PrivateIdea[]; }
    catch { return []; }
  });
  const [name, setName] = useState(() => localStorage.getItem("impeccable-board:name") ?? "");
  // Back from the library site with "Add to Excalidraw": skip the name page and the greeting.
  const [joined, setJoined] = useState(() => cameBackFromLibrary() && (localStorage.getItem("impeccable-board:name") ?? "").trim().length >= 2);
  // One id per person per notebook, kept across reloads: it owns their private board and their vote.
  const clientId = useRef(memberId);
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

  // Hackathon: everyone's private boards (member id → elements), who owns them, and votes.
  const boardsRef = useRef<Record<string, any[]>>({});
  const ownersRef = useRef<Record<string, BoardOwner>>({});
  const [boardsVersion, setBoardsVersion] = useState(0);
  const boardsBump = useRef(false);
  const ownVersions = useRef(new Map<string, string>());
  const fitWhenFilled = useRef(false);
  const [votes, setVotes] = useState<VoteState>({});
  // Presentation: who presents each part (section id → member id).
  const [claims, setClaims] = useState<ClaimState>({});
  const deckInputs = useRef<{ sections: PresentationSection[]; claims: ClaimState }>({ sections: [], claims: {} });
  const [floaters, setFloaters] = useState<Array<{ id: string; emoji: string; x: number }>>([]);
  // Host only: a past board opened read-only from the archive while the group builds.
  const [archiveOwner, setArchiveOwner] = useState<string | null>(null);
  // Hackathon phase changes play a curtain first; `shownPhase` only moves once it covers the screen.
  const { phase: shownPhase, curtain, play: playCurtain } = usePhaseCurtain(session, isStaged(sessionMode(session)));
  const archiveOpen = Boolean(archiveOwner) && role === "facilitator" && sessionMode(session) === "hackathon"
    && (shownPhase === "develop" || shownPhase === "prototype" || shownPhase === "closed");
  const binding: CanvasBinding = archiveOpen ? "archive" : canvasBinding(sessionMode(session), shownPhase ?? "lobby");
  const bindingRef = useRef<CanvasBinding>(binding);
  bindingRef.current = binding;
  deckInputs.current = { sections: sectionsOf(session), claims };
  const archiveRef = useRef<string | null>(null);
  archiveRef.current = archiveOpen ? archiveOwner : null;
  const spotlightRef = useRef<string | undefined>(undefined);
  spotlightRef.current = session?.spotlight;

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

  const ownBatcher = useMemo(() => new PatchBatcher<any>(
    SCENE_INTERVAL_MS,
    (elements) => {
      const me = myPresenceRef.current;
      const message: BoardPatchMessage = { type: "board-patch", owner: clientId.current, name: me?.name ?? "", color: me?.color ?? "", elements };
      void socketRef.current?.send("scene", message);
    },
    () => Boolean(socketRef.current?.isOpen)
  ), []);
  useEffect(() => () => ownBatcher.dispose(), [ownBatcher]);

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
    // The shared board may be off screen (hackathon brainstorm and discussion): then only keep it up to date.
    const onScreen = Boolean(api) && bindingRef.current === "main";
    const base = onScreen ? api.getSceneElementsIncludingDeleted() : elementsRef.current;
    const reconciled = reconcileElements(base, patch);
    for (const element of reconciled) versionsRef.current.set(element.id, `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`);
    elementsRef.current = reconciled;
    setSceneElements(reconciled);
    if (onScreen) {
      applyingRemote.current = true;
      api.updateScene({ elements: reconciled });
      queueMicrotask(() => { applyingRemote.current = false; });
      if (fitWhenFilled.current && live(reconciled).length) {
        fitWhenFilled.current = false;
        window.setTimeout(() => api.scrollToContent(undefined, { fitToViewport: true, animate: true, viewportZoomFactor: 0.8, maxZoom: 1 }), 50);
      }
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

  /** Re-render whatever lists or shows boards, at most once a frame. */
  const bumpBoards = useCallback(() => {
    if (boardsBump.current) return;
    boardsBump.current = true;
    requestAnimationFrame(() => { boardsBump.current = false; setBoardsVersion((value) => value + 1); });
    window.setTimeout(() => { if (boardsBump.current) { boardsBump.current = false; setBoardsVersion((value) => value + 1); } }, 150);
  }, []);

  /** Puts the board this phase is about on the canvas: your own, everyone's, or the shared one. */
  const showBinding = useCallback((fit: boolean) => {
    const api = apiRef.current;
    if (!api) return;
    const which = bindingRef.current;
    let elements: any[];
    if (which === "own") {
      elements = boardsRef.current[clientId.current] ?? [];
      ownVersions.current = new Map(elements.map((element) => [element.id, `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`]));
    } else if (which === "gallery") {
      elements = galleryLayout(boardsRef.current, presentableBoards(boardsRef.current, ownersRef.current), spotlightRef.current).elements;
    } else if (which === "archive") {
      elements = live(boardsRef.current[archiveRef.current ?? ""] ?? []).map((element) => ({ ...element, locked: true }));
    } else if (which === "deck") {
      elements = deckLayout(boardsRef.current, deckInputs.current.sections, deckInputs.current.claims).elements;
    } else {
      elements = elementsRef.current;
    }
    applyingRemote.current = true;
    sceneSignatureRef.current = "";
    api.updateScene({ elements, appState: { selectedElementIds: {} } });
    queueMicrotask(() => { applyingRemote.current = false; });
    if (fit && which !== "gallery") {
      if (which === "archive" || which === "deck") { if (elements.length) api.scrollToContent(undefined, { fitToViewport: true, animate: true, viewportZoomFactor: 0.8, maxZoom: 1 }); return; }
      if (live(elements).length) api.scrollToContent(undefined, { fitToViewport: true, animate: true, viewportZoomFactor: 0.8, maxZoom: 1 });
      // The shared board may still be on its way (the host just seeded it): fit it when it lands.
      else fitWhenFilled.current = which === "main";
    }
  }, []);

  const receiveBoardPatch = useCallback((message: BoardPatchMessage) => {
    const owner = message.owner;
    ownersRef.current[owner] = { name: String(message.name ?? "").slice(0, 40), color: String(message.color ?? "") };
    const valid = message.elements.filter((element) => element && typeof element.id === "string");
    const merged = reconcileElements(boardsRef.current[owner] ?? [], valid);
    boardsRef.current = { ...boardsRef.current, [owner]: merged };
    bumpBoards();
    const which = bindingRef.current;
    // Your own board, replayed after a reload or edited in another tab.
    if (which === "own" && owner === clientId.current && apiRef.current) {
      const current = apiRef.current.getSceneElementsIncludingDeleted();
      const next = reconcileElements(current, valid);
      for (const element of next) ownVersions.current.set(element.id, `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`);
      applyingRemote.current = true;
      apiRef.current.updateScene({ elements: next });
      queueMicrotask(() => { applyingRemote.current = false; });
    }
    if (which === "gallery" || which === "deck") galleryRefresh.current();
  }, [bumpBoards]);

  const galleryRefresh = useRef<() => void>(() => undefined);
  const focusGallery = useRef<() => void>(() => undefined);
  galleryRefresh.current = () => { if (bindingRef.current === "gallery" || bindingRef.current === "deck") showBinding(false); };

  /** A reaction someone just sent floats up the screen for everyone. */
  const float = useCallback((kind: ReactionKind) => {
    const emoji = reactionKinds.find((item) => item.id === kind)?.emoji;
    if (!emoji) return;
    const id = crypto.randomUUID();
    setFloaters((current) => [...current.slice(-14), { id, emoji, x: 20 + Math.random() * 60 }]);
    window.setTimeout(() => setFloaters((current) => current.filter((item) => item.id !== id)), 2400);
  }, []);

  const handleEvent = useCallback((event: DecryptedEvent) => {
    if (event.channel === "scene") {
      const message = event.payload as ScenePatch | SceneFileMessage;
      if (message?.type === "scene-file") { void receiveBoardFile(message); return; }
      if (isBoardPatch(message)) { receiveBoardPatch(message); return; }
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
        if (message.kind && message.at && Date.now() - message.at < 4000) float(message.kind);
        return;
      }
      if (isVote(event.payload)) {
        const message = event.payload;
        setVotes((current) => applyVote(current, message));
        return;
      }
      if (isClaim(event.payload)) {
        const message = event.payload;
        setClaims((current) => applyClaim(current, message));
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
  }, [announce, receiveBoardFile, receiveBoardPatch, float, replacePresence, scheduleRemoteApply]);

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
        if (nextStatus === "online") { batcher.resume(); ownBatcher.resume(); }
      },
      setRole,
      handleEvent,
      (problem) => {
        // The server dropped an update: send the latest copy of what changed again, quietly.
        if (problem.kind === "rate-limited") { batcher.replayRecent(); ownBatcher.replayRecent(); }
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
  }, [roomId, secrets, handleEvent, batcher, ownBatcher, rollCall]);

  useEffect(() => {
    localStorage.setItem(`impeccable-board:ideas:${roomId}:${memberId}`, JSON.stringify(ideas));
  }, [ideas, roomId, memberId]);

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
    let theme = "";
    let recipe;
    try {
      const parsed = JSON.parse(draft) as { question?: unknown; theme?: unknown; recipe?: unknown };
      if (typeof parsed.question === "string") question = parsed.question;
      if (typeof parsed.theme === "string") theme = parsed.theme.trim().slice(0, 240);
      if (parsed.recipe) recipe = parseRecipe(parsed.recipe);
    } catch {
      // Older drafts stored the question as plain text.
    }
    const mode = modeForKit(recipe);
    const initial: SessionState = {
      ...createSession(question, recipe), mode,
      ...(mode === "hackathon" ? { theme: theme || question } : {}),
      ...(mode === "presentation" ? { talkMinutes: 10, sections: defaultSections() } : {})
    };
    // A plain notebook has no steps: it opens straight onto the shared board.
    if (mode === "notebook") initial.phase = "develop";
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

  /** Opens the shape library; remembers this board's link so libraries.excalidraw.com can send you back. */
  function openLibrary() {
    rememberReturn(roomId, clientId.current);
    apiRef.current?.toggleSidebar({ name: "default" });
  }

  /** A library picked on libraries.excalidraw.com: add it here and open the library panel. */
  async function addIncomingLibrary() {
    const api = apiRef.current;
    if (!api) return;
    const url = takeIncomingLibrary();
    if (!url) return;
    try {
      await api.updateLibrary({ libraryItems: await fetchLibrary(url), merge: true, openLibraryMenu: true, prompt: false } as any);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That library couldn't be added.");
    }
  }
  const addIncomingRef = useRef(addIncomingLibrary);
  addIncomingRef.current = addIncomingLibrary;
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (event.key === INCOMING_LIBRARY_KEY && event.newValue) void addIncomingRef.current(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function draftTitle(): string {
    try { return (JSON.parse(sessionStorage.getItem(`impeccable-board:draft:${roomId}`) ?? "null") as { question?: string } | null)?.question ?? ""; }
    catch { return ""; }
  }

  /** The session's mode; before the host's session exists, the kit they picked on the start page. */
  function roomMode(): SessionMode | null {
    if (session) return sessionMode(session);
    try {
      const draft = JSON.parse(sessionStorage.getItem(`impeccable-board:draft:${roomId}`) ?? "null") as { recipe?: DecisionRecipe } | null;
      return draft?.recipe ? modeForKit(draft.recipe) : null;
    } catch { return null; }
  }
  const stageLook = roomMode() ?? "hackathon";
  useEffect(() => setStageLook(stageLook), [stageLook]);

  function join(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Pick a name with at least two characters.");
    localStorage.setItem("impeccable-board:name", name.trim());
    setName(name.trim());
    setError("");
    // The curtain covers the join screen first, then the next screen appears under it.
    const label = curtainFor("enter", session, name.trim())!;
    // A notebook says whose page it is under the greeting.
    if (roomMode() === "notebook") label.sub = session?.decision.question || draftTitle() || undefined;
    if (isStaged(roomMode())) playCurtain("enter", label, () => setJoined(true));
    else setJoined(true);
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
    const which = bindingRef.current;
    if (which === "gallery" || which === "archive" || which === "deck") return;
    if (which === "own") {
      boardsRef.current = { ...boardsRef.current, [clientId.current]: [...elements] };
      if (myPresenceRef.current) ownersRef.current[clientId.current] = { name: myPresenceRef.current.name, color: myPresenceRef.current.color };
      bumpBoards();
      if (applyingRemote.current || roleRef.current === "viewer") return;
      const patch = changedElements(ownVersions.current, elements);
      if (patch.length) ownBatcher.add(patch);
      return;
    }
    elementsRef.current = [...elements];
    setSceneElements([...elements]);
    if (applyingRemote.current || roleRef.current === "viewer") return;
    const patch = changedElements(versionsRef.current, elements);
    if (patch.length) batcher.add(patch);
  }, [batcher, bumpBoards, ownBatcher, shareBoardFile, viewStore]);

  const onPointerUpdate = useCallback((payload: { pointer: { x: number; y: number }; button: "down" | "up" }) => {
    if (bindingRef.current !== "main") return;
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
    const message = { type: "reaction" as const, clientId: clientId.current, elementId, kind, at: Date.now() };
    setReactions((current) => applyReaction(current, message));
    if (kind) float(kind);
    void send("session", message);
  }

  /** Add generated elements to the scene. Excalidraw's onChange then syncs them to everyone. */
  async function addToScene(skeletons: any[], select = true) {
    const api = apiRef.current;
    if (!api) return [];
    // Labels are wrapped using measured text width, so the handwriting font must be loaded first.
    await document.fonts.load("20px Excalifont").catch(() => undefined);
    const marks = new Map(skeletons.filter((item) => item?.customData).map((item) => [item.id, item.customData]));
    const generated = pairNoteText(convertToExcalidrawElements(skeletons as any, { regenerateIds: false }) as any[])
      .map((element) => marks.has(element.id) ? { ...element, customData: { ...(element.customData ?? {}), ...marks.get(element.id) } } : element);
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

  /* ---------- Hackathon sprint ---------- */

  function goTo(phase: SessionPhase, extra: Partial<SessionState> = {}) {
    if (!session || roleRef.current !== "facilitator") return;
    const next: SessionState = { ...session, phase, phaseStartedAt: Date.now(), timerEndsAt: undefined, ...extra };
    setSession(next);
    void send("control", { type: "session-state", state: next });
  }

  function startSprint(minutes: number) {
    if (session && sessionMode(session) === "presentation") return goTo("research", session.sections?.length ? {} : { sections: defaultSections() });
    // The timer starts after the theme has been revealed.
    goTo("brainstorm", minutes ? { timerEndsAt: Date.now() + minutes * 60_000 + 3500 } : {});
  }

  function advanceSprint() {
    if (!session) return;
    if (sessionMode(session) === "presentation") {
      const next = nextPresentationPhase(session.phase);
      if (!next) return;
      if (next === "outline") void seedOutline().then(() => goTo("outline"));
      else goTo(next);
      return;
    }
    const next = nextSprintPhase(session.phase);
    if (!next) return;
    if (next === "discuss") {
      // Everyone's last strokes are on their way; give them a moment before the boards are laid out.
      goTo("discuss", { spotlight: presentableBoards(boardsRef.current, ownersRef.current)[0] });
    } else goTo(next);
  }

  /* ---------- Class presentation ---------- */

  /** Skeletons → Excalidraw elements, keeping our customData marks. */
  async function buildElements(skeletons: any[]): Promise<any[]> {
    await document.fonts.load("20px Excalifont").catch(() => undefined);
    const marks = new Map(skeletons.filter((item) => item?.customData).map((item) => [item.id, item.customData]));
    return pairNoteText(convertToExcalidrawElements(skeletons as any, { regenerateIds: false }) as any[])
      .map((element) => marks.has(element.id) ? { ...element, customData: { ...(element.customData ?? {}), ...marks.get(element.id) } } : element);
  }

  function outlineFrameSkeleton(section: PresentationSection, index: number) {
    return { type: "frame", id: `outline-${section.id}`, x: outlineFrameX(index), y: 0, width: OUTLINE.width, height: OUTLINE.height, name: `${index + 1}. ${section.title}`, children: [], customData: { [OUTLINE_MARK]: section.id } };
  }

  /**
   * The outline starts as one column (a frame) per part of the talk, with everyone's key points
   * from research laid out underneath, ready to be dragged into the parts they belong to.
   */
  async function seedOutline() {
    if (!session || live(elementsRef.current).length) return;
    const sections = sectionsOf(session);
    const skeletons: any[] = sections.map((section, index) => outlineFrameSkeleton(section, index));
    const order = presentableBoards(boardsRef.current, ownersRef.current);
    let y = OUTLINE.height + 120;
    const owners = { ...ownersRef.current, ...Object.fromEntries(Object.values(presenceRef.current).map((person) => [person.clientId, { name: person.name, color: person.color }])) };
    for (const owner of order) {
      const points = boardIdeas(boardsRef.current[owner]);
      if (!points.length) continue;
      skeletons.push({ type: "text", id: `wall-${owner}`, x: 0, y, text: `${owners[owner]?.name ?? "Someone"}'s research`, fontSize: 24, strokeColor: inkColor });
      points.forEach((point, index) => skeletons.push(noteSkeleton({ id: `wall-${owner}-${index}-${crypto.randomUUID().slice(0, 8)}`, x: (index % 6) * 220, y: y + 44 + Math.floor(index / 6) * 150, text: point.text, fill: point.fill || highlighterColors[0].fill })));
      y += 44 + Math.ceil(points.length / 6) * 150 + 40;
    }
    const seed = await buildElements(skeletons);
    elementsRef.current = seed;
    setSceneElements(seed);
    if (seed.length) batcher.add(seed);
  }

  /** Keeps the outline's columns in step with the storyline (names, order, added and removed parts). */
  async function syncOutlineFrames(sections: PresentationSection[]) {
    const current: any[] = bindingRef.current === "main" && apiRef.current ? apiRef.current.getSceneElementsIncludingDeleted() : elementsRef.current;
    if (!live(current).some((element) => element.customData?.[OUTLINE_MARK])) return;
    const bump = (element: any) => ({ ...element, version: (element.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) });
    const wanted = new Map(sections.map((section, index) => [section.id, { section, index }]));
    const next = current.map((element) => {
      const id = element.customData?.[OUTLINE_MARK];
      if (!id || element.isDeleted) return element;
      const hit = wanted.get(id);
      if (!hit) return bump({ ...element, isDeleted: true });
      const name = `${hit.index + 1}. ${hit.section.title}`;
      return element.name === name ? element : bump({ ...element, name });
    });
    const have = new Set(live(next).map((element) => element.customData?.[OUTLINE_MARK]).filter(Boolean));
    const missing = sections.map((section, index) => ({ section, index })).filter((item) => !have.has(item.section.id));
    const added = missing.length ? await buildElements(missing.map((item) => outlineFrameSkeleton(item.section, item.index))) : [];
    const all = [...next, ...added];
    if (bindingRef.current === "main" && apiRef.current) apiRef.current.updateScene({ elements: all });
    else {
      elementsRef.current = all;
      setSceneElements(all);
      const patch = changedElements(versionsRef.current, all);
      if (patch.length) batcher.add(patch);
    }
  }

  function setSections(sections: PresentationSection[]) {
    if (!session || role !== "facilitator") return;
    updateSession({ ...session, sections });
    void syncOutlineFrames(sections);
  }

  function renameSection(id: string, title: string) {
    setSections(sectionsOf(session).map((section) => section.id === id ? { ...section, title: title.slice(0, 60) } : section));
  }

  function addSection() {
    const sections = sectionsOf(session);
    if (sections.length >= MAX_SECTIONS) return;
    const fresh = { id: `section-${crypto.randomUUID()}`, title: `Part ${sections.length - 1}` };
    // New parts go before the conclusion.
    const at = sections.length > 1 ? sections.length - 1 : sections.length;
    setSections([...sections.slice(0, at), fresh, ...sections.slice(at)]);
  }

  function removeSection(id: string) {
    const sections = sectionsOf(session);
    if (sections.length <= 1) return;
    setSections(sections.filter((section) => section.id !== id));
  }

  function claim(section: string, take: boolean) {
    if (role === "viewer") return;
    const message = { type: "claim" as const, section, member: clientId.current, claim: take };
    setClaims((current) => applyClaim(current, message));
    void send("session", message);
  }

  function setBrief(patch: Partial<Pick<SessionState, "talkMinutes" | "deadline">>) {
    if (!session || role !== "facilitator") return;
    updateSession({ ...session, ...patch });
  }

  /** A new 16:9 slide (a frame) for one of your parts, on your own board. */
  async function addSlide(section: string) {
    if (!session || bindingRef.current !== "own") return;
    const sections = sectionsOf(session);
    const title = sections.find((item) => item.id === section)?.title ?? "Slide";
    const spot = nextSlideSpot(boardsRef.current[clientId.current], sections, section);
    const generated = await addToScene([{ type: "frame", id: `slide-${crypto.randomUUID()}`, x: spot.x, y: spot.y, width: SLIDE.width, height: SLIDE.height, name: `${title} · ${spot.index}`, children: [], customData: { [SLIDE_MARK]: { section } } }], false);
    const frame = generated.find((element) => element.type === "frame");
    if (frame) apiRef.current?.scrollToContent([frame], { animate: true, fitToViewport: true, viewportZoomFactor: 0.7, maxZoom: 1 });
  }

  function addOption(title: string) {
    if (!session) return;
    updateSession({ ...session, options: [...(session.options ?? []), { id: `option-${crypto.randomUUID()}`, title: title.slice(0, 120) }] });
  }

  function vote(choice: string | null) {
    const message = { type: "vote" as const, voter: clientId.current, choice };
    setVotes((current) => applyVote(current, message));
    void send("session", message);
  }

  /**
   * The host picks the idea to build. The board that idea is on becomes the shared board;
   * a new idea agreed in the vote starts on a blank board. The other boards stay in the archive.
   */
  function choose(choice: string) {
    if (!session) return;
    const owner = winnerOwner(choice);
    if (!live(elementsRef.current).length && owner) {
      const seed = live(boardsRef.current[owner] ?? []).map((element) => ({ ...element, locked: false, version: (element.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) }));
      elementsRef.current = seed;
      setSceneElements(seed);
      if (seed.length) batcher.add(seed);
    }
    goTo("develop", { winner: choice });
  }

  /** Download the shared board, or a write-up of the whole sprint. */
  async function exportSprint(kind: "png" | "svg" | "excalidraw" | "json" | "markdown" | "slides") {
    if (!session) return;
    const api = apiRef.current;
    const presenting = sessionMode(session) === "presentation";
    const elements = presenting ? deckLayout(boardsRef.current, sectionsOf(session), claims).elements.map((element) => ({ ...element, locked: false })) : liveElements(elementsRef.current);
    const files = filesFor(elements, api?.getFiles?.() ?? filesRef.current);
    const slug = (session.decision.question || "hackathon").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "hackathon";
    const save = (name: string, blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    try {
      const appState = { exportWithDarkMode: false, exportBackground: true, viewBackgroundColor: "#fffdf7" } as any;
      if (kind === "slides") {
        // One picture per slide, in presenting order.
        const frames = deckSlides(elements);
        if (!frames.length) return setError("There are no slides yet.");
        for (const [index, frame] of frames.entries()) {
          const blob = await exportToBlob({ elements: elements as any, appState, files: files as any, mimeType: "image/png", exportingFrame: frame as any, exportPadding: 0 } as any);
          save(`${slug}-slide-${String(index + 1).padStart(2, "0")}.png`, blob);
          await new Promise((resolve) => window.setTimeout(resolve, 250));
        }
      } else if (kind === "png") save(`${slug}.png`, await exportToBlob({ elements: elements as any, appState, files: files as any, mimeType: "image/png", exportPadding: 32 }));
      else if (kind === "svg") save(`${slug}.svg`, new Blob([(await exportToSvg({ elements: elements as any, appState, files: files as any, exportPadding: 32 })).outerHTML], { type: "image/svg+xml" }));
      else if (kind === "excalidraw") save(`${slug}.excalidraw`, new Blob([JSON.stringify(excalidrawExportDocument(session, elements, location.origin, files), null, 2)], { type: "application/json" }));
      else if (kind === "json") save(`${slug}.json`, new Blob([JSON.stringify({ ...exportBundle(roomId, session, elements), boards: boardsRef.current, votes: tally(votes) }, null, 2)], { type: "application/json" }));
      else if (presenting) {
        const owners = { ...ownersRef.current, ...Object.fromEntries(Object.values(presenceRef.current).map((person) => [person.clientId, { name: person.name, color: person.color }])) };
        save(`${slug}.md`, new Blob([presentationMarkdown(session, runningOrder(session, claims, owners, boardsRef.current), elements)], { type: "text/markdown" }));
      } else if (sessionMode(session) === "notebook") {
        const lines = boardText(elements);
        save(`${slug}.md`, new Blob([`# ${session.decision.question}\n\n${lines.length ? lines.map((line) => `- ${line}`).join("\n") : "The board has no text."}\n`], { type: "text/markdown" }));
      } else {
        const order = presentableBoards(boardsRef.current, ownersRef.current);
        const owners = { ...ownersRef.current, ...Object.fromEntries(Object.values(presenceRef.current).map((person) => [person.clientId, { name: person.name, color: person.color }])) };
        save(`${slug}.md`, new Blob([sprintMarkdown(session, allIdeas(boardsRef.current, order), owners, tally(votes), winnerTitle(session, boardsRef.current, owners), elements)], { type: "text/markdown" }));
      }
    } catch (cause) {
      setError(cause instanceof Error ? `The export failed: ${cause.message}` : "The export failed.");
    }
  }

  async function addIdea(text: string, fill: string) {
    const spot = nextNoteSpot(boardsRef.current[clientId.current]);
    const generated = await addToScene([{ ...noteSkeleton({ id: crypto.randomUUID(), x: spot.x, y: spot.y, text, fill }), customData: IDEA_MARK }], false);
    const note = generated.find((element) => !element.containerId);
    if (note) apiRef.current?.scrollToContent([note], { animate: true, fitToViewport: false });
  }

  function removeIdea(id: string) {
    const api = apiRef.current;
    if (!api) return;
    const textId = `text-${id.slice(5)}`;
    api.updateScene({
      elements: api.getSceneElementsIncludingDeleted().map((element: any) => element.id === id || element.id === textId || element.containerId === id
        ? { ...element, isDeleted: true, version: (element.version ?? 1) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) }
        : element)
    });
  }

  function focusIdea(id: string) {
    const api = apiRef.current;
    const element = api?.getSceneElements().find((item: any) => item.id === id);
    if (!element) return;
    api.scrollToContent([element], { animate: true, fitToViewport: false });
    api.updateScene({ appState: { selectedElementIds: { [id]: true } } });
  }

  function setTool(tool: string) {
    if (tool === "image") apiRef.current?.setActiveTool({ type: "image", insertOnCanvasDirectly: false });
    else apiRef.current?.setActiveTool({ type: tool });
  }

  // A new phase can show a different board: put it on the canvas.
  const spotlight = session?.spotlight;
  /** Brings the board being discussed into view (also once the canvas is ready, for late joiners). */
  focusGallery.current = () => {
    const api = apiRef.current;
    if (!api || bindingRef.current !== "gallery") return;
    const order = presentableBoards(boardsRef.current, ownersRef.current);
    const target = spotlight && order.includes(spotlight) ? spotlight : undefined;
    const { elements } = galleryLayout(boardsRef.current, order, target);
    const ids = target ? new Set(live(boardsRef.current[target]).map((element) => element.id)) : null;
    const subset = ids ? elements.filter((element) => ids.has(element.id)) : elements;
    if (subset.length) api.scrollToContent(subset, { fitToViewport: true, animate: true, viewportZoomFactor: 0.72, maxZoom: 1.1 });
  };
  useEffect(() => {
    showBinding(binding !== "gallery");
    if (binding !== "gallery") return;
    // Bring the board being discussed into view.
    const timer = window.setTimeout(() => focusGallery.current(), 60);
    return () => window.clearTimeout(timer);
  }, [binding, spotlight, showBinding, joined, archiveOwner]);

  // The deck follows the storyline and who presents what.
  const sectionsKey = sectionsOf(session).map((section) => section.id).join(",");
  useEffect(() => { if (binding === "deck") showBinding(false); }, [binding, claims, sectionsKey, showBinding]);

  // When the brainstorm timer runs out, the host's board moves everyone on to the discussion.
  const timerEndsAt = session?.timerEndsAt;
  const phaseNow = session?.phase;
  useEffect(() => {
    if (role !== "facilitator" || phaseNow !== "brainstorm" || !timerEndsAt || sessionMode(session) !== "hackathon") return;
    const timer = window.setTimeout(() => advanceRef.current(), Math.max(0, timerEndsAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [role, phaseNow, timerEndsAt, session]);
  const advanceRef = useRef(() => undefined as void);
  advanceRef.current = advanceSprint;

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
  if (!joined) {
    // The host's own session isn't written yet: show what they typed on the start page.
    let draftTitle = "";
    let draftMode = "";
    try {
      const draft = JSON.parse(sessionStorage.getItem(`impeccable-board:draft:${roomId}`) ?? "null") as { question?: string; recipe?: { name?: string } } | null;
      draftTitle = draft?.question ?? "";
      draftMode = draft?.recipe?.name ?? "";
    } catch { /* an older plain-text draft */ }
    return (
      <>
        <LobbyGate name={name} setName={setName} join={join} status={status} error={error}
          title={session?.decision.question ?? draftTitle} mode={session?.recipe?.name ?? (draftMode || "Session")} />
        <Curtain key="curtain" curtain={curtain} />
      </>
    );
  }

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
    { id: "library", label: "Open the shape library", group: "Board", run: () => openLibrary() },
    ...(role === "facilitator" && nextPhase(activeSession.phase) ? [{ id: "next", label: `Next step: ${phases.find((phase) => phase.id === nextPhase(activeSession.phase))?.label ?? "Close notebook"}`, group: "Session", run: advance }] : []),
    ...(role === "facilitator" ? [3, 5, 10].map((minutes) => ({ id: `timer-${minutes}`, label: `Start a ${minutes}-minute sprint`, group: "Timer", run: () => updateSession({ ...activeSession, timerEndsAt: Date.now() + minutes * 60_000 }) })) : [])
  ];

  // The host's session is written just after they join: until then, go by what they picked on the start page.
  const mode = session ? sessionMode(session) : roomMode() ?? sessionMode(session);
  // Presentation sessions saved by the classic four-step notebook keep that notebook.
  const sprint = isStaged(mode) && !(mode === "presentation" && session && !isPresentationPhase(session.phase));
  // Your own board is open while you work on it alone: brainstorm, research, build.
  const ownOpen = activeSession.phase === "brainstorm" || activeSession.phase === "research" || activeSession.phase === "build";
  const sprintLocked = role === "viewer" || binding === "gallery" || binding === "archive" || binding === "deck" || activeSession.phase === "lobby" || activeSession.phase === "closed"
    || (binding === "own" && !ownOpen);
  const excalidraw = (
    <Excalidraw
      excalidrawAPI={(api) => {
        apiRef.current = api;
        // Images or changes that arrived while the canvas was mounting.
        const files = Object.values(filesRef.current);
        if (files.length) api.addFiles(files as any);
        if (pendingRemote.current.size) scheduleRemoteApply();
        window.setTimeout(() => showBinding(true), 0);
        window.setTimeout(() => focusGallery.current(), 350);
        window.setTimeout(() => void addIncomingLibrary(), 400);
      }}
      onChange={onSceneChange}
      onLibraryChange={(items) => saveLibrary(items)}
      onPointerUpdate={onPointerUpdate}
      viewModeEnabled={sprint ? sprintLocked : canvasLocked}
      theme="light"
      name="Brainstorm"
      initialData={{ elements: elementsRef.current, files: filesRef.current as any, libraryItems: savedLibrary(), appState: { viewBackgroundColor: "transparent", currentItemRoughness: 0, currentItemStrokeColor: inkColor, currentItemFontFamily: 5, currentItemRoundness: "round" } as any }}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, changeViewBackgroundColor: false } }}
    />
  );

  if (sprint && !session) {
    return (
      <>
        <main className="lobby-stage plasma-stage" aria-busy="true"><Plasma /></main>
        <Curtain key="curtain" curtain={curtain} />
      </>
    );
  }

  if (sprint) {
    return (
      <>
        <SprintRoom
          session={{ ...activeSession, phase: shownPhase ?? activeSession.phase }}
          role={role}
          me={clientId.current}
          people={Object.values(presence)}
          status={status}
          binding={binding}
          store={viewStore}
          canvas={(
            <div ref={canvasRef as React.RefObject<HTMLDivElement>} className="canvas-wrap sprint-grid" onPointerLeave={() => cursorSender.push({ x: null, y: null, down: false })}>
              <div className="canvas-engine">{excalidraw}</div>
            </div>
          )}
          dock={<ToolDock store={viewStore} disabled={sprintLocked} noteColor={noteColor} setNoteColor={setNoteColor} onTool={setTool} onNote={() => placeNote()} templates={templates}
            onTemplate={(id) => void placeTemplate(id)} onSpark={() => shakeSpark()} onLibrary={() => openLibrary()} />}
          cursors={binding === "main" ? <RemoteCursors store={viewStore} targets={cursorTargets} people={Object.values(presence)} myId={clientId.current} /> : null}
          boards={boardsRef.current}
          owners={{ ...ownersRef.current, ...Object.fromEntries(Object.values(presence).map((person) => [person.clientId, { name: person.name, color: person.color }])) }}
          boardsVersion={boardsVersion}
          votes={votes}
          reactions={reactions}
          floaters={floaters}
          onStart={startSprint}
          onAdvance={advanceSprint}
          onTimer={(timerEndsAt) => updateSession({ ...activeSession, timerEndsAt })}
          onSpotlight={(owner) => updateSession({ ...activeSession, spotlight: owner })}
          onVote={vote}
          onAddOption={addOption}
          onChoose={choose}
          archiveOwner={archiveOpen ? archiveOwner : null}
          onArchive={setArchiveOwner}
          onReopen={() => { setArchiveOwner(null); goTo(mode === "presentation" ? "build" : "develop"); }}
          onExport={(kind) => void exportSprint(kind)}
          onAddIdea={(text, fill) => void addIdea(text, fill)}
          onRemoveIdea={removeIdea}
          onFocusIdea={focusIdea}
          onReact={react}
          claims={claims}
          onClaim={claim}
          onBrief={setBrief}
          onSectionRename={renameSection}
          onSectionAdd={addSection}
          onSectionRemove={removeSection}
          onAddSlide={(section) => void addSlide(section)}
          onFocusSlide={focusIdea}
          sceneEmpty={!live(sceneElements).length}
        />
        {spark && sparkDeck && <div className="sprint-spark"><SparkCard spark={spark} kinds={sparkDeck.kinds} onShuffle={() => shakeSpark()} onClose={() => setSpark(null)}
          onPin={sprintLocked ? undefined : () => { placeNote(spark.text, "#ffffff"); setSpark(null); }} /></div>}
        {error && <div className="error-toast" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
        <Curtain key="curtain" curtain={curtain} />
        <p className="sr-only" aria-live="polite">Phase: {activeSession.phase}. Connection: {status}.</p>
      </>
    );
  }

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
            {excalidraw}
          </div>
          {!structuredOpen && (
            <>
              <ToolDock store={viewStore} disabled={canvasLocked} noteColor={noteColor} setNoteColor={setNoteColor} onTool={setTool} onNote={() => placeNote()} templates={templates}
                onTemplate={(id) => void placeTemplate(id)} onSpark={() => shakeSpark()} onLibrary={() => openLibrary()} />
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

function LobbyGate({ name, setName, join, status, error, title, mode }: {
  name: string; setName: (name: string) => void; join: (event: React.FormEvent) => void; status: string; error: string; title: string; mode: string;
}) {
  const words = (title || "Join in").split(/\s+/).filter(Boolean);
  return (
    <main className="join-stage plasma-stage">
      <Plasma />
      <h1 className="stage-title" aria-label={title || "Join in"}>
        {words.map((word, index) => <span className="word-mask" key={`${word}-${index}`}><span style={{ "--i": index } as React.CSSProperties}>{word}</span></span>)}
      </h1>
      <form className="join-pad glass" onSubmit={join} aria-label={mode}>
        <input id="display-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" aria-label="Your name" maxLength={40} autoFocus autoComplete="nickname" />
        <button className="glint" disabled={status !== "online"}>{status === "online" ? "Join" : "Opening…"}<span className="glint__disc" aria-hidden="true"><ArrowRight size={17} /></span></button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
    </main>
  );
}

function MissingSecrets() {
  // Back from libraries.excalidraw.com in a tab that never had this board open.
  if (localStorage.getItem(INCOMING_LIBRARY_KEY)) {
    return (
      <main className="missing-room">
        <LockKeyhole size={42} /><h1>Library on its way.</h1>
        <p>Go back to your board's tab: the library is added there and its panel opens. You can close this tab.</p>
      </main>
    );
  }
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
