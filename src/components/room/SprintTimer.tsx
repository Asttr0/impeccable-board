import { useEffect, useState } from "react";
import { Timer, TimerOff } from "lucide-react";

function format(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** A countdown everyone in the room sees. Only the facilitator can start or stop it. */
export function SprintTimer({ endsAt, canControl, onSet }: { endsAt?: number; canControl: boolean; onSet: (endsAt: number | undefined) => void }) {
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endsAt]);
  const left = endsAt ? endsAt - now : 0;
  const running = Boolean(endsAt) && left > 0;
  const done = Boolean(endsAt) && left <= 0 && left > -60_000;
  const label = running ? format(left) : done ? "Time's up!" : "Sprint";
  const chip = (
    <span className={`sprint-chip ${running ? "is-running" : ""} ${done ? "is-done" : ""} ${running && left < 30_000 ? "is-ending" : ""}`}>
      <Timer size={16} /> <b>{label}</b>
    </span>
  );
  if (!canControl) return running || done ? <div className="sprint" aria-live="polite">{chip}</div> : null;
  return (
    <div className="sprint">
      <button className="sprint-button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={running ? `Sprint timer, ${label} left` : "Start a sprint timer"}>{chip}</button>
      {open && (
        <div className="sprint-menu" role="menu">
          <strong>Brainstorm sprint</strong>
          <div>
            {[3, 5, 10, 15].map((minutes) => <button key={minutes} role="menuitem" onClick={() => { onSet(Date.now() + minutes * 60_000); setOpen(false); }}>{minutes} min</button>)}
          </div>
          {running && <button role="menuitem" className="sprint-menu__wide" onClick={() => { onSet((endsAt ?? Date.now()) + 60_000); setOpen(false); }}>+1 minute</button>}
          {(running || done) && <button role="menuitem" className="sprint-menu__wide" onClick={() => { onSet(undefined); setOpen(false); }}><TimerOff size={15} /> Stop timer</button>}
        </div>
      )}
    </div>
  );
}
