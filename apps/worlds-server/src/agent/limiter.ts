/** Sliding-window limiter: keeps conversation cost bounded per player. */
export class Limiter {
  private hits = new Map<string, number[]>();

  constructor(private max: number, private windowMs: number, private minGapMs: number) {}

  /** Returns null if allowed, or the reason it is not. */
  check(key: string, now = Date.now()): "too_fast" | "too_many" | null {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    const last = list[list.length - 1];
    if (last !== undefined && now - last < this.minGapMs) return "too_fast";
    if (list.length >= this.max) return "too_many";
    list.push(now);
    this.hits.set(key, list);
    return null;
  }
}
