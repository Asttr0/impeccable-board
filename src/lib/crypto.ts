import type { EncryptedEnvelope, EnvelopeChannel } from "../../shared/protocol";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function createRoomKey(): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
}

async function importKey(encoded: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", base64ToBytes(encoded).buffer, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptPayload(
  roomId: string,
  roomKey: string,
  channel: EnvelopeChannel,
  payload: unknown
): Promise<EncryptedEnvelope> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const createdAt = Date.now();
  const eventId = crypto.randomUUID();
  const additionalData = encoder.encode(`${roomId}:${channel}:${eventId}:${createdAt}`);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData },
    await importKey(roomKey),
    encoder.encode(JSON.stringify(payload))
  );
  return {
    version: 1,
    roomId,
    eventId,
    channel,
    nonce: bytesToBase64(nonce),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    createdAt
  };
}

export async function decryptPayload<T>(envelope: EncryptedEnvelope, roomKey: string): Promise<T> {
  const additionalData = encoder.encode(`${envelope.roomId}:${envelope.channel}:${envelope.eventId}:${envelope.createdAt}`);
  const cleartext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(envelope.nonce).buffer, additionalData },
    await importKey(roomKey),
    base64ToBytes(envelope.ciphertext).buffer
  );
  return JSON.parse(decoder.decode(cleartext)) as T;
}

export function parseRoomSecrets(): { key: string; capability: string } | null {
  const values = new URLSearchParams(location.hash.slice(1));
  const key = values.get("key");
  const capability = values.get("cap");
  return key && capability ? { key, capability } : null;
}

export function roomUrl(roomId: string, key: string, capability: string): string {
  return `${location.origin}/r/${roomId}#key=${encodeURIComponent(key)}&cap=${encodeURIComponent(capability)}`;
}
