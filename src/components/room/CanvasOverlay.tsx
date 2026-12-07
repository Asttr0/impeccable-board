import type { ReactionKind } from "../../../shared/protocol";
import { hottest, reactionCounts, reactionKinds, type ReactionState } from "../../lib/reactions";
import { useView, type ViewStore } from "./viewStore";

type Element = Record<string, any>;

/** Draws reaction stamps, a glow on the most popular notes, and the stamp picker over the canvas. */
export function CanvasOverlay({ store, elements, reactions, myId, canReact, onReact }: {
  store: ViewStore;
  elements: Element[];
  reactions: ReactionState;
  myId: string;
  canReact: boolean;
  onReact: (elementId: string, kind: ReactionKind | null) => void;
}) {
  const view = useView(store);
  const byId = new Map(elements.filter((element) => !element.isDeleted).map((element) => [element.id, element]));
  const toScreen = (element: Element) => ({
    left: (element.x + view.scrollX) * view.zoom,
    top: (element.y + view.scrollY) * view.zoom,
    width: element.width * view.zoom,
    height: element.height * view.zoom
  });
  const hot = new Set(hottest(reactions, 3).filter((entry) => entry.total >= 2).map((entry) => entry.elementId));

  // The picker follows a single selected note (or the note whose text is selected).
  let target: Element | undefined;
  if (canReact && view.selectedIds.length >= 1 && view.selectedIds.length <= 2) {
    const picked = view.selectedIds.map((id) => byId.get(id)).filter(Boolean) as Element[];
    const containers = new Set(picked.map((element) => element.containerId ?? element.id));
    if (containers.size === 1) target = byId.get([...containers][0]);
  }
  const mine = target ? reactions[target.id]?.[myId] : undefined;

  return (
    <div className="canvas-overlay" aria-hidden={!target}>
      {[...hot].map((id) => {
        const element = byId.get(id);
        if (!element) return null;
        const box = toScreen(element);
        return <div key={`glow-${id}`} className="hot-glow" style={{ left: box.left - 10, top: box.top - 10, width: box.width + 20, height: box.height + 20 }} />;
      })}
      {Object.keys(reactions).map((id) => {
        const element = byId.get(id);
        if (!element) return null;
        const box = toScreen(element);
        const counts = reactionCounts(reactions, id);
        return (
          <div key={`stamps-${id}`} className="stamp-row" style={{ left: box.left + box.width - 8, top: box.top + box.height - 14 }}>
            {reactionKinds.filter((kind) => counts[kind.id]).map((kind) => <span key={kind.id} title={kind.label}>{kind.emoji}<b>{counts[kind.id]}</b></span>)}
          </div>
        );
      })}
      {target && (() => {
        const box = toScreen(target);
        return (
          <div className="stamp-picker" style={{ left: box.left + box.width / 2, top: Math.max(8, box.top - 54) }} role="toolbar" aria-label="React to this note">
            {reactionKinds.map((kind) => (
              <button key={kind.id} className={mine === kind.id ? "is-mine" : ""} title={kind.label} aria-label={kind.label} aria-pressed={mine === kind.id}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => onReact(target!.id, mine === kind.id ? null : kind.id)}>
                {kind.emoji}
              </button>
            ))}
          </div>
        );
      })()}
    </div>
  );
}
