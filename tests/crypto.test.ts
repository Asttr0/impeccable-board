import { describe, expect, it } from "vitest";
import { createRoomKey, decryptAttachment, decryptPayload, encryptAttachment, encryptPayload } from "../src/lib/crypto";

describe("encrypted envelopes", () => {
  it("round-trips room content and does not store plaintext", async () => {
    const key = createRoomKey();
    const payload = { decision: "Ship the private room" };
    const envelope = await encryptPayload("room-id", key, "session", payload);
    expect(envelope.ciphertext).not.toContain(payload.decision);
    await expect(decryptPayload(envelope, key)).resolves.toEqual(payload);
  });

  it("rejects the wrong room key", async () => {
    const envelope = await encryptPayload("room-id", createRoomKey(), "scene", { text: "secret" });
    await expect(decryptPayload(envelope, createRoomKey())).rejects.toBeDefined();
  });
});

describe("encrypted attachment envelopes", () => {
  it("round-trips file bytes without exposing plaintext", async () => {
    const key = createRoomKey();
    const cleartext = new TextEncoder().encode("private launch diagram").buffer;
    const envelope = await encryptAttachment("room-a", key, "attachment-a", "text/plain", cleartext);
    expect(new TextDecoder().decode(envelope)).not.toContain("private launch diagram");
    const opened = await decryptAttachment("room-a", key, "attachment-a", "text/plain", envelope.buffer);
    expect(new TextDecoder().decode(opened)).toBe("private launch diagram");
  });

  it("rejects tampering, cross-room replay, and metadata substitution", async () => {
    const key = createRoomKey();
    const envelope = await encryptAttachment("room-a", key, "attachment-a", "image/png", new Uint8Array([1, 2, 3]).buffer);
    const tampered = envelope.slice();
    tampered[tampered.length - 1] ^= 1;
    await expect(decryptAttachment("room-a", key, "attachment-a", "image/png", tampered.buffer)).rejects.toBeDefined();
    await expect(decryptAttachment("room-b", key, "attachment-a", "image/png", envelope.buffer)).rejects.toBeDefined();
    await expect(decryptAttachment("room-a", key, "attachment-a", "image/jpeg", envelope.buffer)).rejects.toBeDefined();
  });
});
