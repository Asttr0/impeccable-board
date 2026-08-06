import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync } from "node:fs";

const dataPath = join(tmpdir(), `impeccable-board-attachments-${randomUUID()}.db`);
let store: typeof import("../server/store");

beforeAll(async () => {
  process.env.DATA_PATH = dataPath;
  store = await import("../server/store");
});

afterAll(() => {
  for (const suffix of ["", "-shm", "-wal"]) rmSync(`${dataPath}${suffix}`, { force: true });
  delete process.env.DATA_PATH;
});

describe("ciphertext attachment storage", () => {
  const limits = { maxFileBytes: 80, maxRoomBytes: 60, maxFilesPerRoom: 2 };

  it("stores only the opaque envelope and cascades deletion with its room", () => {
    const room = store.createRoom();
    const ciphertext = new Uint8Array(30).fill(7);
    ciphertext[0] = 1;
    expect(store.storeAttachment(room.roomId, "file-a", "image/png", ciphertext, limits)).toMatchObject({ usedBytes: 30, fileCount: 1 });
    expect(store.getAttachment(room.roomId, "file-a")).toMatchObject({ mimeType: "image/png", size: 30 });
    store.deleteRoom(room.roomId);
    expect(store.getAttachment(room.roomId, "file-a")).toBeNull();
  });

  it("enforces room bytes and file count transactionally", () => {
    const room = store.createRoom();
    const ciphertext = new Uint8Array(30).fill(9);
    ciphertext[0] = 1;
    store.storeAttachment(room.roomId, "file-a", "application/pdf", ciphertext, limits);
    const tooMuch = new Uint8Array(31).fill(4);
    tooMuch[0] = 1;
    expect(() => store.storeAttachment(room.roomId, "file-b", "application/pdf", tooMuch, limits)).toThrowError(/storage remaining/i);
    expect(store.attachmentUsage(room.roomId, limits)).toMatchObject({ usedBytes: 30, fileCount: 1 });
    store.storeAttachment(room.roomId, "file-b", "application/pdf", ciphertext, limits);
    expect(() => store.storeAttachment(room.roomId, "file-c", "application/pdf", new Uint8Array(30), limits)).toThrowError(/count limit/i);
  });

  it("removes attachment blobs when room expiry is pruned", () => {
    const room = store.createRoom(1);
    const ciphertext = new Uint8Array(30).fill(3);
    ciphertext[0] = 1;
    store.storeAttachment(room.roomId, "file-expiring", "text/plain", ciphertext, limits);
    store.pruneExpiredRooms(Date.now() + 2 * 60 * 60 * 1000);
    expect(store.getAttachment(room.roomId, "file-expiring")).toBeNull();
  });
});
