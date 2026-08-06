import { useEffect, useRef, useState } from "react";
import { Download, File, FileImage, LockKeyhole, Paperclip, Trash2, Upload } from "lucide-react";
import type { AttachmentQuota, RoomRole, SessionState } from "../../shared/protocol";
import { AttachmentRequestError, downloadAttachment, getAttachmentQuota, removeAttachment, uploadAttachment } from "../lib/attachments";

export function AttachmentsPanel({ roomId, roomKey, capability, role, session, updateSession }: {
  roomId: string;
  roomKey: string;
  capability: string;
  role: RoomRole;
  session: SessionState;
  updateSession: (session: SessionState) => void;
}) {
  const [quota, setQuota] = useState<AttachmentQuota | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const attachments = session.attachments ?? [];
  const canUpload = role !== "viewer" && session.phase !== "closed";

  useEffect(() => {
    let active = true;
    void getAttachmentQuota(roomId, capability)
      .then((next) => { if (active) setQuota(next); })
      .catch((cause) => { if (active) setError(messageFor(cause)); });
    return () => { active = false; };
  }, [roomId, capability]);

  async function upload(file: File | undefined) {
    if (!file || !canUpload) return;
    if (quota && file.size > quota.maxFileBytes) {
      setError(`“${file.name}” is ${formatBytes(file.size)}. This server allows ${formatBytes(quota.maxFileBytes)} per file.`);
      return;
    }
    if (quota && quota.usedBytes + file.size + 29 > quota.maxRoomBytes) {
      setError(`This room has ${formatBytes(Math.max(0, quota.maxRoomBytes - quota.usedBytes))} remaining. Choose a smaller file or ask the facilitator to remove one.`);
      return;
    }
    setBusyId("upload");
    setError("");
    try {
      const result = await uploadAttachment(roomId, roomKey, capability, file);
      const current = sessionRef.current;
      updateSession({ ...current, attachments: [...(current.attachments ?? []), result.reference] });
      setQuota(result.quota);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusyId("");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function download(reference: (typeof attachments)[number]) {
    setBusyId(reference.id);
    setError("");
    try {
      const blob = await downloadAttachment(roomId, roomKey, capability, reference);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = safeName(reference.name);
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusyId("");
    }
  }

  async function remove(id: string) {
    setBusyId(id);
    setError("");
    try {
      setQuota(await removeAttachment(roomId, capability, id));
      const current = sessionRef.current;
      updateSession({ ...current, attachments: (current.attachments ?? []).filter((item) => item.id !== id) });
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusyId("");
    }
  }

  return (
    <details className="attachments-panel">
      <summary><span><Paperclip size={16} /> Shared encrypted files</span><b>{attachments.length}</b></summary>
      <div className="attachments-panel__body">
        <div className="attachment-privacy"><LockKeyhole size={17} /><span>Encrypted in your browser. The server never receives file names or readable contents.</span></div>
        {quota && <div className="attachment-quota" aria-label={`${formatBytes(quota.usedBytes)} of ${formatBytes(quota.maxRoomBytes)} used`}><span style={{ width: `${Math.min(100, (quota.usedBytes / quota.maxRoomBytes) * 100)}%` }} /><small>{formatBytes(quota.usedBytes)} of {formatBytes(quota.maxRoomBytes)} · {quota.fileCount} of {quota.maxFilesPerRoom} files · {formatBytes(quota.maxFileBytes)} each</small></div>}
        {canUpload && <><button className="button button--ink button--wide" type="button" disabled={busyId === "upload" || Boolean(quota && quota.fileCount >= quota.maxFilesPerRoom)} onClick={() => inputRef.current?.click()}><Upload size={17} /> {busyId === "upload" ? "Encrypting and uploading…" : "Attach a file"}</button><input ref={inputRef} className="sr-only" type="file" onChange={(event) => void upload(event.target.files?.[0])} /></>}
        {canUpload && quota && quota.fileCount >= quota.maxFilesPerRoom && <p className="attachment-error" role="status">This room has reached its file-count limit. Ask the facilitator to remove an attachment before adding another.</p>}
        {!canUpload && role === "viewer" && <p className="empty-copy">Viewer links can download files but cannot upload them.</p>}
        <div className="attachment-list">
          {attachments.map((attachment) => {
            const Icon = attachment.mimeType.startsWith("image/") ? FileImage : File;
            return <div className="attachment-row" key={attachment.id}><Icon size={19} /><div><strong title={attachment.name}>{attachment.name}</strong><span>{formatBytes(attachment.size)} · referenced, not embedded</span></div><button type="button" onClick={() => void download(attachment)} disabled={busyId === attachment.id} aria-label={`Download ${attachment.name}`}><Download size={16} /></button>{role === "facilitator" && session.phase !== "closed" && <button className="attachment-delete" type="button" onClick={() => void remove(attachment.id)} disabled={busyId === attachment.id} aria-label={`Delete ${attachment.name}`}><Trash2 size={15} /></button>}</div>;
          })}
          {!attachments.length && <p className="empty-copy">No shared files yet. Images and documents stay as encrypted references and are downloaded separately from canvas exports.</p>}
        </div>
        {error && <p className="attachment-error" role="alert">{error}</p>}
      </div>
    </details>
  );
}

function messageFor(cause: unknown): string {
  if (cause instanceof AttachmentRequestError) {
    if (cause.code === "file_count_exceeded") return "This room has reached its file-count limit. Ask the facilitator to remove an attachment.";
    if (cause.code === "room_quota_exceeded") return "This room has run out of attachment storage. Choose a smaller file or ask the facilitator to remove one.";
    if (cause.code === "upload_rate_exceeded") return "Uploads are temporarily limited. Wait one minute and try again.";
  }
  return cause instanceof Error ? cause.message : "The attachment request failed.";
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function safeName(value: string): string {
  return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "attachment";
}
