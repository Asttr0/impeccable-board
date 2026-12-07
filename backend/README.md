# Impeccable Board backend (Jakarta EE 11 / WildFly)

A Java rewrite of the original Node server. It keeps the same HTTP and WebSocket
contract, so the React frontend runs on it unchanged, and it stays *blind*: it only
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
| `web` | `SecurityHeadersFilter` (CSP etc.), `SpaFallbackFilter` (serves `index.html` for app routes) | Servlet |

## HTTP API

| Method and path | Who | Result |
| --- | --- | --- |
| `GET /api/health` | anyone | status |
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
mvn wildfly:dev     # WildFly with H2, redeploys on change (build the frontend first: npm run build in the repo root)
mvn package         # target/ROOT.war
```

The persistence unit uses the server's default datasource and creates or updates its
tables on deploy. `wildfly/configure-postgresql.cli` points the default datasource at
PostgreSQL; the Docker image runs it at build time.
