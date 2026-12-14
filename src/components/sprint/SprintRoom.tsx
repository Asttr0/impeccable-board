import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Archive, BookOpen, ClipboardList, ListTree, Mic, Presentation, ImagePlus, PenLine, StickyNote, UsersRound, ArrowLeft, ArrowRight, Check, Crown, Download, EyeOff, FileCode2, FileJson, FileText, Hammer, Home, Image as ImageIcon, Lightbulb, LockKeyhole, MessagesSquare, Plus, Rocket, Sparkles, Timer, Vote, X, type LucideIcon } from "lucide-react";
import type { PresenceState, ReactionKind, RoomRole, SessionPhase, SessionState } from "../../../shared/protocol";
import { highlighterColors } from "../../lib/notes";
import { reactionCounts, reactionKinds, type ReactionState } from "../../lib/reactions";
import {
  allIdeas, boardIdeas, boardTitle, galleryLayout, leader, presentableBoards, sprintPhases, tally, winnerOwner, winnerTitle,
  type BoardOwner, type CanvasBinding, type GallerySection, type VoteState
} from "../../lib/sprint";
import { useView, type ViewStore } from "../room/viewStore";
import { Plasma } from "./Plasma";
import { Avatar } from "./Avatar";
import { BriefLobby, BuildSide, DeckOverlay, DeckPanel, OutlineSide } from "./PresentationParts";
import { presentationPhases, type ClaimState } from "../../lib/presentation";

export interface SprintRoomProps {
  session: SessionState;
  role: RoomRole;
  me: string;
  people: PresenceState[];
  status: "connecting" | "online" | "offline";
  binding: CanvasBinding;
  store: ViewStore;
  canvas: ReactNode;
  dock: ReactNode;
  cursors: ReactNode;
  boards: Record<string, any[]>;
  owners: Record<string, BoardOwner>;
  /** Changes whenever any board does, so lists and pictures of boards refresh. */
  boardsVersion: number;
  votes: VoteState;
  reactions: ReactionState;
  floaters: Array<{ id: string; emoji: string; x: number }>;
  onStart: (minutes: number) => void;
  onAdvance: () => void;
  onTimer: (endsAt: number | undefined) => void;
  onSpotlight: (owner: string) => void;
  onVote: (choice: string | null) => void;
  onAddOption: (title: string) => void;
  onChoose: (choice: string) => void;
  onAddIdea: (text: string, fill: string) => void;
  onRemoveIdea: (id: string) => void;
  onFocusIdea: (id: string) => void;
  onReact: (elementId: string, kind: ReactionKind | null) => void;
  /** Host only: the past board open read-only, if any. */
  archiveOwner: string | null;
  onArchive: (owner: string | null) => void;
  onReopen: () => void;
  onExport: (kind: ExportKind) => void;
  /** Presentation: who presents each part, and the host's edits to the brief and storyline. */
  claims: ClaimState;
  onClaim: (section: string, claim: boolean) => void;
  onBrief: (patch: Partial<Pick<SessionState, "talkMinutes" | "deadline">>) => void;
  onSectionRename: (id: string, title: string) => void;
  onSectionAdd: () => void;
  onSectionRemove: (id: string) => void;
  onAddSlide: (section: string) => void;
  onFocusSlide: (id: string) => void;
  /** Notebook: nothing on the shared board yet. */
  sceneEmpty?: boolean;
}

export type ExportKind = "png" | "svg" | "excalidraw" | "json" | "markdown" | "slides";

const hostAction: Partial<Record<SessionPhase, string>> = {
  brainstorm: "End brainstorm",
  discuss: "Start voting",
  develop: "Wrap up",
  prototype: "Wrap up"
};

const presentationAction: Partial<Record<SessionPhase, string>> = {
  research: "Start the outline",
  outline: "Start building",
  build: "Wrap up"
};

export function SprintRoom(props: SprintRoomProps) {
  const { session, role, binding } = props;
  const isHost = role === "facilitator";
  const hackathon = session.mode === "hackathon";
  const presentation = session.mode === "presentation";
  const notebook = session.mode === "notebook";
  const phase = session.phase;

  if ((hackathon || presentation) && phase === "lobby") {
    return (
      <main className={`sprint-shell sprint-shell--lobby mode-${session.mode ?? "hackathon"}`}>
        {presentation ? <BriefLobby {...props} /> : <SprintLobby {...props} />}
      </main>
    );
  }

  const order = presentableBoards(props.boards, props.owners);
  const action = !isHost ? undefined : hackathon ? hostAction[phase] : presentation ? presentationAction[phase] : undefined;
  const side = binding === "own" || (presentation && phase === "outline");
  const timed = hackathon ? phase === "brainstorm" || phase === "develop" || phase === "prototype" : presentation && (phase === "research" || phase === "build");
  return (
    <main className={`sprint-shell is-${phase} mode-${session.mode ?? "hackathon"}`}>
      <header className="sprint-bar">
        <span className="sprint-bar__mark" aria-hidden="true"><Sparkles size={16} /></span>
        <strong className="sprint-bar__name" title={session.decision.question}>{session.decision.question}</strong>
        {hackathon && <Stepper phase={phase} />}
        {presentation && <Stepper phase={phase} steps={presentationPhases} />}
        <div className="sprint-bar__end">
          {hackathon && isHost && (phase === "develop" || phase === "prototype" || phase === "closed") && <ArchiveDock {...props} order={order} />}
          {timed && <Countdown endsAt={session.timerEndsAt} canControl={isHost} onSet={props.onTimer} />}
          <Faces people={props.people} status={props.status} />
          {notebook && <ExportMenu onExport={props.onExport} />}
          {phase === "closed" && (
            <a className="glint glint--ink glint--small sprint-home" href="/" title="Back to the start page">
              <span className="sprint-cta__label">Start over</span>
              <span className="glint__disc" aria-hidden="true"><Home size={15} /></span>
            </a>
          )}
          {action && (
            <button className="glint glint--ink glint--small sprint-cta" onClick={props.onAdvance}>
              <span className="sprint-cta__label">{action}</span>
              <span className="glint__disc" aria-hidden="true"><ArrowRight size={15} /></span>
            </button>
          )}
        </div>
      </header>

      <div className={`sprint-stage ${side ? "has-side" : ""}`}>
        <section className="sprint-canvas" aria-label="Board">
          {props.canvas}
          {binding !== "gallery" && phase !== "closed" && props.dock}
          {props.cursors}
          {notebook && props.sceneEmpty && <BlankHint />}
          {hackathon && binding === "own" && session.theme && <div className="theme-tag" key={session.theme}><Sparkles size={15} aria-hidden="true" /><b>{session.theme}</b></div>}
          {presentation && phase !== "closed" && <div className="theme-tag" key="topic"><Presentation size={15} aria-hidden="true" /><b>{session.decision.question}</b></div>}
          {binding === "deck" && <DeckOverlay store={props.store} boards={props.boards} session={session} claims={props.claims} owners={props.owners} />}
          {hackathon && binding === "main" && session.winner && <WinnerTag session={session} boards={props.boards} owners={props.owners} />}
          {hackathon && isHost && props.archiveOwner && <ArchiveBanner {...props} />}
          {binding === "gallery" && <GalleryOverlay store={props.store} boards={props.boards} order={order} owners={props.owners} spotlight={session.spotlight} reactions={props.reactions} isHost={isHost && phase === "discuss"} onPick={props.onSpotlight} />}
          {phase === "discuss" && <DiscussDock {...props} order={order} isHost={isHost} />}
          <div className="floaters" aria-hidden="true">
            {props.floaters.map((item) => <span key={item.id} style={{ left: `${item.x}%` }}>{item.emoji}</span>)}
          </div>
        </section>
        {binding === "own" && !presentation && <IdeaSide {...props} />}
        {presentation && phase === "research" && <IdeaSide {...props} labels={KEY_POINTS} />}
        {presentation && phase === "outline" && <OutlineSide {...props} />}
        {presentation && phase === "build" && <BuildSide {...props} />}
      </div>

      {phase === "vote" && <VoteSheet {...props} order={order} isHost={isHost} />}
      {phase === "closed" && hackathon && binding !== "archive" && <WrapPanel {...props} isHost={isHost} />}
      {phase === "closed" && presentation && <DeckPanel {...props} />}
    </main>
  );
}

/* ---------- Lobby: the session name, who's in, and the host's start ---------- */

function SprintLobby({ session, role, people, status, onStart }: SprintRoomProps) {
  const isHost = role === "facilitator";
  const [minutes, setMinutes] = useState(10);
  const words = session.decision.question.split(/\s+/).filter(Boolean);
  return (
    <section className="lobby-stage plasma-stage">
      <Plasma />
      <h1 className="stage-title" aria-label={session.decision.question}>
        {words.map((word, index) => <span className="word-mask" key={`${word}-${index}`}><span style={{ "--i": index } as React.CSSProperties}>{word}</span></span>)}
      </h1>
      <div className="lobby-seal"><LockKeyhole size={14} aria-hidden="true" /><span>Theme sealed</span></div>
      <ul className="lobby-people" aria-label="Who's here">
        {people.map((person) => (
          <li key={person.clientId} className="glass"><Avatar id={person.clientId} name={person.name} size={34} /><span>{person.name}</span></li>
        ))}
      </ul>
      {isHost ? (
        <div className="lobby-start">
          <div className="timer-pick glass" role="radiogroup" aria-label="Brainstorm timer">
            <Timer size={15} aria-hidden="true" />
            {[0, 5, 10, 15, 20].map((value) => (
              <button key={value} role="radio" aria-checked={minutes === value} className={minutes === value ? "is-on" : ""} onClick={() => setMinutes(value)}>{value ? `${value}m` : "Off"}</button>
            ))}
          </div>
          <button className="glint sprint-go" onClick={() => onStart(minutes)} disabled={status !== "online"}>Reveal the theme<span className="glint__disc" aria-hidden="true"><ArrowRight size={17} /></span></button>
        </div>
      ) : (
        <p className="lobby-wait"><span /><span /><span /> Waiting for the host</p>
      )}
    </section>
  );
}

/* ---------- Header pieces ---------- */

const stepIcons: Partial<Record<SessionPhase, LucideIcon>> = {
  brainstorm: Lightbulb, discuss: MessagesSquare, vote: Vote, develop: Rocket,
  lobby: ClipboardList, research: BookOpen, outline: ListTree, build: Presentation, closed: Mic
};

/** The phases, centred in the top bar: each keeps its own icon and name; the current one moves a little. */
function Stepper({ phase, steps = sprintPhases }: { phase: SessionPhase; steps?: Array<{ id: SessionPhase; label: string }> }) {
  const current = phase === "prototype" ? "develop" : phase;
  const found = steps.findIndex((item) => item.id === current);
  const active = found >= 0 ? found : current === "closed" ? steps.length : 0;
  return (
    <ol className="stepper" aria-label="Phases">
      {steps.map((item, index) => {
        const Icon = stepIcons[item.id] ?? Sparkles;
        const state = index === active ? "is-active" : index < active ? "is-done" : "is-next";
        return (
          <li key={item.id} className={`${state} step--${item.id}`} aria-current={index === active ? "step" : undefined}>
            <span className="stepper__icon">
              <Icon size={18} strokeWidth={2.1} aria-hidden="true" />
              {index < active && <i className="stepper__check" aria-hidden="true"><Check size={9} strokeWidth={4} /></i>}
            </span>
            <b>{item.label}</b>
          </li>
        );
      })}
    </ol>
  );
}

function Faces({ people, status }: { people: PresenceState[]; status: string }) {
  return (
    <div className={`faces faces--${status}`} aria-label={status === "online" ? "Who's here" : status}>
      {people.slice(0, 6).map((person) => (
        <span key={person.clientId} className="face" tabIndex={0}>
          <Avatar id={person.clientId} name={person.name} size={34} />
          <span className="face__tip" role="tooltip">{person.name}</span>
        </span>
      ))}
      {people.length > 6 && (
        <span className="face face--more" tabIndex={0}>
          +{people.length - 6}
          <span className="face__tip" role="tooltip">{people.slice(6).map((person) => person.name).join(", ")}</span>
        </span>
      )}
    </div>
  );
}

function format(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function Countdown({ endsAt, canControl, onSet }: { endsAt?: number; canControl: boolean; onSet: (endsAt: number | undefined) => void }) {
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);
  const left = endsAt ? endsAt - now : 0;
  const running = Boolean(endsAt) && left > 0;
  if (!canControl && !running) return null;
  const chip = <span className={`clock ${running ? "is-running" : ""} ${running && left < 30_000 ? "is-ending" : ""}`}><Timer size={14} />{running ? <b>{format(left)}</b> : null}</span>;
  if (!canControl) return chip;
  return (
    <div className="clock-wrap">
      <button className="clock-button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={running ? `${format(left)} left` : "Set a timer"}>{chip}</button>
      {open && (
        <div className="clock-menu" role="menu">
          {[5, 10, 15, 30].map((minutes) => <button key={minutes} role="menuitem" onClick={() => { onSet(Date.now() + minutes * 60_000); setOpen(false); }}>{minutes}m</button>)}
          {running && <button role="menuitem" onClick={() => { onSet((endsAt ?? Date.now()) + 60_000); setOpen(false); }}>+1m</button>}
          {running && <button role="menuitem" onClick={() => { onSet(undefined); setOpen(false); }} aria-label="Stop timer"><X size={14} /></button>}
        </div>
      )}
    </div>
  );
}

/* ---------- Brainstorm: your ideas, listed beside your private board ---------- */

interface SideLabels { title: string; placeholder: string; add: string; remove: string; lock: string }
const IDEAS: SideLabels = { title: "Your ideas", placeholder: "New idea", add: "Add to board", remove: "Remove idea", lock: "Only you see this board" };
const KEY_POINTS: SideLabels = { title: "Key points", placeholder: "A fact, a source, a quote", add: "Add to board", remove: "Remove key point", lock: "Only you see this board until the outline" };

function IdeaSide({ boards, me, onAddIdea, onRemoveIdea, onFocusIdea, role, session, labels = IDEAS }: SprintRoomProps & { labels?: SideLabels }) {
  const ideas = boardIdeas(boards[me]);
  const [draft, setDraft] = useState("");
  const locked = role === "viewer" || (session.phase !== "brainstorm" && session.phase !== "research");
  const fill = highlighterColors[ideas.length % 4].fill;
  function add() {
    const text = draft.trim();
    if (!text) return;
    onAddIdea(text, fill);
    setDraft("");
  }
  return (
    <aside className="idea-side" aria-label={labels.title}>
      <header><i aria-hidden="true">{labels === IDEAS ? <Lightbulb size={18} /> : <BookOpen size={18} />}</i><h2>{labels.title}</h2><span key={ideas.length}>{ideas.length}</span></header>
      {!locked && (
        <form className="idea-pad" style={{ "--note": fill } as React.CSSProperties} onSubmit={(event) => { event.preventDefault(); add(); }}>
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={labels.placeholder} maxLength={200} rows={2}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); add(); } }} aria-label={labels.placeholder} />
          <button type="submit" disabled={!draft.trim()} aria-label={labels.add}><Plus size={18} /></button>
        </form>
      )}
      <ol className="idea-stack">
        {ideas.map((idea, index) => (
          <li key={idea.id} style={{ "--note": idea.fill || highlighterColors[0].fill, "--tilt": `${index % 2 ? 1 : -1}deg` } as React.CSSProperties}>
            <button className="idea-stack__text" onClick={() => onFocusIdea(idea.id)}>{idea.text}</button>
            {!locked && <button className="idea-stack__x" onClick={() => onRemoveIdea(idea.id)} aria-label={labels.remove}><X size={13} /></button>}
          </li>
        ))}
      </ol>
      <p className="idea-side__lock"><EyeOff size={15} aria-hidden="true" />{labels.lock}</p>
    </aside>
  );
}

/* ---------- Discussion: everyone's boards in sections, one in the spotlight ---------- */

function GalleryOverlay({ store, boards, order, owners, spotlight, reactions, isHost, onPick }: {
  store: ViewStore; boards: Record<string, any[]>; order: string[]; owners: Record<string, BoardOwner>; spotlight?: string;
  reactions: ReactionState; isHost: boolean; onPick: (owner: string) => void;
}) {
  const view = useView(store);
  const sections: GallerySection[] = useMemo(() => galleryLayout(boards, order).sections, [boards, order]);
  return (
    <div className="gallery-overlay">
      {sections.map((section) => {
        const counts = reactionCounts(reactions, `board:${section.owner}`);
        const style = {
          left: (section.x + view.scrollX) * view.zoom,
          top: (section.y + view.scrollY) * view.zoom,
          width: section.width * view.zoom,
          height: section.height * view.zoom,
          "--avatar": owners[section.owner]?.color
        } as React.CSSProperties;
        return (
          <div key={section.owner} className={`gallery-section ${spotlight === section.owner ? "is-on" : spotlight ? "is-off" : ""}`} style={style}>
            <button className="gallery-section__name" disabled={!isHost} onClick={() => onPick(section.owner)}>
              <Avatar id={section.owner} name={owners[section.owner]?.name ?? "Someone"} size={26} />{owners[section.owner]?.name ?? "Someone"}
              {reactionKinds.filter((kind) => counts[kind.id]).map((kind) => <em key={kind.id}>{kind.emoji}{counts[kind.id]}</em>)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function DiscussDock({ session, order, owners, boards, isHost, onSpotlight, reactions, me, onReact, role }: SprintRoomProps & { order: string[]; isHost: boolean }) {
  const index = Math.max(0, order.indexOf(session.spotlight ?? ""));
  const owner = order[index];
  if (!owner) return <div className="discuss-dock discuss-dock--empty">No boards to show yet</div>;
  const elementId = `board:${owner}`;
  const counts = reactionCounts(reactions, elementId);
  const mine = reactions[elementId]?.[me];
  return (
    <div className="discuss-dock" key={owner}>
      <div className="discuss-dock__who">
        {isHost && <button className="round" onClick={() => onSpotlight(order[(index - 1 + order.length) % order.length])} aria-label="Previous board" disabled={order.length < 2}><ArrowLeft size={16} /></button>}
        <div>
          <small>{String(index + 1).padStart(2, "0")} / {String(order.length).padStart(2, "0")}</small>
          <b>{owners[owner]?.name ?? "Someone"}</b>
          <span>{boardTitle(boards[owner] ?? [])}</span>
        </div>
        {isHost && <button className="round" onClick={() => onSpotlight(order[(index + 1) % order.length])} aria-label="Next board" disabled={order.length < 2}><ArrowRight size={16} /></button>}
      </div>
      <div className="discuss-dock__react" role="group" aria-label="React">
        {reactionKinds.map((kind) => (
          <button key={kind.id} className={mine === kind.id ? "is-mine" : ""} disabled={role === "viewer"} title={kind.label} aria-pressed={mine === kind.id}
            onClick={() => onReact(elementId, mine === kind.id ? null : kind.id)}>
            <span>{kind.emoji}</span>{counts[kind.id] ? <b>{counts[kind.id]}</b> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Voting: on ideas, not on boards ---------- */

function VoteSheet({ session, order, owners, boards, votes, me, isHost, role, onVote, onAddOption, onChoose, people }: SprintRoomProps & { order: string[]; isHost: boolean }) {
  const counts = tally(votes);
  const top = leader(votes);
  const mine = votes[me];
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const total = Object.keys(votes).length;
  const choices = [
    ...allIdeas(boards, order).map((idea) => ({ id: idea.id, title: idea.text, by: owners[idea.owner]?.name ?? "Someone", fill: idea.fill, fresh: false })),
    ...(session.options ?? []).map((option) => ({ id: option.id, title: option.title, by: "New idea · blank board", fill: "#ffffff", fresh: true }))
  ];
  return (
    <div className="vote-backdrop">
      <section className="vote-sheet" role="dialog" aria-modal="true" aria-labelledby="vote-title">
        <header>
          <h2 id="vote-title"><span className="word-mask"><span>Pick</span></span> <span className="word-mask"><span style={{ "--i": 1 } as React.CSSProperties}>one.</span></span></h2>
          <small>{total} / {Math.max(people.length, total)} voted</small>
        </header>
        {!choices.length && <p className="vote-empty">Nobody added ideas from the sidebar. {isHost ? "Add a new idea to start from a blank board." : "Waiting for the host."}</p>}
        <div className="vote-grid">
          {choices.map((choice, index) => (
            <article key={choice.id} className={`vote-card ${mine === choice.id ? "is-mine" : ""} ${top === choice.id ? "is-top" : ""}`} style={{ "--i": index } as React.CSSProperties}>
              <button className="vote-card__body" disabled={role === "viewer"} onClick={() => onVote(mine === choice.id ? null : choice.id)} aria-pressed={mine === choice.id}>
                <div className={`vote-note ${choice.fresh ? "vote-note--new" : ""}`} style={{ "--note": choice.fill || "#fff3a3" } as React.CSSProperties}>
                  {choice.fresh && <Plus size={16} aria-hidden="true" />}<span>{choice.title}</span>
                </div>
                <small>{choice.by}</small>
                <span className="vote-card__count" aria-label={`${counts[choice.id] ?? 0} votes`}>
                  {Array.from({ length: counts[choice.id] ?? 0 }, (_, dot) => <i key={dot} />)}
                </span>
              </button>
              {isHost && <button className="vote-card__crown" onClick={() => onChoose(choice.id)} title="Build this one" aria-label={`Build ${choice.title}`}><Crown size={15} /></button>}
            </article>
          ))}
          {isHost && (adding ? (
            <form className="vote-card vote-card--add" onSubmit={(event) => { event.preventDefault(); if (title.trim()) { onAddOption(title.trim()); setTitle(""); setAdding(false); } }}>
              <textarea autoFocus value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="An idea you all agree on (starts a blank board)" rows={3}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } if (event.key === "Escape") setAdding(false); }} />
              <button type="submit" className="cta" disabled={!title.trim()}>Add</button>
            </form>
          ) : (
            <button className="vote-card vote-card--ghost" onClick={() => setAdding(true)}><Plus size={20} /><span>New idea</span></button>
          ))}
        </div>
        {isHost && (
          <footer>
            <button className="cta" disabled={!top} onClick={() => top && onChoose(top)}>Build the winner <ArrowRight size={16} /></button>
          </footer>
        )}
      </section>
    </div>
  );
}

function WinnerTag({ session, boards, owners }: { session: SessionState; boards: Record<string, any[]>; owners: Record<string, BoardOwner> }) {
  return <div className="theme-tag theme-tag--win" title={session.phase === "closed" ? "Built" : "Building"}><Hammer size={15} aria-hidden="true" /><b>{winnerTitle(session, boards, owners)}</b></div>;
}

/* ---------- Host: the boards that weren't chosen, kept read-only ---------- */

function ArchiveDock({ order, owners, boards, session, archiveOwner, onArchive }: SprintRoomProps & { order: string[] }) {
  const [open, setOpen] = useState(false);
  const builtFrom = winnerOwner(session.winner);
  if (!order.length) return null;
  return (
    <div className="archive-dock">
      <button className={`bar-pill archive-toggle ${archiveOwner ? "is-on" : ""}`} onClick={() => setOpen((value) => !value)} aria-expanded={open} title="Archived boards">
        <Archive size={15} aria-hidden="true" /><span className="archive-toggle__label">Archived</span><b>{order.length}</b>
      </button>
      {open && (
        <ul className="archive-list" aria-label="Archived boards">
          {order.map((owner) => (
            <li key={owner}>
              <button onClick={() => { onArchive(owner); setOpen(false); }}>
                <b>{owners[owner]?.name ?? "Someone"}{owner === builtFrom ? " · building on this" : ""}</b>
                <span>{boardIdeas(boards[owner]).length} ideas · {boardTitle(boards[owner] ?? [])}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ArchiveBanner({ owners, archiveOwner, onArchive }: SprintRoomProps) {
  if (!archiveOwner) return null;
  return (
    <div className="archive-banner" role="status">
      <Archive size={15} aria-hidden="true" />
      <span>{owners[archiveOwner]?.name ?? "Someone"}'s brainstorm board · read-only</span>
      <button className="cta" onClick={() => onArchive(null)}>Back to the shared board</button>
    </div>
  );
}

/* ---------- Notebook: a blank page, and a way to take it with you ---------- */

function BlankHint() {
  const items: Array<{ icon: ReactNode; label: string }> = [
    { icon: <PenLine size={18} />, label: "Draw" },
    { icon: <StickyNote size={18} />, label: "Write notes" },
    { icon: <ImagePlus size={18} />, label: "Drop images" },
    { icon: <UsersRound size={18} />, label: "Together, live" }
  ];
  return (
    <div className="blank-hint" aria-hidden="true">
      <b className="blank-hint__title"><span className="word-mask"><span>A blank page.</span></span></b>
      <ul>{items.map((item, index) => <li key={item.label} style={{ "--i": index } as React.CSSProperties}>{item.icon}{item.label}</li>)}</ul>
    </div>
  );
}

function ExportMenu({ onExport }: { onExport: (kind: ExportKind) => void }) {
  const [open, setOpen] = useState(false);
  const items: Array<{ kind: ExportKind; label: string; icon: ReactNode }> = [
    { kind: "png", label: "PNG image", icon: <ImageIcon size={15} /> },
    { kind: "svg", label: "SVG image", icon: <ImageIcon size={15} /> },
    { kind: "markdown", label: "Text (.md)", icon: <FileText size={15} /> },
    { kind: "excalidraw", label: "Excalidraw file", icon: <FileCode2 size={15} /> }
  ];
  return (
    <div className="archive-dock">
      <button className="bar-pill archive-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open} title="Export">
        <Download size={15} aria-hidden="true" /><span className="archive-toggle__label">Export</span>
      </button>
      {open && (
        <ul className="archive-list export-list" aria-label="Export">
          {items.map((item) => <li key={item.kind}><button onClick={() => { onExport(item.kind); setOpen(false); }}>{item.icon}<b>{item.label}</b></button></li>)}
        </ul>
      )}
    </div>
  );
}

/* ---------- Wrap up: exports, and the host can go back to building ---------- */

function WrapPanel({ session, isHost, onExport, onReopen }: SprintRoomProps & { isHost: boolean }) {
  const [open, setOpen] = useState(true);
  if (!open) return <button className="wrap-reopen-panel" onClick={() => setOpen(true)}><Download size={15} /> Export</button>;
  const items: Array<{ kind: ExportKind; label: string; icon: ReactNode }> = [
    { kind: "png", label: "PNG image", icon: <ImageIcon size={16} /> },
    { kind: "svg", label: "SVG image", icon: <ImageIcon size={16} /> },
    { kind: "markdown", label: "Summary (.md)", icon: <FileText size={16} /> },
    { kind: "excalidraw", label: "Excalidraw file", icon: <FileCode2 size={16} /> },
    { kind: "json", label: "Full data (JSON)", icon: <FileJson size={16} /> }
  ];
  return (
    <div className="wrap-card" role="region" aria-label="Wrap up">
      <span className="word-mask"><span>Shipped.</span></span>
      <small>{session.decision.question}</small>
      <div className="wrap-exports">
        {items.map((item) => <button key={item.kind} onClick={() => onExport(item.kind)}>{item.icon}{item.label}</button>)}
      </div>
      {isHost && <button className="cta wrap-build" onClick={onReopen}><Hammer size={15} /> Back to building</button>}
      <button className="wrap-close" onClick={() => setOpen(false)} aria-label="Hide"><X size={16} /></button>
    </div>
  );
}

export function initials(value: string): string { return value.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?"; }
