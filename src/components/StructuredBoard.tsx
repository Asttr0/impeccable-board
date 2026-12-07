import { useMemo, useState } from "react";
import { Check, Frame, Link2, MousePointer2, Shapes, StickyNote, Type } from "lucide-react";
import { moveElementsToFrame, structuredBoardItems, updateElementText, type BoardItemKind } from "../lib/structured";

const kindMeta: Record<BoardItemKind, { label: string; icon: typeof StickyNote }> = {
  note: { label: "Notes", icon: StickyNote },
  text: { label: "Text", icon: Type },
  cluster: { label: "Sections", icon: Frame },
  connector: { label: "Connectors", icon: Link2 },
  shape: { label: "Shapes", icon: Shapes }
};

export function StructuredBoard({ elements, api, readOnly }: {
  elements: any[];
  api: any;
  readOnly: boolean;
}) {
  const items = useMemo(() => structuredBoardItems(elements), [elements]);
  const frames = items.filter((item) => item.kind === "cluster");
  const [selected, setSelected] = useState<string[]>(() => Object.keys(api?.getAppState().selectedElementIds ?? {}));
  const [notice, setNotice] = useState("");

  function apply(next: any[], message: string) {
    api?.updateScene({ elements: next });
    setNotice(message);
  }

  function toggle(ids: string[], name: string) {
    const allSelected = ids.every((id) => selected.includes(id));
    const next = allSelected ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])];
    setSelected(next);
    api?.updateScene({ appState: { selectedElementIds: Object.fromEntries(next.map((id) => [id, true])) } });
    setNotice(`${name} ${allSelected ? "removed from" : "added to"} the current selection.`);
  }

  return (
    <section className="structured-board" aria-labelledby="structured-title">
      <header>
        <div><h2 id="structured-title">Board as a list</h2><p>Every note and section on the board, readable with a keyboard or screen reader.</p></div>
        <span><MousePointer2 size={15} /> {selected.length} selected</span>
      </header>
      <p className="sr-only" aria-live="polite">{notice}</p>
      {items.length === 0 && <div className="structured-empty"><StickyNote size={30} /><strong>The board is empty so far.</strong><span>Shared notes and drawings show up here automatically.</span></div>}
      {(Object.keys(kindMeta) as BoardItemKind[]).map((kind) => {
        const group = items.filter((item) => item.kind === kind);
        if (!group.length) return null;
        const Icon = kindMeta[kind].icon;
        return (
          <section className="structured-group" key={kind} aria-labelledby={`structured-${kind}`}>
            <h3 id={`structured-${kind}`}><Icon size={17} /> {kindMeta[kind].label} <span>{group.length}</span></h3>
            <ul>
              {group.map((item) => {
                const isSelected = selected.includes(item.id);
                return (
                  <li key={item.id}>
                    <button className="structured-select" type="button" aria-pressed={isSelected} onClick={() => toggle([item.id], item.name)}>
                      <span>{isSelected ? <Check size={14} /> : null}</span><strong>{item.name}</strong><small>{isSelected ? "Selected" : "Select"}</small>
                    </button>
                    {item.textElementId && !readOnly && <label>Edit text<input value={item.name} onChange={(event) => apply(updateElementText(elements, item.textElementId!, event.target.value), `${kindMeta[kind].label} text updated.`)} /></label>}
                    {kind !== "cluster" && kind !== "connector" && !readOnly && frames.length > 0 && <label>Section<select value={item.frameId ?? ""} onChange={(event) => apply(moveElementsToFrame(elements, item.elementIds, event.target.value || null), `${item.name} moved ${event.target.value ? "to a section" : "out of its section"}.`)}><option value="">No section</option>{frames.map((frame) => <option key={frame.id} value={frame.id}>{frame.name}</option>)}</select></label>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
