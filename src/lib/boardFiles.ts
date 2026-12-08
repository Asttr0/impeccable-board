/** Helpers for the images people put on the canvas (Excalidraw "binary files"). */

export interface BoardFile {
  id: string;
  mimeType: string;
  dataURL: string;
  created: number;
}

export function dataUrlToBytes(dataURL: string): { mimeType: string; bytes: Uint8Array<ArrayBuffer> } {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataURL);
  if (!match) throw new Error("This image could not be read.");
  const mimeType = (match[1] || "application/octet-stream").toLowerCase();
  if (!match[2]) return { mimeType, bytes: new TextEncoder().encode(decodeURIComponent(match[3])) as Uint8Array<ArrayBuffer> };
  const binary = atob(match[3]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return { mimeType, bytes };
}

export function bytesToDataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  // Chunked so large images don't overflow the argument limit of fromCharCode.
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/** Files Excalidraw holds that this client has not seen before (so it added them itself). */
export function unseenFiles(files: Record<string, BoardFile> | null | undefined, seen: ReadonlySet<string>): BoardFile[] {
  return Object.values(files ?? {}).filter((file) => file?.id && file.dataURL && !seen.has(file.id));
}

/** Only the files that the given elements actually draw. */
export function filesFor(elements: readonly { type?: string; fileId?: string | null }[], files: Record<string, BoardFile> | null | undefined): Record<string, BoardFile> {
  const out: Record<string, BoardFile> = {};
  for (const element of elements) {
    if (element.type === "image" && element.fileId && files?.[element.fileId]) out[element.fileId] = files[element.fileId];
  }
  return out;
}
