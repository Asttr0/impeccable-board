import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SessionPhase, SessionState } from "../../../shared/protocol";
import { Plasma } from "./Plasma";

/*
 * Phase transitions. When the phase changes, a circle grows over what you are looking at,
 * the phase's name rises in the middle, and only once the screen is fully covered does the
 * page underneath switch to the new phase; then a hole opens from the centre to reveal it.
 * So the next phase never flashes before its transition. It plays on every client for every
 * phase change it sees live (not on load or reload) and can't be clicked away.
 */

export type CurtainKind = SessionPhase | "enter";
export interface CurtainState { key: string; kind: CurtainKind; stage: "in" | "open"; text: string; sub?: string }

const words: Partial<Record<SessionPhase, string>> = {
  discuss: "Discussion",
  vote: "Voting",
  develop: "Build it",
  prototype: "Build it",
  closed: "Done",
  outline: "Outline",
  build: "Build"
};

/** How long the circle takes to cover, how long the words stay, and how long the reveal takes (ms). */
export const COVER_MS = 520;
const OPEN_MS = 1180; // 280ms for the words to leave, then 900ms for the hole
const HOLD_MS: Partial<Record<CurtainKind, number>> = { brainstorm: 2300, research: 2300, enter: 900 };

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function curtainFor(kind: CurtainKind, session: SessionState | null, name = ""): { text: string; sub?: string } | null {
  if (kind === "enter") return { text: name ? `Hi, ${name}` : "Welcome" };
  if (kind === "brainstorm") return { text: session?.theme || session?.decision.question || "Brainstorm", sub: "Theme" };
  // Presentation: the topic is revealed when research starts.
  if (kind === "research") return { text: session?.decision.question || "Research", sub: session?.talkMinutes ? `Topic · ${session.talkMinutes} minute talk` : "Topic" };
  if (kind === "closed" && session?.mode === "presentation") return { text: "Wrap-up" };
  const text = words[kind];
  return text ? { text } : null;
}

/**
 * Holds the phase shown on screen behind the curtain. Returns the phase to render, the curtain
 * to draw, and `enter`, which plays the curtain and calls `then` once the screen is covered.
 */
export function usePhaseCurtain(session: SessionState | null, enabled: boolean) {
  const [shown, setShown] = useState<SessionPhase | null>(session?.phase ?? null);
  const [curtain, setCurtain] = useState<CurtainState | null>(null);
  const lastKey = useRef<string | null>(null);
  const timers = useRef<number[]>([]);
  const key = session ? `${session.phase}:${session.phaseStartedAt}` : null;

  const play = useCallback((kind: CurtainKind, label: { text: string; sub?: string }, covered: () => void) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    if (reducedMotion()) { covered(); setCurtain(null); return; }
    const id = `${kind}:${Date.now()}`;
    const hold = HOLD_MS[kind] ?? 1000;
    setCurtain({ key: id, kind, stage: "in", ...label });
    timers.current = [
      window.setTimeout(covered, COVER_MS),
      window.setTimeout(() => setCurtain((now) => (now?.key === id ? { ...now, stage: "open" } : now)), COVER_MS + hold),
      window.setTimeout(() => setCurtain((now) => (now?.key === id ? null : now)), COVER_MS + hold + OPEN_MS)
    ];
  }, []);

  // A layout effect, so the curtain mounts before the browser paints the new phase.
  useLayoutEffect(() => {
    if (!session || !key) return;
    const first = lastKey.current === null;
    if (lastKey.current === key) return;
    lastKey.current = key;
    const label = curtainFor(session.phase, session);
    if (first || !enabled || !label) { setShown(session.phase); return; }
    const target = session.phase;
    play(target, label, () => setShown(target));
  }, [key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const phase: SessionPhase | undefined = enabled ? (shown ?? session?.phase) : session?.phase;
  return { phase, curtain, play };
}

export function Curtain({ curtain }: { curtain: CurtainState | null }) {
  if (!curtain) return null;
  const theme = curtain.kind === "brainstorm" || curtain.kind === "research";
  return (
    <div className={`curtain plasma-stage ${theme ? "curtain--theme" : ""} ${curtain.stage === "open" ? "is-open" : ""}`} key={curtain.key} role="status" aria-live="polite">
      <Plasma />
      <span className="curtain__ring" aria-hidden="true" />
      {curtain.sub && <p className="stage-sub curtain__kicker">{curtain.sub}</p>}
      <h2 className="stage-title curtain__text">
        {curtain.text.split(/\s+/).filter(Boolean).map((word, index) => <span className="word-mask" key={`${word}-${index}`}><span style={{ "--i": index } as React.CSSProperties}>{word}</span></span>)}
      </h2>
      {theme && <span className="curtain__bar" aria-hidden="true" />}
    </div>
  );
}
