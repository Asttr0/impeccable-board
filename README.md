# Impeccable Board

Big ideas start on scrap paper.

Impeccable Board is a free, end-to-end-encrypted brainstorming notebook for student project teams. A group goes from a blank page to a plan in four steps: brainstorm solo, share all at once, group and react, then plan the project with tasks and a deadline.

## Why it is different

- **Everyone thinks first.** Solo ideas stay on each person's device until they choose to share, so the loudest person doesn't set the direction.
- **Stuck? Shake for a spark.** Random "what if…", constraint, flip-it and new-audience prompts get a quiet group going.
- **Sprint timer.** The host starts a 3 to 15 minute brainstorm round that everyone sees count down.
- **Reactions instead of votes.** Stamp notes with 🔥 💡 ❤️ 🤔; the most-loved notes glow on the board and top the list.
- **Templates.** Drop a mind map, project kickoff, SWOT, user persona, research plan or week planner onto the board.
- **Notes become tasks.** Turn selected notes into tasks with owners and due dates, set the project deadline, and export everything to your calendar (.ics) or a Markdown project brief.
- **Our own notebook UI.** A sticky-note tool, a tool dock, and a Ctrl+K command menu replace Excalidraw's menus, while every Excalidraw drawing tool still works.
- **The server is blind.** Board updates, plans, reactions and presence are encrypted in the browser. No sign-up: host, teammate and viewer links open the notebook directly.
- **The canvas has an equivalent list view** for keyboard and screen-reader use.

## Project kits

Blank notebooks are the default. Hosts can start from a group project kickoff, hackathon idea sprint, research paper plan, or class presentation kit. Kits add a tip for each step and rename the plan fields (for example "Research question" and "Working thesis"). Kits are inert, portable versioned JSON: they cannot execute code or load remote assets, and custom kits can be imported or exported without an account.

## Architecture

| Layer | Technology |
| --- | --- |
| Frontend | React 18 + TypeScript + Vite, Excalidraw canvas, Web Crypto (AES-GCM) in the browser |
| Backend | Java 21, **Jakarta EE 11** on **WildFly 42** (`backend/`) |
| API | Jakarta REST (JAX-RS) under `/api` |
| Real time | Jakarta WebSocket endpoint at `/socket` |
| Persistence | Jakarta Persistence (JPA / Hibernate) with JTA transactions; PostgreSQL in production, WildFly's built-in H2 in development |
| Services | CDI beans, Jakarta Concurrency (hourly expired-room cleanup), Servlet filters (security headers, SPA routing) |

The backend never sees board content. It authorizes capability links (it stores only their SHA-256 digests), appends opaque encrypted events to each room's log, relays them to everyone in the room over WebSocket, and stores encrypted attachments with per-room quotas and upload rate limits. See [`backend/README.md`](backend/README.md) for the code layout.

## Run locally

Requirements: Node.js 22+, Java 21+, Maven 3.9+

```bash
npm install
npm run build                     # builds the frontend into dist/
cd backend && mvn wildfly:dev     # downloads WildFly, deploys the app with an in-memory H2 database
```

Open `http://localhost:8080`.

For frontend work with hot reload, keep `mvn wildfly:dev` running and start `npm run dev` in another terminal, then open `http://localhost:5173`. Vite proxies API and WebSocket traffic to WildFly on port 8080.

## Tests

```bash
npm test                          # frontend (Vitest)
cd backend && mvn test            # backend (JUnit)
```

## Docker

```bash
docker compose up --build
```

This starts PostgreSQL and WildFly with the app at `http://localhost:8080`. The database connection is set with `DB_URL`, `DB_USER` and `DB_PASSWORD`. Persist the `impeccable-board-db` volume, terminate TLS at a trusted reverse proxy, and back up the database as part of normal operations.

To deploy on an existing WildFly instead, run `backend/wildfly/configure-postgresql.cli` against it once (see the comments in the file), then copy `backend/target/ROOT.war` into `standalone/deployments/`.

### Attachment limits

Encrypted image and file attachments are optional and need no extra service. Configure their abuse limits with environment variables:

| Variable | Default | Meaning |
| --- | ---: | --- |
| `ATTACHMENT_MAX_FILE_BYTES` | `10485760` | Maximum plaintext file size, plus a fixed 29-byte encrypted-envelope overhead on the wire. |
| `ATTACHMENT_MAX_ROOM_BYTES` | `104857600` | Maximum ciphertext bytes stored for one room. |
| `ATTACHMENT_MAX_FILES_PER_ROOM` | `50` | Maximum attachment records per room. |
| `ATTACHMENT_UPLOADS_PER_MINUTE` | `20` | Upload attempts allowed per source address and room each minute. |

Files are encrypted with the room key before upload and decrypted only in a member's browser. The server stores the opaque envelope, MIME type, ciphertext byte count, and operational timestamps; file names remain inside encrypted session state. Room deletion and expiry cascade to attachment blobs. See [`docs/encrypted-attachments.md`](docs/encrypted-attachments.md).

## Threat model

Room keys live in URL fragments and are not included in the initial HTTP request. The server authorizes role capabilities but stores only their hashes. See [SECURITY.md](SECURITY.md) for guarantees and limitations.

## Exports

The plan step exports a Markdown project brief, a calendar file with the deadline and every open task, versioned JSON, `.excalidraw`, PNG, SVG and a GitHub-issue bundle. Each task can be created from selected notes and copied as an individual issue body. Structured exports retain the topic, the plan fields, task owners, due dates, canvas element references, and an attachment manifest. Attachment bytes are intentionally not embedded: JSON and Excalidraw files mark them as encrypted references that still require the room link and key. All integration exports run in the browser and work without tokens or server configuration.

## Accessibility

Use the list button in the room header (or Ctrl+K → "Show the board as a list") to switch between the canvas and the synchronized list view. The release test procedure is documented in [`docs/accessibility-test-matrix.md`](docs/accessibility-test-matrix.md).

## Contributing

Issues and pull requests are welcome. Before proposing a large feature, open an issue explaining the user problem, privacy implications, and the smallest useful version. UI changes should preserve the system documented in `DESIGN.md` and include desktop and mobile screenshots.

## License

AGPL-3.0-only. Every self-hosted feature is intended to remain free forever.
