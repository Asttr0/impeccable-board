import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

export interface Command { id: string; label: string; group: string; hint?: string; run: () => void }

export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return commands.filter((command) => words.every((word) => `${command.label} ${command.group}`.toLowerCase().includes(word)));
  }, [commands, query]);
  useEffect(() => { setIndex(0); }, [query]);

  function run(command?: Command) {
    if (!command) return;
    onClose();
    command.run();
  }

  return (
    <div className="palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command menu">
        <label className="palette__search">
          <Search size={18} />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type a command… (tools, templates, timer, export)"
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results[index] ? `cmd-${results[index].id}` : undefined}
            onKeyDown={(event) => {
              if (event.key === "Escape") { event.preventDefault(); onClose(); }
              if (event.key === "ArrowDown") { event.preventDefault(); setIndex((value) => Math.min(results.length - 1, value + 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setIndex((value) => Math.max(0, value - 1)); }
              if (event.key === "Enter") { event.preventDefault(); run(results[index]); }
            }} />
          <kbd>esc</kbd>
        </label>
        <ul id="palette-list" role="listbox">
          {results.length === 0 && <li className="palette__empty">Nothing matches “{query}”.</li>}
          {results.map((command, position) => (
            <li key={command.id} id={`cmd-${command.id}`} role="option" aria-selected={position === index} className={position === index ? "is-active" : ""}
              onMouseEnter={() => setIndex(position)} onMouseDown={(event) => { event.preventDefault(); run(command); }}>
              <span>{command.label}</span><small>{command.hint ?? command.group}</small>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
