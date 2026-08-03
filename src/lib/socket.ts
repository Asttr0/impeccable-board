import type { EncryptedEnvelope, EnvelopeChannel, RoomRole } from "../../shared/protocol";
import { decryptPayload, encryptPayload } from "./crypto";

export type DecryptedEvent = { channel: EnvelopeChannel; payload: unknown; seq: number };

export class RoomSocket {
  private socket?: WebSocket;
  private lastSequence = 0;
  private queue: EncryptedEnvelope[] = [];
  private stopped = false;
  private reconnectTimer?: number;

  constructor(
    private roomId: string,
    private roomKey: string,
    private capability: string,
    private onStatus: (status: "connecting" | "online" | "offline", queued: number) => void,
    private onRole: (role: RoomRole) => void,
    private onEvent: (event: DecryptedEvent) => void,
    private onError: (message: string) => void
  ) {}

  connect(): void {
    this.stopped = false;
    this.open();
  }

  close(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.socket?.close();
  }

  private open(): void {
    this.onStatus("connecting", this.queue.length);
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const url = `${scheme}://${location.host}/socket?room=${encodeURIComponent(this.roomId)}&cap=${encodeURIComponent(this.capability)}&after=${this.lastSequence}`;
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => {
      this.onStatus("online", this.queue.length);
      for (const envelope of this.queue) this.socket?.send(JSON.stringify({ type: "event", envelope }));
      this.queue = [];
      this.onStatus("online", 0);
    });
    this.socket.addEventListener("message", (event) => void this.receive(String(event.data)));
    this.socket.addEventListener("close", () => {
      if (this.stopped) return;
      this.onStatus("offline", this.queue.length);
      this.reconnectTimer = window.setTimeout(() => this.open(), 1500);
    });
    this.socket.addEventListener("error", () => this.onStatus("offline", this.queue.length));
  }

  private async receive(raw: string): Promise<void> {
    try {
      const message = JSON.parse(raw) as {
        type: string;
        role?: RoomRole;
        seq?: number;
        message?: string;
        events?: Array<{ seq: number; envelope: EncryptedEnvelope }>;
        envelope?: EncryptedEnvelope;
      };
      if (message.type === "welcome" && message.role) {
        this.onRole(message.role);
        for (const item of message.events ?? []) await this.decode(item.envelope, item.seq);
        return;
      }
      if (message.type === "event" && message.envelope) await this.decode(message.envelope, message.seq ?? 0);
      if (message.type === "ack" && message.seq) this.lastSequence = Math.max(this.lastSequence, message.seq);
      if (message.type === "error") this.onError(message.message ?? "The room rejected an update.");
    } catch {
      this.onError("An encrypted update could not be opened with this room link.");
    }
  }

  private async decode(envelope: EncryptedEnvelope, seq: number): Promise<void> {
    const payload = await decryptPayload(envelope, this.roomKey);
    if (seq) this.lastSequence = Math.max(this.lastSequence, seq);
    this.onEvent({ channel: envelope.channel, payload, seq });
  }

  async send(channel: EnvelopeChannel, payload: unknown): Promise<void> {
    const envelope = await encryptPayload(this.roomId, this.roomKey, channel, payload);
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "event", envelope }));
    else {
      this.queue.push(envelope);
      this.onStatus("offline", this.queue.length);
    }
  }
}
