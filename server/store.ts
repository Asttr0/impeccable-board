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
  CREATE TABLE IF NOT EXISTS attachments (
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    ciphertext BLOB NOT NULL,
    size INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (room_id, id)
  );
  CREATE INDEX IF NOT EXISTS idx_attachments_room ON attachments(room_id);
`);

export interface AttachmentLimits {
  maxFileBytes: number;
  maxRoomBytes: number;
  maxFilesPerRoom: number;
}

export type AttachmentQuotaCode = "file_too_large" | "room_quota_exceeded" | "file_count_exceeded";

export class AttachmentQuotaError extends Error {
  constructor(public code: AttachmentQuotaCode, message: string) {
    super(message);
    this.name = "AttachmentQuotaError";
  }
}

export interface StoredAttachment {
  id: string;
  mimeType: string;
  ciphertext: Uint8Array;
  size: number;
  createdAt: number;
}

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

export function attachmentUsage(roomId: string, limits: AttachmentLimits): AttachmentLimits & { usedBytes: number; fileCount: number } {
  const row = db.prepare(`
    SELECT COUNT(*) AS file_count, COALESCE(SUM(size), 0) AS used_bytes
    FROM attachments WHERE room_id = ?
  `).get(roomId) as { file_count: number; used_bytes: number };
  return {
    ...limits,
    usedBytes: Number(row.used_bytes),
    fileCount: Number(row.file_count)
  };
}

export function storeAttachment(
  roomId: string,
  attachmentId: string,
  mimeType: string,
  ciphertext: Uint8Array,
  limits: AttachmentLimits
): ReturnType<typeof attachmentUsage> {
  if (ciphertext.byteLength > limits.maxFileBytes + 29) {
    throw new AttachmentQuotaError("file_too_large", "This file is larger than the configured per-file limit.");
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const usage = attachmentUsage(roomId, limits);
    if (usage.fileCount >= limits.maxFilesPerRoom) {
      throw new AttachmentQuotaError("file_count_exceeded", "This room has reached its attachment count limit.");
    }
    if (usage.usedBytes + ciphertext.byteLength > limits.maxRoomBytes) {
      throw new AttachmentQuotaError("room_quota_exceeded", "This room does not have enough attachment storage remaining.");
    }
    db.prepare(`
      INSERT INTO attachments (room_id, id, mime_type, ciphertext, size, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(roomId, attachmentId, mimeType, ciphertext, ciphertext.byteLength, Date.now());
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return attachmentUsage(roomId, limits);
}

export function getAttachment(roomId: string, attachmentId: string): StoredAttachment | null {
  const row = db.prepare(`
    SELECT id, mime_type, ciphertext, size, created_at
    FROM attachments WHERE room_id = ? AND id = ?
  `).get(roomId, attachmentId) as { id: string; mime_type: string; ciphertext: Uint8Array; size: number; created_at: number } | undefined;
  return row ? {
    id: row.id,
    mimeType: row.mime_type,
    ciphertext: row.ciphertext,
    size: Number(row.size),
    createdAt: Number(row.created_at)
  } : null;
}

export function deleteAttachment(roomId: string, attachmentId: string): boolean {
  return Number(db.prepare("DELETE FROM attachments WHERE room_id = ? AND id = ?").run(roomId, attachmentId).changes) > 0;
}

export function deleteRoom(roomId: string): void {
  db.prepare("DELETE FROM rooms WHERE id = ?").run(roomId);
}

export function pruneExpiredRooms(now = Date.now()): void {
  db.prepare("DELETE FROM rooms WHERE expires_at < ?").run(now);
}
