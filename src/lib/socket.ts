import type { EncryptedEnvelope, EnvelopeChannel, RoomRole } from "../../shared/protocol";
import { decryptPayload, encryptPayload } from "./crypto";

export type DecryptedEvent = { channel: EnvelopeChannel; payload: unknown; seq: number };

/** What the socket tells the room about problems. Only `fatal` ones are worth interrupting people for. */
export type SocketProblem =
  | { kind: "rate-limited" }
  | { kind: "undecryptable" }
  | { kind: "fatal"; message: string };

/** Queued updates are sent at most this often after reconnecting, so a backlog never trips the server's rate limit. */
const DRAIN_INTERVAL_MS = 60;

export class RoomSocket {
  private socket?: WebSocket;
  private lastSequence = 0;
  private queue: EncryptedEnvelope[] = [];
  private stopped = false;
  private reconnectTimer?: number;
  private drainTimer?: number;
  private retryDelay = 1000;
  /** Incoming messages are handled one at a time, in order, even though decrypting is async. */
  private inbox: Promise<void> = Promise.resolve();

  constructor(
    private roomId: string,
    private roomKey: string,
    private capability: string,
    private onStatus: (status: "connecting" | "online" | "offline", queued: number) => void,
    private onRole: (role: RoomRole) => void,
    private onEvent: (event: DecryptedEvent) => void,
    private onProblem: (problem: SocketProblem) => void,
    private onPeerLeft: () => void = () => undefined
  ) {}

  get isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  connect(): void {
    this.stopped = false;
    this.open();
  }

  close(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.drainTimer) clearTimeout(this.drainTimer);
    this.socket?.close();
  }

  private open(): void {
    this.onStatus("connecting", this.queue.length);
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const url = `${scheme}://${location.host}/socket?room=${encodeURIComponent(this.roomId)}&cap=${encodeURIComponent(this.capability)}&after=${this.lastSequence}`;
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.addEventListener("open", () => {
      this.retryDelay = 1000;
      this.onStatus("online", this.queue.length);
      this.drain();
    });
    socket.addEventListener("message", (event) => {
      const raw = String(event.data);
      this.inbox = this.inbox.then(() => this.receive(raw));
    });
    socket.addEventListener("close", () => {
      if (this.stopped || this.socket !== socket) return;
      this.onStatus("offline", this.queue.length);
      // Back off gently while the network is down, but come back quickly after a blip.
      this.reconnectTimer = window.setTimeout(() => this.open(), this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 1.6, 8000);
    });
    socket.addEventListener("error", () => this.onStatus("offline", this.queue.length));
  }

  /** Sends queued updates in order, paced so a long offline backlog is not rejected as spam. */
  private drain(): void {
    if (this.drainTimer) return;
    const step = () => {
      this.drainTimer = undefined;
      if (!this.isOpen) return;
      const envelope = this.queue.shift();
      if (envelope) this.socket?.send(JSON.stringify({ type: "event", envelope }));
      this.onStatus("online", this.queue.length);
      if (this.queue.length) this.drainTimer = window.setTimeout(step, DRAIN_INTERVAL_MS);
    };
    step();
  }

  private async receive(raw: string): Promise<void> {
    let message: {
      type: string;
      role?: RoomRole;
      seq?: number;
      message?: string;
      events?: Array<{ seq: number; envelope: EncryptedEnvelope }>;
      envelope?: EncryptedEnvelope;
    };
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message.type === "welcome" && message.role) {
      this.onRole(message.role);
      for (const item of message.events ?? []) await this.decode(item.envelope, item.seq);
      return;
    }
    // Large notebooks are replayed in several pages after the welcome.
    if (message.type === "replay") {
      for (const item of message.events ?? []) await this.decode(item.envelope, item.seq);
      return;
    }
    if (message.type === "event" && message.envelope) await this.decode(message.envelope, message.seq ?? 0);
    if (message.type === "ack" && message.seq) this.lastSequence = Math.max(this.lastSequence, message.seq);
    if (message.type === "peer-left") this.onPeerLeft();
    if (message.type === "error") {
      const text = message.message ?? "The room rejected an update.";
      if (/slow down/i.test(text)) this.onProblem({ kind: "rate-limited" });
      else if (/unreadable/i.test(text)) console.warn(`[room] ${text}`);
      else this.onProblem({ kind: "fatal", message: text });
    }
  }

  private async decode(envelope: EncryptedEnvelope, seq: number): Promise<void> {
    let payload: unknown;
    try {
      payload = await decryptPayload(envelope, this.roomKey);
    } catch {
      // One damaged event must not block the rest of the notebook.
      if (seq) this.lastSequence = Math.max(this.lastSequence, seq);
      this.onProblem({ kind: "undecryptable" });
      return;
    }
    if (seq) this.lastSequence = Math.max(this.lastSequence, seq);
    try {
      this.onEvent({ channel: envelope.channel, payload, seq });
    } catch (cause) {
      // A bug while applying one update is ours, not the link's: log it and keep going.
      console.error("[room] could not apply an update", cause);
    }
  }

  /**
   * Encrypts and sends. Ephemeral messages (cursors, presence) are dropped while offline
   * instead of queued: replaying stale pointer positions after a reconnect is useless.
   */
  async send(channel: EnvelopeChannel, payload: unknown, options: { ephemeral?: boolean } = {}): Promise<void> {
    if (options.ephemeral && !this.isOpen) return;
    const envelope = await encryptPayload(this.roomId, this.roomKey, channel, payload);
    if (this.isOpen && !this.queue.length) this.socket?.send(JSON.stringify({ type: "event", envelope }));
    else if (!options.ephemeral) {
      this.queue.push(envelope);
      if (this.isOpen) this.drain();
      else this.onStatus("offline", this.queue.length);
    }
  }
}
