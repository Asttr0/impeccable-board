import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import type { EncryptedEnvelope, EnvelopeChannel, RoomRole } from "../shared/protocol.js";
import {
  appendEvent, attachmentUsage, AttachmentQuotaError, authorize, createRoom, deleteAttachment,
  deleteRoom, eventsAfter, getAttachment, pruneExpiredRooms, storeAttachment, type AttachmentLimits
} from "./store.js";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";
const DIST = resolve(process.env.STATIC_DIR ?? "./dist");
const MAX_BODY = 16 * 1024;
const MAX_MESSAGE = 2 * 1024 * 1024;

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const ATTACHMENT_LIMITS: AttachmentLimits = {
  maxFileBytes: positiveInteger(process.env.ATTACHMENT_MAX_FILE_BYTES, 10 * 1024 * 1024),
  maxRoomBytes: positiveInteger(process.env.ATTACHMENT_MAX_ROOM_BYTES, 100 * 1024 * 1024),
  maxFilesPerRoom: positiveInteger(process.env.ATTACHMENT_MAX_FILES_PER_ROOM, 50)
};
const ATTACHMENT_UPLOADS_PER_MINUTE = positiveInteger(process.env.ATTACHMENT_UPLOADS_PER_MINUTE, 20);
const attachmentUploadTimes = new Map<string, number[]>();

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin"
};

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...securityHeaders });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of req) {
    body += String(chunk);
    if (body.length > MAX_BODY) throw new Error("Request too large");
  }
  return body ? JSON.parse(body) as Record<string, unknown> : {};
}

async function readBinary(req: IncomingMessage, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(req.headers["content-length"] ?? 0);
  if (declared > maxBytes) throw new HttpError(413, "file_too_large", "This encrypted file exceeds the configured per-file limit.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += bytes.byteLength;
    if (size > maxBytes) throw new HttpError(413, "file_too_large", "This encrypted file exceeds the configured per-file limit.");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, size);
}

function attachmentMime(req: IncomingMessage): string {
  const raw = req.headers["x-attachment-mime"];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase() ?? "";
  return value.length <= 120 && /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(value)
    ? value
    : "application/octet-stream";
}

function uploadRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (attachmentUploadTimes.get(key) ?? []).filter((time) => now - time < 60_000);
  if (recent.length >= ATTACHMENT_UPLOADS_PER_MINUTE) {
    attachmentUploadTimes.set(key, recent);
    return true;
  }
  recent.push(now);
  attachmentUploadTimes.set(key, recent);
  return false;
}

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".map": "application/json"
};

function serveApp(req: IncomingMessage, res: ServerResponse): void {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  const requested = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, requested === "/" ? "index.html" : requested);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  if (!existsSync(file)) return json(res, 404, { error: "Frontend has not been built" });
  res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream", ...securityHeaders });
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (req.method === "GET" && url.pathname === "/api/health") {
      return json(res, 200, { status: "ok", version: "0.1.0", storage: "sqlite-ciphertext" });
    }
    if (req.method === "POST" && url.pathname === "/api/rooms") {
      const body = await readJson(req);
      const expiresInHours = typeof body.expiresInHours === "number" ? body.expiresInHours : 168;
      return json(res, 201, createRoom(expiresInHours));
    }
    const quotaMatch = url.pathname.match(/^\/api\/rooms\/([a-f0-9-]+)\/attachments\/quota$/i);
    if (req.method === "GET" && quotaMatch) {
      const capability = req.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "";
      if (!authorize(quotaMatch[1], capability)) return json(res, 403, { error: "A valid room capability is required." });
      return json(res, 200, attachmentUsage(quotaMatch[1], ATTACHMENT_LIMITS));
    }
    const attachmentMatch = url.pathname.match(/^\/api\/rooms\/([a-f0-9-]+)\/attachments\/([a-f0-9-]+)$/i);
    if (attachmentMatch) {
      const [, roomId, attachmentId] = attachmentMatch;
      const capability = req.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "";
      const role = authorize(roomId, capability);
      if (!role) return json(res, 403, { error: "A valid room capability is required." });
      if (req.method === "POST") {
        if (role === "viewer") return json(res, 403, { error: "Viewer links cannot upload attachments." });
        const rateKey = `${req.socket.remoteAddress ?? "unknown"}:${roomId}`;
        if (uploadRateLimited(rateKey)) throw new HttpError(429, "upload_rate_exceeded", "Too many uploads. Wait a minute and try again.");
        const ciphertext = await readBinary(req, ATTACHMENT_LIMITS.maxFileBytes + 29);
        if (ciphertext.byteLength < 30 || ciphertext[0] !== 1) throw new HttpError(400, "invalid_envelope", "The attachment is not a supported encrypted envelope.");
        const quota = storeAttachment(roomId, attachmentId, attachmentMime(req), ciphertext, ATTACHMENT_LIMITS);
        return json(res, 201, { attachmentId, ciphertextSize: ciphertext.byteLength, quota });
      }
      if (req.method === "GET") {
        const attachment = getAttachment(roomId, attachmentId);
        if (!attachment) return json(res, 404, { error: "Attachment not found." });
        res.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Length": attachment.size,
          "Cache-Control": "private, no-store",
          "Content-Disposition": "attachment",
          "X-Attachment-Mime": attachment.mimeType,
          ...securityHeaders
        });
        res.end(Buffer.from(attachment.ciphertext));
        return;
      }
      if (req.method === "DELETE") {
        if (role !== "facilitator") return json(res, 403, { error: "Facilitator capability required." });
        if (!deleteAttachment(roomId, attachmentId)) return json(res, 404, { error: "Attachment not found." });
        return json(res, 200, { deleted: true, quota: attachmentUsage(roomId, ATTACHMENT_LIMITS) });
      }
    }
    const roomMatch = url.pathname.match(/^\/api\/rooms\/([a-f0-9-]+)$/i);
    if (req.method === "DELETE" && roomMatch) {
      const capability = req.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "";
      if (authorize(roomMatch[1], capability) !== "facilitator") return json(res, 403, { error: "Facilitator capability required" });
      deleteRoom(roomMatch[1]);
      return json(res, 200, { deleted: true });
    }
    if (url.pathname.startsWith("/api/")) return json(res, 404, { error: "Not found" });
    serveApp(req, res);
  } catch (error) {
    if (error instanceof AttachmentQuotaError) {
      const status = error.code === "file_too_large" ? 413 : 409;
      return json(res, status, { code: error.code, error: error.message, limits: ATTACHMENT_LIMITS });
    }
    if (error instanceof HttpError) return json(res, error.status, { code: error.code, error: error.message, limits: ATTACHMENT_LIMITS });
    json(res, 400, { error: error instanceof Error ? error.message : "Invalid request" });
  }
});

interface Client extends WebSocket {
  roomId?: string;
  role?: RoomRole;
  eventTimes?: number[];
}

const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname !== "/socket") return socket.destroy();
  const roomId = url.searchParams.get("room") ?? "";
  const capability = url.searchParams.get("cap") ?? "";
  const role = authorize(roomId, capability);
  if (!role) return socket.destroy();
  sockets.handleUpgrade(req, socket, head, (ws) => {
    const client = ws as Client;
    client.roomId = roomId;
    client.role = role;
    client.eventTimes = [];
    sockets.emit("connection", client, req);
  });
});

function broadcast(roomId: string, payload: unknown, except?: WebSocket): void {
  const serialized = JSON.stringify(payload);
  for (const peer of sockets.clients as Set<Client>) {
    if (peer !== except && peer.roomId === roomId && peer.readyState === WebSocket.OPEN) peer.send(serialized);
  }
}

function maySend(role: RoomRole, channel: EnvelopeChannel): boolean {
  if (role === "viewer") return channel === "presence";
  if (channel === "control") return role === "facilitator";
  return true;
}

sockets.on("connection", (client: Client, req) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const after = Math.max(0, Number(url.searchParams.get("after") ?? 0));
  client.send(JSON.stringify({ type: "welcome", role: client.role, events: eventsAfter(client.roomId!, after) }));

  client.on("message", (raw) => {
    try {
      const now = Date.now();
      client.eventTimes = (client.eventTimes ?? []).filter((time) => now - time < 1000);
      if (client.eventTimes.length >= 30) return client.send(JSON.stringify({ type: "error", message: "Slow down and try again." }));
      client.eventTimes.push(now);
      const message = JSON.parse(raw.toString()) as { type: string; envelope?: EncryptedEnvelope };
      if (message.type !== "event" || !message.envelope || message.envelope.roomId !== client.roomId) return;
      if (!maySend(client.role!, message.envelope.channel)) {
        return client.send(JSON.stringify({ type: "error", message: "This link cannot perform that action." }));
      }
      if (message.envelope.channel === "presence") {
        broadcast(client.roomId!, { type: "event", seq: 0, envelope: message.envelope }, client);
        return;
      }
      const seq = appendEvent(client.roomId!, message.envelope);
      broadcast(client.roomId!, { type: "event", seq, envelope: message.envelope }, client);
      client.send(JSON.stringify({ type: "ack", seq, eventId: message.envelope.eventId }));
    } catch {
      client.send(JSON.stringify({ type: "error", message: "Unreadable update." }));
    }
  });

  client.on("close", () => broadcast(client.roomId!, { type: "peer-left" }, client));
});

pruneExpiredRooms();
setInterval(pruneExpiredRooms, 60 * 60 * 1000).unref();
server.listen(PORT, HOST, () => console.log(`Impeccable Board listening on http://${HOST}:${PORT}`));
