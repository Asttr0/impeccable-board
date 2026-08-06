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
  const ciphertext = await encryptAttachment(roomId, roomKey, id, mimeType, await file.arrayBuffer());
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
  const result = await response.json() as { ciphertextSize: number; quota: AttachmentQuota };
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

export async function downloadAttachment(
  roomId: string,
  roomKey: string,
  capability: string,
  reference: AttachmentReference
): Promise<Blob> {
  const response = await fetch(endpoint(roomId, reference.id), { headers: { Authorization: `Bearer ${capability}` } });
  if (!response.ok) throw await responseError(response);
  const cleartext = await decryptAttachment(roomId, roomKey, reference.id, reference.mimeType, await response.arrayBuffer());
  return new Blob([cleartext], { type: reference.mimeType });
}

export async function removeAttachment(roomId: string, capability: string, attachmentId: string): Promise<AttachmentQuota> {
  const response = await fetch(endpoint(roomId, attachmentId), { method: "DELETE", headers: { Authorization: `Bearer ${capability}` } });
  if (!response.ok) throw await responseError(response);
  return ((await response.json()) as { quota: AttachmentQuota }).quota;
}
