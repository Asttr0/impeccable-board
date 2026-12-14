---
name: "Impeccable Board"
description: "A shared student notebook: dot-grid paper, highlighter colours, washi tape and handwriting, wrapped around an Excalidraw canvas."
colors:
  ink: "#2b2d42"
  ink-soft: "#4a4e69"
  paper: "#fffdf7"
  paper-warm: "#fbf7ee"
  rule: "#d8e3f0"
  margin-red: "#f28b82"
  line: "#e4dccb"
  muted: "#74708a"
  highlighter-yellow: "#fff3a3"
  highlighter-yellow-strong: "#ffe14d"
  highlighter-pink: "#ffc8de"
  highlighter-pink-strong: "#ff7eb6"
  highlighter-green: "#c8f0d0"
  highlighter-green-strong: "#3fbf7f"
  highlighter-blue: "#c6e4ff"
  highlighter-blue-strong: "#4a90e2"
  highlighter-purple: "#ddd2ff"
  highlighter-orange: "#ffd9b3"
  danger: "#d64550"
typography:
  hand:
    fontFamily: "Caveat Variable, cursive"
    use: "Headings, sticky-note text, step tabs, plan field labels"
    fontWeight: 700
  body:
    fontFamily: "Public Sans Variable, sans-serif"
    fontSize: "13–14px"
    lineHeight: 1.5
  label:
    fontFamily: "Public Sans Variable, sans-serif"
    fontSize: "11–12px"
    fontWeight: 750–850
shapes:
  sticky-note: "3px 3px 14px 3px (one dog-eared corner)"
  control: "9–12px"
  panel: "14–18px"
  pill: "999px"
elevation:
  hard-offset: "3px 3px 0 ink (controls, dock, cards); 6–10px for hero sheets"
  soft-note: "0 6px 14px rgba(78,62,33,.12) under sticky notes"
---

# Design system: the notebook

The app is a shared notebook for student project groups. Everything should feel like a well-used paper notebook on a desk: cream dot-grid paper, highlighter colours, strips of washi tape, a red margin line and handwritten headings. It should be cozy and playful but still crisp and readable, never grungy.

Excalidraw draws the canvas, but none of its own chrome shows. Our tool dock, step tabs, notebook panel, command menu and overlays replace it, so the product doesn't look like Excalidraw.

## Colour

- **Ink** (`#2b2d42`) is the only stroke and text colour for chrome. Borders are 1.5–2px ink lines.
- **Paper** surfaces are warm cream (`#fffdf7`, `#fbf7ee`), never pure white, except for fields and stamps where white means "write here".
- **Highlighters** carry meaning:
  - Yellow: the current or active item.
  - Pink: sharing.
  - Green: done, connected or private.
  - Blue: planning and dates.
  - Purple: sparks and timers.
  - Orange: warnings such as a close deadline.
- Each step tab and the panel's washi tape take that step's highlighter: Solo is yellow, Share is pink, Group is green, and Plan is blue.
- **Danger** red is only for overdue dates, time's-up and errors.

## Type

- **Caveat** (handwriting) is for things a student would write: headings, the question, note text, step names and field labels.
- **Public Sans** is for anything you operate: buttons, chips, hints and inputs.
- Highlight a heading by painting a highlighter band behind its lower half (`linear-gradient(transparent 60%, highlighter 60%)`). Never underline it.

## Shapes and depth

- Sticky notes have one dog-eared corner (`3px 3px 14px 3px`), a slight rotation of ±1–2°, and a soft drop shadow.
- Controls, the dock, popovers, the spark card and the command menu use a **hard offset shadow** in ink (`3px 3px 0`). That is the signature depth cue. Pressing a button moves it into its shadow.
- Washi tape strips (striped, semi-transparent, rotated 3–5°) pin important paper: the create form, the lobby card, panel headings and the spark card.
- The canvas background is a dot grid that pans and zooms with the board. The panel has a red margin line, and long-form fields are ruled.

## Layout

- **Header (56px):** brand, the question written in hand and highlighted, then the sprint timer, deadline countdown, connection, people, role, the Ctrl+K button, list view and the panel toggle.
- **Step tabs (50px):** these look like notebook dividers. The active tab rises and fills with its highlighter. The host's "Next step" button sits on the right.
- **Canvas:** the tool dock floats on the left, made of three groups: sticky note and colour, drawing tools, and templates, spark and library. Excalidraw's style panel appears only for a selection and is restyled to match.
- **Notebook panel (380px)** on the right holds the step's heading, tip and tools. Below 780px it overlays the canvas.

## Components

- **Sticky note:** a rectangle `note-<id>` with a bound text label `text-<id>`, filled with a highlighter and with no stroke.
- **Stamp picker:** a pill above the selected note offering 🔥 💡 ❤️ 🤔. Your own stamp is filled yellow.
- **Stamp row:** small white pills at a note's bottom-right corner. The top three notes with 2+ stamps get a pulsing yellow/pink glow.
- **Spark card:** a white index card with purple tape, a handwritten prompt, and "Shake again" or "Pin" buttons.
- **Sprint chip:** dashed when idle, purple when running, orange and pulsing in the last 30 seconds, and red with a wiggle when time is up.

## Do and don't

- **Do** keep every step, plan field and task usable from the keyboard and the list view outside the canvas.
- **Do** keep the "only on this device" boundary obvious during the solo step.
- **Don't** add Excalidraw's own toolbar, menu or help button back.
- **Don't** scatter highlighters decoratively on chrome. Each one means a step or a state.
- **Don't** let the handwriting font go below about 20px. Use Public Sans for small text.

## Hackathon idea sprint

The sprint borrows the landing hero's language instead of the notebook's: big black display type that rises out of masks, mono eyebrows with a red slash, the red pen as the one accent, the ink pill (label plus red disc) for the host's next step, and the pen button that fills with ink on hover. Hard offset shadows stay.

- Each phase opens with a full-screen ink curtain that closes into a circle, as the opening scene does. The first one reveals the theme.
- One action per screen. The host sees a single "next" pill; everyone else sees no controls they can't use.
- Labels are cut to what the eye needs: the stepper, the theme tag, "Your ideas", "Pick one."
- Code lives in `src/components/sprint/SprintRoom.tsx`, `src/lib/sprint.ts` and `src/sprint.css`.
