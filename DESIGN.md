---
name: "Impeccable Board"
description: "A screen-print registration table that turns private ideas into aligned, portable decisions."
colors:
  ink: "#171a2c"
  paper: "#fffdf8"
  paper-cool: "#f4f7ff"
  cobalt: "#1946d8"
  cobalt-deep: "#0c277e"
  signal-coral: "#ff4f64"
  registration-yellow: "#ffc53d"
  decision-mint: "#00a878"
  rule-line: "#d7dced"
  muted-ink: "#60677e"
  focus-cyan: "#38c7ff"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, sans-serif"
    fontSize: "clamp(56px, 5.6vw, 82px)"
    fontWeight: 780
    lineHeight: 0.86
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Bricolage Grotesque Variable, sans-serif"
    fontSize: "clamp(42px, 5vw, 76px)"
    fontWeight: 780
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Bricolage Grotesque Variable, sans-serif"
    fontSize: "30px"
    fontWeight: 720
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Public Sans Variable, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Public Sans Variable, sans-serif"
    fontSize: "12px"
    fontWeight: 750
    lineHeight: 1.2
rounded:
  paper: "3px"
  ticket: "4px"
  clipped-label: "6px"
  control-sm: "9px"
  control: "10px"
  action: "12px"
  field-group: "14px"
  panel: "16px"
  pill: "999px"
  round: "50%"
spacing:
  xs: "5px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  panel: "22px"
  section: "30px"
  viewport-gutter: "5vw"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.action}"
    padding: "0 20px"
    height: "48px"
  button-signal:
    backgroundColor: "{colors.signal-coral}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.action}"
    padding: "0 20px"
    height: "48px"
  input-field:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "54px"
  status-pill:
    backgroundColor: "{colors.paper-cool}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "30px"
  paper-panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "30px"
---

# Design System: Impeccable Board

## Overview

**Creative North Star: "The Registration Table"**

Impeccable Board feels like a screen-printing workbench where separate impressions lock into one legible result. Cobalt surrounds clean paper; coral, yellow, and mint arrive as purposeful spot inks; registration crosses and slightly displaced labels make alignment visible without turning the interface into decoration.

The system is cool, direct, and playful, but never noisy. Dense workflow chrome stays precise and dark while writing, voting, and commitment happen on warm paper. It refuses the generic dashboard and card grid: hierarchy comes from bands, ruled lists, clipped labels, and a visible five-pass progression from private thought to public decision.

**Key Characteristics:**

- Cobalt workbench framing warm paper decision surfaces.
- Bricolage Grotesque for expressive headings; Public Sans for operational clarity.
- Coral, yellow, and mint used as phase signals rather than ambient decoration.
- Registration crosses, ink bands, ruled rows, and slight rotation create the print-shop signature.
- Keyboard-visible controls and structured workflow representations remain first-class.

## Colors

The palette pairs one saturated cobalt field with warm and cool papers, near-black ink, and three sparse spot colors whose meanings stay stable.

### Primary

- **Workbench Cobalt:** The surrounding field, active progress, numbered steps, links, and branded control accents.
- **Deep Cobalt:** Private-phase headers and the hover state for dark primary actions.

### Secondary

- **Signal Coral:** Reveal states, active phase markers, registration crosses, and urgent emphasis.
- **Registration Yellow:** Highlighted words, facilitator marks, selected ranks, and the sunlit brand stamp.

### Tertiary

- **Decision Mint:** Online presence and the committed or finalized state.

### Neutral

- **Press Ink:** Primary text, dark chrome, and the most decisive controls.
- **Warm Paper:** Main writing, modal, canvas-demo, and decision surfaces.
- **Cool Paper:** Secondary control fills and quiet application backgrounds.
- **Rule Line:** Dividers, field strokes, and list structure.
- **Muted Ink:** Supporting copy, placeholders, and lower-priority metadata.
- **Focus Cyan:** The global high-contrast keyboard focus outline.

### Named Rules

**The Spot Ink Rule.** Coral, yellow, and mint communicate a phase, state, or selected object; they do not become decorative background noise.

**The Paper-on-Workbench Rule.** Important thinking surfaces sit as warm paper against cobalt or precise dark chrome, preserving a clear boundary between workspace and decision material.

## Typography

**Display Font:** Bricolage Grotesque Variable (with sans-serif fallback)

**Body Font:** Public Sans Variable (with sans-serif fallback)

**Label Font:** Public Sans Variable (with sans-serif fallback)

**Character:** Bricolage Grotesque makes the product feel authored, sturdy, and human; Public Sans keeps controls and session metadata calm at high density. Tight display tracking gives headlines the compressed force of printed matter.

### Hierarchy

- **Display:** Heavy variable display type with a very tight line box for the landing promise; highlighted words may carry a slight registration rotation.
- **Headline:** Large, tightly tracked section and lobby statements that remain compact rather than airy.
- **Title:** Drawer and modal headings that carry the same expressive family at operational scale.
- **Body:** Public Sans for explanatory copy and workflow content, generally held to short readable measures inside panels.
- **Label:** Dense, confident control copy and metadata, often at 11–13px with weights between 700 and 800.

### Named Rules

**The Two-Voice Rule.** Use Bricolage Grotesque for ideas, outcomes, and major orientation; use Public Sans for controls, status, and explanation.

## Layout

The desktop landing viewport uses a capped 1440px frame with 5vw gutters: concise promise and room creation anchor the left while the live decision board occupies the larger right column. This first-view composition is specific to the entry surface; elsewhere the reusable grammar is a workbench framing a dominant decision surface.

The room is a full-viewport instrument: a 58px dark header, a 66px five-step phase bar, and a flexible canvas beside a 370px outcome drawer. At 1100px, expressive landing columns stack and room chrome compacts. At 780px, gutters become 20px, nonessential labels disappear, and the outcome drawer overlays the canvas at up to 94vw rather than crushing it.

Spacing is dense inside controls and deliberate between regions. Use 8–12px for control internals, 20–30px for panel interiors, and large section spacing only when moving between distinct stages of the story.

**The Outcome-First Rule.** The canvas may dominate spatially, but the current pass and the emerging decision must remain visibly structured outside it.

## Elevation & Depth

The system is flat inside the operational workflow and lifted where paper is physically separated from the cobalt bench. Structural borders and color bands do most of the work; broad blue-black shadows are reserved for the demo sheet, lobby ticket, modal sheet, private veil, and mobile overlay. Buttons use a smaller contact shadow and rise 2px on hover.

### Shadow Vocabulary

- **Panel Lift** (`0 16px 46px rgba(10, 25, 82, 0.17)`): Floating operational overlays and sheets.
- **Paper Stage** (`0 28px 80px rgba(5, 14, 54, 0.35)`): The large illustrative registration board.
- **Action Contact** (`0 8px 20px rgba(23, 26, 44, 0.22)`): Primary dark buttons.

### Named Rules

**The Lifted Paper Rule.** Use shadow only when a paper object separates from its bench or a control responds to interaction; ordinary workflow containers remain ruled and flat.

## Shapes

The form language contrasts nearly square paper artifacts with softened controls. Large paper sheets use 3–4px corners and occasional 1–2 degree rotation; inputs and compact controls use 9–12px corners; composed panels reach 14–16px. Pills are reserved for status, role, and small stamps. Circles mark people, numbered passes, live state, and registration geometry.

Clipped name labels, registration crosses, dotted paper, ruled separators, and offset ink animations are the signature shapes. They should look calibrated by hand, not distressed or nostalgic.

**The Paper Is Not a Card Rule.** Do not turn decision content into a uniform grid of floating rounded rectangles; use sheets, bands, rows, and the canvas itself.

## Components

### Buttons

- **Shape:** Sturdy softened rectangle with a 48px minimum height and 12px corners.
- **Primary:** Press Ink with white text and compact 20px horizontal padding; Signal Coral is reserved for phase-critical actions.
- **Hover / Focus:** Rise 2px using the swift registration easing; dark actions shift to Deep Cobalt and signal actions deepen to red. Every control receives the global cyan focus outline.
- **Icon:** Transparent 44px square control with 10px corners and a faint ink wash on hover.

### Chips

- **Style:** True pills with compact 30px height, strong small text, and state-specific tinting. Status chips use translucent color over dark chrome; the yellow free stamp uses solid ink-like color.
- **State:** Mint means connected or finalized, yellow means offline or facilitator authority, and neutral translucent white describes role or connection-in-progress.

### Cards / Containers

- **Corner Style:** Paper artifacts use tight 3–4px corners; modal and form panels use 16px corners.
- **Background:** Warm Paper for decision surfaces and white for dense rows or fields.
- **Shadow Strategy:** Only detached sheets receive lift; in-flow containers use Rule Line borders.
- **Border:** One-pixel rules structure lists, ballots, fields, and drawers; occasional 2px Press Ink rules begin or end a decisive section.
- **Internal Padding:** 22–30px for panels and 8–13px for dense rows.

### Inputs / Fields

- **Style:** White or transparent paper fields with 10px corners, a one-pixel Rule Line stroke, and direct labels above.
- **Focus:** Cobalt border plus a restrained translucent cobalt ring; the global cyan outline remains available for keyboard focus.
- **Error / Disabled:** Errors use dark red copy or toast surfaces. Disabled buttons retain their shape and drop to 48% opacity.

### Navigation

The landing navigation is quiet white-on-cobalt with a yellow brand mark. The room header is compact Press Ink chrome, followed immediately by a white five-step progress rail. Completed steps fill cobalt, the current step fills coral with an outer registration ring, and future steps remain ruled neutrals.

### Registration Board

The signature board is a warm, nearly square-cornered sheet with dark top chrome, a full-width phase ink band, registration crosses, dotted stock, clustered notes, clipped participant labels, and a slight physical rotation. Motion enters as short misregistration that settles into alignment with the system easing.

### Outcome Drawer

The right-side drawer is the structured companion to the freeform canvas. Its heading changes spot ink by pass—deep cobalt, coral, yellow, violet, then mint—while the body remains warm paper with explicit local-only, boundary, ballot, action, and export patterns.

## Do's and Don'ts

### Do:

- **Do** frame consequential writing and decisions as warm paper on a cobalt or dark workbench.
- **Do** keep the five passes visible and give the current pass one unmistakable spot-ink signal.
- **Do** use registration crosses, ruled rows, clipped labels, and slight controlled rotation to reinforce the print-table world.
- **Do** preserve a keyboard-operable structured representation of every phase, vote, decision, and action outside the canvas.
- **Do** keep private-state boundaries explicit in both language and surface treatment.

### Don't:

- **Don't** replace the registration-table grammar with a generic dashboard, KPI tiles, or a uniform card grid.
- **Don't** scatter coral, yellow, and mint decoratively; each spot ink must carry state or workflow meaning.
- **Don't** soften every surface into the same large radius or shadow treatment.
- **Don't** let playful print details obscure operational labels, focus visibility, or privacy truth.
- **Don't** imply testimonials, usage metrics, or commercial proof that the product does not have.
