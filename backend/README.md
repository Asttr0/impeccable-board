# Impeccable Board backend (Jakarta EE 11 / WildFly)

A Java rewrite of the original Node server. It keeps the same HTTP and WebSocket
contract, renders every page with Jakarta Faces (only the encrypted canvas is a JavaScript island), and stays *blind*: it only
ever handles ciphertext.

## Layout

| Package | What it does | Jakarta EE APIs |
| --- | --- | --- |
| `com.impeccableboard` | `BoardApplication`: REST entry point at `/api` | Jakarta REST |
| `config` | `BoardConfig`: limits from environment variables | CDI |
| `room` | `Room` and `StoredEvent` entities, `RoomStore` (create, authorize, event log, delete, prune), `Capabilities` (tokens, SHA-256, constant-time compare), `RoomPruner` (hourly expiry) | JPA, JTA `@Transactional`, CDI `Startup` event, Jakarta Concurrency |
| `attachment` | `Attachment` entity, `AttachmentStore` (quota check under a pessimistic row lock), `UploadRateLimiter`, `MimeTypes` | JPA, CDI |
| `api` | `RoomResource`, `HealthResource`, exception mappers producing `{code, error, limits}` | Jakarta REST, JSON-B, JSON-P |
| `realtime` | `RoomSocket` (`/socket?room=&cap=&after=`), `RoomHub` (sessions per room), `Protocol` (wire messages) | Jakarta WebSocket, JSON-P |
| `kit` | `ProjectKit`, `KitCatalog` (built-in kits, `#{kits}`), `KitRules` (validation shared in spirit with `parseRecipe` and pinned by `shared/fixtures/project-kits.json`) | CDI, JSON-B, JSON-P |
| `spark` | `SparkCatalog`: idea-spark deck for the solo step | CDI |
| `template` | `TemplateCatalog`: canvas templates as Excalidraw element skeletons laid out from (0, 0), with a `{{topic}}` placeholder the browser fills in | CDI, JSON-P |
| `web` | Faces backing beans: `LandingBean` (`#{landing}`, view scoped: kit picker, editor, import/export, create), `ReadyBean` (`#{ready}`, one-time share links via the Flash), `NotebookPageBean` (`#{notebook}`), `ServerViewBean` (`#{serverView}`), `StepsBean`, `Icons`; `SecurityHeadersFilter` (CSP etc.), `RouteFilter` (clean URLs to Faces views) | Faces, CDI, Servlet |

## Pages (Jakarta Faces, `src/main/webapp`)

| URL | View | What it does |
| --- | --- | --- |
| `/` | `index.xhtml` | Landing hero (`HeroBean`, `css/hero.css`, `js/hero.js`, `js/splash-gate.js`) and the start form: kit picker and editor, kit JSON import/export, expiry. The topic field has no `name`, so it is never posted |
| `/ready.xhtml` | `ready.xhtml` | Share links, shown once (Faces Flash). `resources/js/ready.js` adds the browser-made key after `#` |
| `/kits` | `kits.xhtml` | Built-in project kits |
| `/privacy` | `privacy.xhtml` | Live counts of what the server stores, and what it can't see |
| `/r/{id}` | `room.xhtml` | Checks the notebook exists, then loads the canvas island (`/assets/room.js`) |
| errors | `not-found.xhtml`, `error.xhtml` | 404 and error pages |

Shared layout is `WEB-INF/templates/page.xhtml`; `resources/nb/` holds the `nb:icon` and `nb:brand` composite components; `resources/css/notebook.css` is the Notebook theme.

## HTTP API

| Method and path | Who | Result |
| --- | --- | --- |
| `GET /api/health` | anyone | status |
| `GET /api/kits`, `GET /api/kits/{id}` | anyone | built-in project kits (JSON) |
| `GET /api/sparks` | anyone | idea-spark deck `{kinds, sparks}` |
| `GET /api/templates`, `GET /api/templates/{id}` | anyone | canvas template list, and one template's element skeletons |
| `POST /api/rooms` `{expiresInHours}` | anyone | `201 {roomId, capabilities:{facilitator, editor, viewer}, expiresAt}` |
| `DELETE /api/rooms/{id}` | facilitator | deletes the room, its events and attachments, and disconnects its sockets |
| `GET /api/rooms/{id}/attachments/quota` | any member | usage and limits |
| `POST /api/rooms/{id}/attachments/{attachmentId}` | facilitator, editor | stores an encrypted envelope (`X-Attachment-Mime` header) |
| `GET /api/rooms/{id}/attachments/{attachmentId}` | any member | the envelope bytes |
| `DELETE /api/rooms/{id}/attachments/{attachmentId}` | facilitator | removes it |

Capabilities are sent as `Authorization: Bearer <capability>`.

## WebSocket

`/socket?room=<id>&cap=<capability>&after=<seq>`. On connect the server sends
`{type:"welcome", role, events:[{seq, envelope}]}` with the log after `seq`. Clients send
`{type:"event", envelope}`; the server checks the role may write to the envelope's
channel (viewers: presence only, control: facilitator only), stores it (except presence),
broadcasts `{type:"event", seq, envelope}` and acknowledges with `{type:"ack", seq, eventId}`.
At most 30 messages per second and 2 MB per message per connection.

## Running

```bash
mvn test            # unit tests
mvn wildfly:dev     # WildFly with H2, redeploys on change (build the canvas island first: npm run build in the repo root)
mvn package         # target/ROOT.war
```

The persistence unit uses the server's default datasource and creates or updates its
tables on deploy. `wildfly/configure-postgresql.cli` points the default datasource at
PostgreSQL; the Docker image runs it at build time.
