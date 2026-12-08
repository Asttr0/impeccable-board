/**
 * Coalesces canvas changes before they go over the socket.
 *
 * Excalidraw reports a change on every pointer move while something is dragged or resized,
 * which is far more often than the server accepts (it answers "Slow down" and drops the update).
 * The batcher keeps only the newest copy of each element and sends at most one patch per
 * interval, so peers see smooth movement and the final state always arrives.
 */
export class PatchBatcher<T extends { id: string }> {
  private pending = new Map<string, T>();
  private recent = new Map<string, { item: T; at: number }>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = Number.NEGATIVE_INFINITY;

  constructor(
    private interval: number,
    private deliver: (items: T[]) => void,
    private ready: () => boolean = () => true
  ) {}

  get size(): number { return this.pending.size; }

  add(items: readonly T[]): void {
    for (const item of items) this.pending.set(item.id, item);
    this.schedule();
  }

  /** Try to send again, e.g. after the socket reconnects. */
  resume(): void { this.schedule(); }

  /**
   * The server dropped something we sent (rate limit). Queue everything sent in the last
   * `windowMs` again; receivers ignore copies they already have, so resending is safe.
   */
  replayRecent(windowMs = 5000, now = Date.now()): void {
    for (const [id, entry] of this.recent) {
      if (now - entry.at <= windowMs && !this.pending.has(id)) this.pending.set(id, entry.item);
    }
    this.last = now;
    this.schedule();
  }

  flushNow(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.pending.size || !this.ready()) return;
    const items = [...this.pending.values()];
    this.pending.clear();
    const now = Date.now();
    this.last = now;
    for (const item of items) this.recent.set(item.id, { item, at: now });
    for (const [id, entry] of this.recent) if (now - entry.at > 10_000) this.recent.delete(id);
    this.deliver(items);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending.clear();
  }

  private schedule(): void {
    if (this.timer || !this.pending.size) return;
    const wait = Math.max(0, this.last + this.interval - Date.now());
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.flushNow();
    }, wait);
  }
}

/** Sends the newest value at most once per interval (leading and trailing edge). */
export class LatestThrottle<T> {
  private value: { current: T } | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = Number.NEGATIVE_INFINITY;

  constructor(private interval: number, private deliver: (value: T) => void) {}

  push(value: T): void {
    this.value = { current: value };
    if (this.timer) return;
    const wait = Math.max(0, this.last + this.interval - Date.now());
    this.timer = setTimeout(() => this.fire(), wait);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.value = undefined;
  }

  private fire(): void {
    this.timer = undefined;
    if (!this.value) return;
    const { current } = this.value;
    this.value = undefined;
    this.last = Date.now();
    this.deliver(current);
  }
}
