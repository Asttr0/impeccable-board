import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { EncryptedEnvelope, RoomCapabilities, RoomRole } from "../shared/protocol.js";

const DATA_PATH = process.env.DATA_PATH ?? "./data/impeccable-board.db";
mkdirSync(dirname(DATA_PATH), { recursive: true });

const db = new DatabaseSync(DATA_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    facilitator_hash TEXT NOT NULL,
    editor_hash TEXT NOT NULL,
    viewer_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    finalized INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    envelope TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_room_seq ON events(room_id, seq);
`);

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function token(): string {
  return randomBytes(32).toString("base64url");
}

function safeDigestEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createRoom(expiresInHours = 168): { roomId: string; capabilities: RoomCapabilities; expiresAt: number } {
  const roomId = randomUUID();
  const capabilities = { facilitator: token(), editor: token(), viewer: token() };
  const createdAt = Date.now();
  const boundedHours = Math.min(Math.max(expiresInHours, 1), 24 * 365);
  const expiresAt = createdAt + boundedHours * 60 * 60 * 1000;
  db.prepare(`
    INSERT INTO rooms (id, facilitator_hash, editor_hash, viewer_hash, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    roomId,
    digest(capabilities.facilitator),
    digest(capabilities.editor),
    digest(capabilities.viewer),
    createdAt,
    expiresAt
  );
  return { roomId, capabilities, expiresAt };
}

export function authorize(roomId: string, capability: string): RoomRole | null {
  const room = db.prepare(`
    SELECT facilitator_hash, editor_hash, viewer_hash, expires_at
    FROM rooms WHERE id = ?
  `).get(roomId) as Record<string, string | number> | undefined;
  if (!room || Number(room.expires_at) < Date.now()) return null;
  const candidate = digest(capability);
  if (safeDigestEqual(candidate, String(room.facilitator_hash))) return "facilitator";
  if (safeDigestEqual(candidate, String(room.editor_hash))) return "editor";
  if (safeDigestEqual(candidate, String(room.viewer_hash))) return "viewer";
  return null;
}

export function appendEvent(roomId: string, envelope: EncryptedEnvelope): number {
  const result = db.prepare(`
    INSERT INTO events (room_id, envelope, created_at) VALUES (?, ?, ?)
  `).run(roomId, JSON.stringify(envelope), Date.now());
  return Number(result.lastInsertRowid);
}

export function eventsAfter(roomId: string, after: number): Array<{ seq: number; envelope: EncryptedEnvelope }> {
  const rows = db.prepare(`
    SELECT seq, envelope FROM events WHERE room_id = ? AND seq > ? ORDER BY seq ASC LIMIT 10000
  `).all(roomId, after) as Array<{ seq: number; envelope: string }>;
  return rows.map((row) => ({ seq: row.seq, envelope: JSON.parse(row.envelope) as EncryptedEnvelope }));
}

export function deleteRoom(roomId: string): void {
  db.prepare("DELETE FROM rooms WHERE id = ?").run(roomId);
}

export function pruneExpiredRooms(): void {
  db.prepare("DELETE FROM rooms WHERE expires_at < ?").run(Date.now());
}
