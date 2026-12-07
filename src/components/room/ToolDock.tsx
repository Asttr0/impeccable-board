import { useState } from "react";
import {
  ArrowUpRight, BookOpen, Circle, Diamond, Eraser, Frame, Hand, ImagePlus, LayoutTemplate, Minus, MousePointer2,
  Pencil, Square, StickyNote, Type, Wand2, Zap
} from "lucide-react";
import { highlighterColors } from "../../lib/notes";
import type { CanvasTemplate, TemplateId } from "../../lib/templates";
import { useView, type ViewStore } from "./viewStore";

export const drawingTools = [
  { id: "selection", label: "Select", key: "V", icon: MousePointer2 },
  { id: "hand", label: "Move around", key: "H", icon: Hand },
  { id: "freedraw", label: "Pencil", key: "P", icon: Pencil },
  { id: "rectangle", label: "Box", key: "R", icon: Square },
  { id: "ellipse", label: "Circle", key: "O", icon: Circle },
  { id: "diamond", label: "Diamond", key: "D", icon: Diamond },
  { id: "arrow", label: "Arrow", key: "A", icon: ArrowUpRight },
  { id: "line", label: "Line", key: "L", icon: Minus },
  { id: "text", label: "Text", key: "T", icon: Type },
  { id: "frame", label: "Section", key: "F", icon: Frame },
  { id: "image", label: "Image", key: "9", icon: ImagePlus },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
  { id: "laser", label: "Laser pointer", key: "K", icon: Zap }
] as const;

export function ToolDock({ store, disabled, noteColor, setNoteColor, onTool, onNote, templates, onTemplate, onSpark, onLibrary }: {
  store: ViewStore;
  disabled: boolean;
  noteColor: string;
  setNoteColor: (fill: string) => void;
  onTool: (tool: string) => void;
  onNote: () => void;
  templates: CanvasTemplate[];
  onTemplate: (id: TemplateId) => void;
  onSpark: () => void;
  onLibrary: () => void;
}) {
  const view = useView(store);
  const [open, setOpen] = useState<"" | "notes" | "templates">("");
  return (
    <nav className={`tool-dock ${disabled ? "is-disabled" : ""}`} aria-label="Drawing tools">
      <div className="tool-dock__group">
        <button className="tool tool--note" style={{ "--note": noteColor } as React.CSSProperties} onClick={onNote} disabled={disabled} title="Add a sticky note" aria-label="Add a sticky note">
          <StickyNote size={20} />
        </button>
        <button className="tool tool--swatch" onClick={() => setOpen(open === "notes" ? "" : "notes")} disabled={disabled} aria-label="Sticky note colour" aria-expanded={open === "notes"}>
          <span style={{ background: noteColor }} />
        </button>
        {open === "notes" && (
          <div className="dock-pop dock-pop--swatches" role="menu">
            {highlighterColors.map((color) => (
              <button key={color.id} role="menuitemradio" aria-checked={color.fill === noteColor} aria-label={color.label} style={{ background: color.fill }} onClick={() => { setNoteColor(color.fill); setOpen(""); }} />
            ))}
          </div>
        )}
      </div>
      <div className="tool-dock__group">
        {drawingTools.map(({ id, label, key, icon: Icon }) => (
          <button key={id} className={`tool ${view.activeTool === id ? "is-active" : ""}`} onClick={() => onTool(id)} disabled={disabled && id !== "hand" && id !== "selection" && id !== "laser"} title={`${label} (${key})`} aria-label={label} aria-pressed={view.activeTool === id}>
            <Icon size={19} />
          </button>
        ))}
      </div>
      <div className="tool-dock__group">
        <button className="tool" onClick={() => setOpen(open === "templates" ? "" : "templates")} disabled={disabled} title="Templates" aria-label="Templates" aria-expanded={open === "templates"}><LayoutTemplate size={19} /></button>
        <button className="tool tool--spark" onClick={onSpark} title="Idea spark" aria-label="Idea spark"><Wand2 size={19} /></button>
        <button className="tool" onClick={onLibrary} title="Shape library" aria-label="Shape library"><BookOpen size={19} /></button>
        {open === "templates" && (
          <div className="dock-pop dock-pop--templates" role="menu">
            <strong>Drop a template</strong>
            {templates.map((template) => (
              <button key={template.id} role="menuitem" onClick={() => { onTemplate(template.id); setOpen(""); }}>
                <span>{template.emoji}</span><b>{template.name}</b><small>{template.description}</small>
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
