import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, Download, FileCode2, FileText, Hand, Image as ImageIcon, Images, LockKeyhole, Mic, Plus, Presentation, Trash2, X } from "lucide-react";
import type { PresentationSection } from "../../../shared/protocol";
import {
  deckLayout, formatMinutes, MAX_SECTIONS, minutesPerSection, runningOrder, sectionsOf, slidesFor, TALK_LENGTHS, type ClaimState
} from "../../lib/presentation";
import { useView } from "../room/viewStore";
import { Avatar } from "./Avatar";
import { Plasma } from "./Plasma";
import type { SprintRoomProps } from "./SprintRoom";

/*
 * The class presentation's own screens. Everything else (top bar, curtain, timer, faces,
 * buttons) is shared with the hackathon sprint, so the two modes look and move the same.
 */

/* ---------- Brief (the lobby): the topic, the talk length, the deadline ---------- */

export function BriefLobby({ session, role, people, status, onStart, onBrief }: SprintRoomProps) {
  const isHost = role === "facilitator";
  const words = session.decision.question.split(/\s+/).filter(Boolean);
  const minutes = session.talkMinutes ?? 10;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="lobby-stage plasma-stage">
      <Plasma />
      <h1 className="stage-title" aria-label={session.decision.question}>
        {words.map((word, index) => <span className="word-mask" key={`${word}-${index}`}><span style={{ "--i": index } as React.CSSProperties}>{word}</span></span>)}
      </h1>
      <div className="lobby-seal"><Presentation size={14} aria-hidden="true" /><span>Class presentation</span></div>
      <ul className="lobby-people" aria-label="Who's here">
        {people.map((person) => (
          <li key={person.clientId} className="glass"><Avatar id={person.clientId} name={person.name} size={34} /><span>{person.name}</span></li>
        ))}
      </ul>
      <div className="lobby-start">
        <div className="brief glass" role="group" aria-label="The brief">
          <div className="brief__row">
            <span className="brief__label"><Clock3 size={15} aria-hidden="true" />Talk</span>
            {isHost ? (
              <div className="brief__chips" role="radiogroup" aria-label="Talk length">
                {TALK_LENGTHS.map((value) => (
                  <button key={value} role="radio" aria-checked={minutes === value} className={minutes === value ? "is-on" : ""} onClick={() => onBrief({ talkMinutes: value })}>{value}m</button>
                ))}
              </div>
            ) : <b>{minutes} minutes</b>}
          </div>
          <div className="brief__row">
            <span className="brief__label"><CalendarDays size={15} aria-hidden="true" />Due</span>
            {isHost ? (
              <input className="brief__date" type="date" min={today} value={session.deadline ?? ""} aria-label="Due date"
                onChange={(event) => onBrief({ deadline: event.target.value || undefined })} />
            ) : <b>{session.deadline ? new Date(`${session.deadline}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" }) : "No date yet"}</b>}
          </div>
        </div>
        {isHost ? (
          <button className="glint sprint-go" onClick={() => onStart(0)} disabled={status !== "online"}>Start research<span className="glint__disc" aria-hidden="true"><ArrowRight size={17} /></span></button>
        ) : (
          <p className="lobby-wait"><span /><span /><span /> Waiting for the host</p>
        )}
      </div>
    </section>
  );
}

/* ---------- Outline: the storyline, and who presents each part ---------- */

export function OutlineSide({ session, role, me, owners, people, claims, onClaim, onSectionRename, onSectionAdd, onSectionRemove }: SprintRoomProps) {
  const isHost = role === "facilitator";
  const sections = sectionsOf(session);
  const minutes = minutesPerSection(session.talkMinutes, sections.length);
  const names = useMemo(() => ({ ...owners, ...Object.fromEntries(people.map((person) => [person.clientId, { name: person.name, color: person.color }])) }), [owners, people]);
  const claimed = sections.filter((section) => claims[section.id]).length;
  return (
    <aside className="idea-side pres-side" aria-label="Storyline">
      <header><i aria-hidden="true"><Mic size={18} /></i><h2>Storyline</h2><span key={claimed}>{claimed}/{sections.length}</span></header>
      <p className="pres-side__hint">{role === "viewer" ? "Who presents each part." : "Take the part you'll present."}{minutes ? ` About ${formatMinutes(minutes)} each.` : ""}</p>
      <ol className="pres-list">
        {sections.map((section, index) => (
          <SectionRow key={section.id} index={index} section={section} owner={claims[section.id]} me={me} names={names} isHost={isHost}
            canClaim={role !== "viewer"} onClaim={onClaim} onRename={onSectionRename} onRemove={sections.length > 1 ? onSectionRemove : undefined} />
        ))}
      </ol>
      {isHost && sections.length < MAX_SECTIONS && (
        <button className="pres-add" onClick={onSectionAdd}><Plus size={16} aria-hidden="true" />Add a part</button>
      )}
      <p className="idea-side__lock"><Presentation size={15} aria-hidden="true" />Everyone sees this board</p>
    </aside>
  );
}

function SectionRow({ index, section, owner, me, names, isHost, canClaim, onClaim, onRename, onRemove }: {
  index: number; section: PresentationSection; owner?: string; me: string; names: Record<string, { name: string; color?: string }>; isHost: boolean; canClaim: boolean;
  onClaim: (section: string, claim: boolean) => void; onRename: (id: string, title: string) => void; onRemove?: (id: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const mine = owner === me;
  return (
    <li className={`pres-row ${owner ? "is-claimed" : ""} ${mine ? "is-mine" : ""}`} style={{ "--i": index } as React.CSSProperties}>
      <span className="pres-row__n">{String(index + 1).padStart(2, "0")}</span>
      <div className="pres-row__body">
        {isHost ? (
          <input className="pres-row__title" value={draft ?? section.title} maxLength={60} aria-label={`Part ${index + 1} title`}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => { if (draft !== null && draft.trim() && draft.trim() !== section.title) onRename(section.id, draft.trim()); setDraft(null); }}
            onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") { setDraft(null); event.currentTarget.blur(); } }} />
        ) : <b className="pres-row__title">{section.title}</b>}
        {owner ? (
          <span className="pres-row__who"><Avatar id={owner} name={names[owner]?.name ?? "Someone"} size={22} />{mine ? "You" : names[owner]?.name ?? "Someone"}</span>
        ) : <span className="pres-row__who pres-row__who--open">Nobody yet</span>}
      </div>
      {canClaim && (mine ? (
        <button className="pres-row__claim is-mine" onClick={() => onClaim(section.id, false)} title="Give it back" aria-label={`Give back ${section.title}`}><Check size={15} /></button>
      ) : (
        <button className="pres-row__claim" onClick={() => onClaim(section.id, true)} title={owner ? "Take it over" : "I'll present this"} aria-label={`Present ${section.title}`}><Hand size={15} /></button>
      ))}
      {onRemove && <button className="pres-row__x" onClick={() => onRemove(section.id)} aria-label={`Remove ${section.title}`}><Trash2 size={13} /></button>}
    </li>
  );
}

/* ---------- Build: your slides, and how far everyone is ---------- */

export function BuildSide({ session, role, me, boards, owners, people, claims, onClaim, onAddSlide, onFocusSlide }: SprintRoomProps) {
  const sections = sectionsOf(session);
  const names = useMemo(() => ({ ...owners, ...Object.fromEntries(people.map((person) => [person.clientId, { name: person.name, color: person.color }])) }), [owners, people]);
  const mine = sections.filter((section) => claims[section.id] === me);
  const open = sections.filter((section) => !claims[section.id]);
  const locked = role === "viewer" || session.phase !== "build";
  const count = (section: PresentationSection) => Object.values(boards).reduce((sum, board) => sum + slidesFor(board, section.id).length, 0);
  return (
    <aside className="idea-side pres-side" aria-label="Your slides">
      <header><i aria-hidden="true"><Images size={18} /></i><h2>Your slides</h2><span key={mine.length}>{mine.reduce((sum, section) => sum + slidesFor(boards[me], section.id).length, 0)}</span></header>
      {!mine.length && <p className="pres-side__hint">{locked ? "You're not presenting a part." : open.length ? "Take a part below to start making slides." : "Every part has a presenter."}</p>}
      <ol className="pres-list">
        {mine.map((section) => {
          const slides = slidesFor(boards[me], section.id);
          return (
            <li key={section.id} className="pres-row pres-row--mine is-mine">
              <span className="pres-row__n">{String(sections.indexOf(section) + 1).padStart(2, "0")}</span>
              <div className="pres-row__body">
                <b className="pres-row__title">{section.title}</b>
                <span className="pres-thumbs">
                  {slides.map((slide, index) => <button key={slide.id} onClick={() => onFocusSlide(slide.id)} aria-label={`Slide ${index + 1}`}>{index + 1}</button>)}
                  {!locked && <button className="pres-thumbs__add" onClick={() => onAddSlide(section.id)} aria-label={`Add a slide to ${section.title}`}><Plus size={14} /></button>}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <h3 className="pres-side__sub">The whole talk</h3>
      <ol className="pres-list pres-list--team">
        {sections.map((section, index) => {
          const owner = claims[section.id];
          const slides = count(section);
          return (
            <li key={section.id} className={`pres-row pres-row--team ${owner ? "is-claimed" : ""}`}>
              <span className="pres-row__n">{String(index + 1).padStart(2, "0")}</span>
              <div className="pres-row__body">
                <b className="pres-row__title">{section.title}</b>
                {owner ? <span className="pres-row__who"><Avatar id={owner} name={names[owner]?.name ?? "Someone"} size={20} />{owner === me ? "You" : names[owner]?.name ?? "Someone"}</span>
                  : <span className="pres-row__who pres-row__who--open">Nobody yet</span>}
              </div>
              <span className={`pres-count ${slides ? "is-on" : ""}`} title={`${slides} slide${slides === 1 ? "" : "s"}`}>{slides}</span>
              {!owner && !locked && <button className="pres-row__claim" onClick={() => onClaim(section.id, true)} aria-label={`Present ${section.title}`}><Hand size={15} /></button>}
            </li>
          );
        })}
      </ol>
      <p className="idea-side__lock"><LockKeyhole size={15} aria-hidden="true" />Slides come together at the wrap-up</p>
    </aside>
  );
}

/* ---------- Wrap-up: the deck, row by row, and who presents what ---------- */

export function DeckOverlay({ store, boards, session, claims, owners }: Pick<SprintRoomProps, "store" | "boards" | "session" | "owners"> & { claims: ClaimState }) {
  const view = useView(store);
  const { rows } = useMemo(() => deckLayout(boards, sectionsOf(session), claims), [boards, session, claims]);
  const minutes = minutesPerSection(session.talkMinutes, rows.length);
  return (
    <div className="gallery-overlay" aria-hidden="true">
      {rows.map((row, index) => (
        <div key={row.section.id} className="deck-label" style={{ left: (-20 + view.scrollX) * view.zoom, top: (row.y - 56 + view.scrollY) * view.zoom }}>
          <span className="deck-label__n">{String(index + 1).padStart(2, "0")}</span>
          <b>{row.section.title}</b>
          {row.owner && <em><Avatar id={row.owner} name={owners[row.owner]?.name ?? "Someone"} size={20} />{owners[row.owner]?.name ?? "Someone"}</em>}
          {minutes ? <small>{formatMinutes(minutes)}</small> : null}
          {!row.slides && <small className="deck-label__empty">no slides</small>}
        </div>
      ))}
    </div>
  );
}

export function DeckPanel({ session, role, boards, owners, people, claims, onExport, onReopen }: SprintRoomProps) {
  const [open, setOpen] = useState(true);
  const names = { ...owners, ...Object.fromEntries(people.map((person) => [person.clientId, { name: person.name, color: person.color }])) };
  const rows = runningOrder(session, claims, names, boards);
  if (!open) return <button className="wrap-reopen-panel" onClick={() => setOpen(true)}><Download size={15} /> Running order</button>;
  return (
    <div className="wrap-card deck-card" role="region" aria-label="Wrap-up">
      <span className="word-mask"><span>Ready to present.</span></span>
      <small>{session.decision.question}{session.talkMinutes ? ` · ${session.talkMinutes} minutes` : ""}</small>
      <ol className="deck-order">
        {rows.map((row, index) => (
          <li key={row.section.id}>
            <span>{String(index + 1).padStart(2, "0")}</span>
            <b>{row.section.title}</b>
            <em>{row.presenter || "Nobody yet"}</em>
            <small>{[formatMinutes(row.minutes), `${row.slides} slide${row.slides === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</small>
          </li>
        ))}
      </ol>
      <div className="wrap-exports">
        <button onClick={() => onExport("slides")}><Images size={16} />Slides (one PNG each)</button>
        <button onClick={() => onExport("png")}><ImageIcon size={16} />Whole deck (PNG)</button>
        <button onClick={() => onExport("markdown")}><FileText size={16} />Who presents what (.md)</button>
        <button onClick={() => onExport("excalidraw")}><FileCode2 size={16} />Excalidraw file</button>
      </div>
      {role === "facilitator" && <button className="cta wrap-build" onClick={onReopen}><Images size={15} /> Back to building</button>}
      <button className="wrap-close" onClick={() => setOpen(false)} aria-label="Hide"><X size={16} /></button>
    </div>
  );
}
