import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Copy, Download, Eye, LockKeyhole, ShieldCheck, Sparkles, Upload, UsersRound, X } from "lucide-react";
import type { DecisionRecipe, RecipePhase, RoomCapabilities } from "../../shared/protocol";
import { createRoomKey, roomUrl } from "../lib/crypto";
import { builtInRecipes, cloneRecipe, parseRecipe } from "../lib/recipes";
import { Brand } from "./Brand";

interface CreatedRoom {
  roomId: string;
  capabilities: RoomCapabilities;
  key: string;
  question: string;
  expiresAt: number;
}

export function Landing() {
  const [question, setQuestion] = useState("");
  const [expiry, setExpiry] = useState(168);
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recipe, setRecipe] = useState<DecisionRecipe | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (question.trim().length < 4) return setError("Give the room a clear decision question.");
    setLoading(true);
    setError("");
    try {
      const safeRecipe = recipe ? parseRecipe(recipe) : null;
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresInHours: expiry })
      });
      if (!response.ok) throw new Error("The room could not be created.");
      const result = await response.json() as Omit<CreatedRoom, "key" | "question">;
      const key = createRoomKey();
      sessionStorage.setItem(`impeccable-board:draft:${result.roomId}`, JSON.stringify({ question: question.trim(), recipe: safeRecipe }));
      setCreated({ ...result, key, question: question.trim() });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The room could not be created.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="landing">
      <header className="landing__nav">
        <Brand />
        <a className="nav-link" href="#how-it-works">How it works</a>
        <a className="nav-link" href="https://github.com/Asttr0/impeccable-board" target="_blank" rel="noreferrer">Source</a>
        <span className="free-stamp"><Sparkles size={15} /> Free forever</span>
      </header>

      <section className="hero">
        <div className="hero__copy">
          <h1>Think alone.<br /><span>Decide together.</span></h1>
          <p>One private room takes your team from quiet ideas to a decision everyone can carry forward.</p>
          <div className="truth-line" aria-label="Product promises">
            <span><LockKeyhole size={17} /> End-to-end encrypted</span>
            <span><UsersRound size={17} /> No accounts</span>
            <span><ShieldCheck size={17} /> Self-hostable</span>
          </div>

          <form className="create-form" onSubmit={create}>
            <label htmlFor="question">What does your team need to decide?</label>
            <textarea
              id="question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Which direction should we take for the next release?"
              maxLength={240}
              rows={3}
              autoFocus
            />
            <RecipePicker recipe={recipe} setRecipe={setRecipe} question={question} setQuestion={setQuestion} />
            <div className="create-form__footer">
              <label className="expiry-select">
                <Clock3 size={17} />
                <span className="sr-only">Room expiry</span>
                <select value={expiry} onChange={(event) => setExpiry(Number(event.target.value))}>
                  <option value={24}>Expires in 1 day</option>
                  <option value={168}>Expires in 7 days</option>
                  <option value={720}>Expires in 30 days</option>
                  <option value={8760}>Expires in 1 year</option>
                </select>
              </label>
              <button className="button button--primary" disabled={loading}>
                {loading ? "Opening room…" : "Create private room"}<ArrowRight size={19} />
              </button>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
          </form>
        </div>

        <RegistrationDemo />
      </section>

      <section id="how-it-works" className="how">
        <div className="how__intro">
          <h2>Five passes.<br />One honest outcome.</h2>
          <p>The canvas is useful. The path through it is what makes Impeccable Board different.</p>
        </div>
        <ol className="phase-list">
          {[
            ["Think", "Ideas stay only on your device."],
            ["Reveal", "You choose what enters the room."],
            ["Cluster", "The group finds the pattern."],
            ["Vote", "Everyone commits a signal."],
            ["Decide", "Rationale and actions leave with you."]
          ].map(([title, copy], index) => (
            <li key={title}>
              <span className="phase-list__number">{index + 1}</span>
              <div><strong>{title}</strong><span>{copy}</span></div>
            </li>
          ))}
        </ol>
      </section>

      <footer className="landing__footer">
        <Brand compact />
        <p>AGPL-3.0 · No trackers · No feature gates</p>
      </footer>

      {created && <ShareSheet room={created} onClose={() => setCreated(null)} />}
    </main>
  );
}

const phaseLabels: Record<RecipePhase, string> = {
  "private-input": "Think guidance",
  reveal: "Reveal guidance",
  cluster: "Cluster guidance",
  vote: "Vote guidance",
  commit: "Commit guidance"
};

function RecipePicker({ recipe, setRecipe, question, setQuestion }: {
  recipe: DecisionRecipe | null;
  setRecipe: (recipe: DecisionRecipe | null) => void;
  question: string;
  setQuestion: (question: string) => void;
}) {
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function choose(id: string) {
    if (!id) {
      setRecipe(null);
      setError("");
      return;
    }
    const selected = builtInRecipes.find((candidate) => candidate.id === id);
    if (!selected) return;
    const next = cloneRecipe(selected);
    setRecipe(next);
    if (!question.trim()) setQuestion(next.questionPrompt);
    setError("");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 64 * 1024) throw new Error("Recipe files must be smaller than 64 KB.");
      const next = parseRecipe(JSON.parse(await file.text()));
      setRecipe(next);
      if (!question.trim()) setQuestion(next.questionPrompt);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That recipe could not be imported.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function update(next: DecisionRecipe) {
    try {
      setRecipe(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The recipe could not be updated.");
    }
  }

  function exportRecipe() {
    if (!recipe) return;
    const safe = parseRecipe(recipe);
    const url = URL.createObjectURL(new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safe.id || "decision-recipe"}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="recipe-picker" aria-labelledby="recipe-title">
      <div className="recipe-picker__top">
        <div><strong id="recipe-title">Session recipe</strong><span>Blank is the simple default. Recipes only add editable guidance.</span></div>
        <select value={recipe?.id ?? ""} onChange={(event) => choose(event.target.value)} aria-label="Choose a session recipe">
          <option value="">Blank decision room</option>
          {builtInRecipes.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
          {recipe && !builtInRecipes.some((candidate) => candidate.id === recipe.id) && <option value={recipe.id}>{recipe.name}</option>}
        </select>
      </div>
      <div className="recipe-picker__actions">
        <button type="button" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import JSON</button>
        <input ref={fileRef} className="sr-only" type="file" accept="application/json,.json" onChange={(event) => void importFile(event.target.files?.[0])} />
        {recipe && <button type="button" onClick={exportRecipe}><Download size={15} /> Export JSON</button>}
      </div>
      {recipe && (
        <details className="recipe-editor">
          <summary>Edit {recipe.name}</summary>
          <div className="recipe-editor__grid">
            <label>Name<input value={recipe.name} maxLength={80} onChange={(event) => update({ ...recipe, name: event.target.value })} /></label>
            <label>Votes per person<input type="number" min={1} max={10} value={recipe.voteCount} onChange={(event) => update({ ...recipe, voteCount: Number(event.target.value) })} /></label>
            <label className="recipe-editor__wide">Description<input value={recipe.description} maxLength={240} onChange={(event) => update({ ...recipe, description: event.target.value })} /></label>
            <label className="recipe-editor__wide">Question prompt<textarea rows={2} value={recipe.questionPrompt} maxLength={240} onChange={(event) => update({ ...recipe, questionPrompt: event.target.value })} /></label>
            {(Object.keys(phaseLabels) as RecipePhase[]).map((phase) => (
              <label className="recipe-editor__wide" key={phase}>{phaseLabels[phase]}<input value={recipe.phaseGuidance[phase]} maxLength={280} onChange={(event) => update({ ...recipe, phaseGuidance: { ...recipe.phaseGuidance, [phase]: event.target.value } })} /></label>
            ))}
          </div>
          <fieldset>
            <legend>Outcome fields</legend>
            {recipe.outcomeFields.map((field) => (
              <div className="recipe-outcome" key={field.id}>
                <input aria-label={`${field.id} label`} value={field.label} maxLength={60} onChange={(event) => update({ ...recipe, outcomeFields: recipe.outcomeFields.map((candidate) => candidate.id === field.id ? { ...candidate, label: event.target.value } : candidate) })} />
                <input aria-label={`${field.id} placeholder`} value={field.placeholder} maxLength={160} onChange={(event) => update({ ...recipe, outcomeFields: recipe.outcomeFields.map((candidate) => candidate.id === field.id ? { ...candidate, placeholder: event.target.value } : candidate) })} />
                <label><input type="checkbox" checked={field.required} onChange={(event) => update({ ...recipe, outcomeFields: recipe.outcomeFields.map((candidate) => candidate.id === field.id ? { ...candidate, required: event.target.checked } : candidate) })} /> Required</label>
              </div>
            ))}
          </fieldset>
        </details>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}

function RegistrationDemo() {
  return (
    <div className="demo-stage" aria-label="Illustrative Impeccable Board session">
      <div className="register-cross register-cross--one" />
      <div className="register-cross register-cross--two" />
      <div className="demo-stage__bar">
        <span>Release direction</span>
        <span className="demo-live"><i /> 5 here</span>
      </div>
      <div className="demo-phase"><b>3</b><span>Find patterns</span><em>08:42</em></div>
      <div className="demo-board">
        <div className="demo-cluster demo-cluster--coral">
          <span>Make it calmer</span><span>Less setup</span><span>Fewer tabs</span>
        </div>
        <div className="demo-cluster demo-cluster--yellow">
          <span>Keep the flow</span><span>Portable notes</span>
        </div>
        <svg className="demo-line" viewBox="0 0 240 120" aria-hidden="true"><path d="M12 94 C70 10, 156 110, 228 24" /></svg>
      </div>
      <div className="demo-cursors"><span>Sam</span><span>Noor</span></div>
      <p className="demo-caption">Illustrative session</p>
    </div>
  );
}

function ShareSheet({ room, onClose }: { room: CreatedRoom; onClose: () => void }) {
  const [copied, setCopied] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const links = [
    { role: "Facilitator", icon: ShieldCheck, note: "Controls phases and closes the room", cap: room.capabilities.facilitator },
    { role: "Editor", icon: UsersRound, note: "Draws, reveals, clusters and votes", cap: room.capabilities.editor },
    { role: "Viewer", icon: Eye, note: "Watches the room without changing it", cap: room.capabilities.viewer }
  ];

  function copy(role: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopied(role);
    window.setTimeout(() => setCopied(""), 1400);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function close() {
    dialogRef.current?.close();
    onClose();
  }

  const facilitatorUrl = roomUrl(room.roomId, room.key, room.capabilities.facilitator);
  return (
    <dialog
      ref={dialogRef}
      className="sheet-backdrop"
      aria-labelledby="share-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <section className="share-sheet">
        <div className="share-sheet__header">
          <div><h2 id="share-title">Your room is ready.</h2><p>The encryption key lives inside each link. Share with care.</p></div>
          <button className="icon-button" onClick={close} aria-label="Close share links"><X size={20} /></button>
        </div>
        <div className="share-links">
          {links.map(({ role, icon: Icon, note, cap }) => {
            const url = roomUrl(room.roomId, room.key, cap);
            return (
              <div className="share-link" key={role}>
                <Icon size={20} /><div><strong>{role} link</strong><span>{note}</span></div>
                <button onClick={() => copy(role, url)}>{copied === role ? <Check size={18} /> : <Copy size={18} />}<span>{copied === role ? "Copied" : "Copy"}</span></button>
              </div>
            );
          })}
        </div>
        <a className="button button--primary button--wide" href={facilitatorUrl}>Enter as facilitator <ArrowRight size={19} /></a>
      </section>
    </dialog>
  );
}
