# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: TypeScript, React and Excalidraw in the browser; a Java 21 Jakarta EE 11 service (JAX-RS, WebSocket, JPA, CDI) on WildFly with PostgreSQL, packaged with Docker Compose. The stack avoids paid services and keeps the drawing engine replaceable behind an adapter.

## Users

Small teams of roughly 2–20 people who need to brainstorm, compare alternatives, and leave a meeting with a clear decision. Guests should be able to participate without creating an account.

## Product Purpose

Impeccable Board is a completely free, self-hostable whiteboard that moves a group from private thinking to a documented decision. Success means a team can create a secure room, contribute without groupthink, collaborate visually, vote, commit a decision, assign actions, and export the complete result.

## Positioning

The primary object is the decision session rather than the canvas: private input, deliberate reveal, clustering, voting, and commitment are one encrypted workflow, and the finished rationale and actions remain portable structured data.

## Operating Context

People join through facilitator, editor, or viewer capability links. Sessions progress through private input, reveal, cluster, vote, and commit phases. The product is desktop-first, supports lightweight mobile participation, works without third-party services, and is administered by whoever runs the container.

## Capabilities and Constraints

- All self-hosted features remain free forever with no license keys, feature tiers, user limits, or proprietary hosted dependency.
- Room content is encrypted in the browser; the server persists ciphertext and operational metadata only.
- Private-phase ideas stay on their author's device until revealed.
- Exports include Excalidraw, versioned JSON, Markdown, PNG, SVG, GitHub-ready issue bodies, and Linear-compatible Markdown.
- Blank rooms are the default; inert portable JSON recipes can optionally configure prompts, guidance, vote limits, and outcome fields.
- A synchronized structured board exposes notes, frames, connectors, editing, selection, cluster movement, and voting outside the freeform canvas.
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

Application chrome and structured workflow content target WCAG 2.2 AA. Every phase, vote, decision, and action must have a keyboard-operable and screen-reader-readable representation outside the freeform canvas.
