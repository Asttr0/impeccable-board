import type { AttachmentQuota, AttachmentReference } from "../../shared/protocol";
import { decryptAttachment, encryptAttachment } from "./crypto";

export class AttachmentRequestError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
    this.name = "AttachmentRequestError";
  }
}

async function responseError(response: Response): Promise<AttachmentRequestError> {
  try {
    const body = await response.json() as { code?: string; error?: string };
    return new AttachmentRequestError(response.status, body.code ?? "attachment_request_failed", body.error ?? "The attachment request failed.");
  } catch {
    return new AttachmentRequestError(response.status, "attachment_request_failed", "The attachment request failed.");
  }
}

function endpoint(roomId: string, suffix: string): string {
  return `/api/rooms/${encodeURIComponent(roomId)}/attachments/${suffix}`;
}

export async function getAttachmentQuota(roomId: string, capability: string): Promise<AttachmentQuota> {
  const response = await fetch(endpoint(roomId, "quota"), { headers: { Authorization: `Bearer ${capability}` } });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<AttachmentQuota>;
}

export async function uploadAttachment(
  roomId: string,
  roomKey: string,
  capability: string,
  file: File
): Promise<{ reference: AttachmentReference; quota: AttachmentQuota }> {
  const id = crypto.randomUUID();
  const mimeType = file.type.trim().toLowerCase() || "application/octet-stream";
  const result = await uploadEncryptedBytes(roomId, roomKey, capability, id, mimeType, await file.arrayBuffer());
  return {
    reference: {
      id,
      name: file.name || "Untitled attachment",
      mimeType,
      size: file.size,
      ciphertextSize: result.ciphertextSize,
      createdAt: Date.now(),
      storage: "referenced",
      embeddedInExcalidraw: false
    },
    quota: result.quota
  };
}

/** Encrypts bytes with the room key and stores them under `id`. Used for shared files and canvas images. */
export async function uploadEncryptedBytes(
  roomId: string,
  roomKey: string,
  capability: string,
  id: string,
  mimeType: string,
  cleartext: ArrayBuffer
): Promise<{ ciphertextSize: number; quota: AttachmentQuota }> {
  const ciphertext = await encryptAttachment(roomId, roomKey, id, mimeType, cleartext);
  const response = await fetch(endpoint(roomId, id), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${capability}`,
      "Content-Type": "application/octet-stream",
      "X-Attachment-Mime": mimeType
    },
    body: ciphertext.buffer
  });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<{ ciphertextSize: number; quota: AttachmentQuota }>;
}

/** Downloads and decrypts the bytes stored under `id`. */
export async function downloadDecryptedBytes(
  roomId: string,
  roomKey: string,
  capability: string,
  id: string,
  mimeType: string
): Promise<ArrayBuffer> {
  const response = await fetch(endpoint(roomId, id), { headers: { Authorization: `Bearer ${capability}` } });
  if (!response.ok) throw await responseError(response);
  return decryptAttachment(roomId, roomKey, id, mimeType, await response.arrayBuffer());
}

export async function downloadAttachment(
  roomId: string,
  roomKey: string,
  capability: string,
  reference: AttachmentReference
): Promise<Blob> {
  const cleartext = await downloadDecryptedBytes(roomId, roomKey, capability, reference.id, reference.mimeType);
  return new Blob([cleartext], { type: reference.mimeType });
}

export async function removeAttachment(roomId: string, capability: string, attachmentId: string): Promise<AttachmentQuota> {
  const response = await fetch(endpoint(roomId, attachmentId), { method: "DELETE", headers: { Authorization: `Bearer ${capability}` } });
  if (!response.ok) throw await responseError(response);
  return ((await response.json()) as { quota: AttachmentQuota }).quota;
}
