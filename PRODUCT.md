# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: Jakarta Faces pages and a Java 21 Jakarta EE 11 service (Faces, JAX-RS, WebSocket, JPA, CDI) on WildFly, with TypeScript, React and Excalidraw only for the encrypted canvas in the browser with PostgreSQL, packaged with Docker Compose. The stack avoids paid services and keeps the drawing engine replaceable behind an adapter.

## Users

College and university students working in groups of roughly 2–8 who need to brainstorm a project topic, organise ideas, and leave with a plan, roles and deadlines. Everyone should be able to join from a link in a group chat without creating an account.

## Product Purpose

Impeccable Board is a free, self-hostable brainstorming notebook that moves a student group from private thinking to a shared project plan. Success means a group can open a notebook, contribute without groupthink, get unstuck with prompts, react to the best ideas, turn notes into tasks with owners and due dates, and export the plan.

## Positioning

The primary object is the decision session rather than the canvas: solo brainstorming, deliberate sharing, grouping with reactions, and planning are one encrypted workflow, and the finished plan and tasks remain portable structured data.

## Operating Context

People join through facilitator, editor, or viewer capability links. Sessions progress through solo, share, group and plan steps. There is no voting. The product is desktop-first, supports lightweight mobile participation, works without third-party services, and is administered by whoever runs the container.

## Capabilities and Constraints

- All self-hosted features remain free forever with no license keys, feature tiers, user limits, or proprietary hosted dependency.
- Room content is encrypted in the browser; the server persists ciphertext and operational metadata only.
- Private-phase ideas stay on their author's device until revealed.
- Exports include Excalidraw, versioned JSON, Markdown, PNG, SVG, GitHub-ready issue bodies, and Linear-compatible Markdown.
- Blank rooms are the default; inert portable JSON project kits can optionally configure prompts, step tips, and plan field labels.
- A synchronized structured board exposes notes, frames, connectors, editing, selection, and section movement outside the freeform canvas.
- Optional image and file attachments are encrypted before upload, remain referenced rather than embedded in exports, and require no storage service beyond the default PostgreSQL database.
- The first release uses capability links instead of accounts or recoverable passwords.
- The application ships under AGPL-3.0 while preserving third-party licenses and notices.
- The MVP excludes chat, calls, comments, AI, arbitrary embeds, workspaces, and a template marketplace.

## Brand Commitments

The interface must be cool, simple, eye-catching, and playful without becoming noisy. It should feel like a focused creative studio rather than an enterprise dashboard. Product language is direct, human, and honest about privacy boundaries.

## Evidence on Hand

There are no customer claims, testimonials, usage metrics, screenshots, or final brand assets. Demonstration content must be labeled as illustrative and no commercial claims may be invented.

## Product Principles

- The outcome matters more than the drawing surface.
- Privacy boundaries must be visible and truthful.
- A guest should understand the room without onboarding documentation.
- Self-hosting should require one container and one persistent volume.
- Structured exports prevent vendor lock-in.

## Accessibility & Inclusion

Application chrome and structured workflow content target WCAG 2.2 AA. Every step, plan field, and task must have a keyboard-operable and screen-reader-readable representation outside the freeform canvas.
