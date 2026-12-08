import { useEffect, useRef } from "react";
import type { PresenceState } from "../../../shared/protocol";
import type { ViewStore } from "./viewStore";

/** Where a teammate's pointer is heading, in scene coordinates. */
export interface CursorTarget { x: number; y: number; down: boolean; at: number }

/** A cursor that hasn't moved for this long fades out (the person is probably away). */
const IDLE_MS = 45_000;

/**
 * Teammates' pointers, each in their own colour with their name.
 * Positions arrive ~15 times a second; every frame the drawn cursor glides toward the newest
 * one, so movement looks continuous. Runs outside React: only joins and leaves re-render.
 */
export function RemoteCursors({ store, targets, people, myId }: {
  store: ViewStore;
  targets: React.MutableRefObject<Map<string, CursorTarget | null>>;
  people: PresenceState[];
  myId: string;
}) {
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const shown = useRef(new Map<string, { x: number; y: number }>());

  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    const tick = (time: number) => {
      // Frame-rate independent easing: about 85% of the way there every 100 ms.
      const ease = 1 - Math.pow(0.15, Math.min(100, time - previous) / 100);
      previous = time;
      const { scrollX, scrollY, zoom } = store.get();
      const now = Date.now();
      for (const [id, node] of nodes.current) {
        const target = targets.current.get(id);
        if (!target || now - target.at > IDLE_MS) {
          node.classList.remove("is-visible");
          shown.current.delete(id);
          continue;
        }
        const last = shown.current.get(id);
        // First sighting, or a jump across the board: appear in place instead of sliding in.
        const far = last && Math.hypot(target.x - last.x, target.y - last.y) * zoom > 1200;
        const x = !last || far ? target.x : last.x + (target.x - last.x) * ease;
        const y = !last || far ? target.y : last.y + (target.y - last.y) * ease;
        shown.current.set(id, { x, y });
        node.style.transform = `translate3d(${(x + scrollX) * zoom}px, ${(y + scrollY) * zoom}px, 0)`;
        node.classList.add("is-visible");
        node.classList.toggle("is-down", target.down);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [store, targets]);

  return (
    <div className="remote-cursors" aria-hidden="true">
      {people.filter((person) => person.clientId !== myId).map((person) => (
        <div
          key={person.clientId}
          className="remote-cursor"
          style={{ "--cursor": person.color } as React.CSSProperties}
          ref={(node) => { if (node) nodes.current.set(person.clientId, node); else nodes.current.delete(person.clientId); }}
        >
          <svg width="18" height="20" viewBox="0 0 18 20"><path d="M1.5 1.5 L16 10.2 L9.4 11.6 L6.1 18 Z" /></svg>
          <span>{person.name}</span>
        </div>
      ))}
    </div>
  );
}
