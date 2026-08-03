import { describe, expect, it } from "vitest";
import { createRoomKey, decryptPayload, encryptPayload } from "../src/lib/crypto";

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
