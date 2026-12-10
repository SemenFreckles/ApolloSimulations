import type { Exchange } from "./prompt";

interface Record_ {
  /** Summary of older meetings, written from the NPC's point of view. */
  summary: string;
  recent: Exchange[];
  meetings: number;
}

export const KEEP_RECENT = 6;
export const SUMMARISE_AT = 12;

/**
 * Per-player, per-NPC memory. M1 keeps it in process memory, keyed by a client-chosen
 * player key so it survives a reconnect; M2 moves the same shape into PostgreSQL.
 */
export class MemoryStore {
  private records = new Map<string, Record_>();

  private key(playerKey: string, npcId: string) {
    return `${playerKey}::${npcId}`;
  }

  get(playerKey: string, npcId: string): Record_ {
    const k = this.key(playerKey, npcId);
    let r = this.records.get(k);
    if (!r) this.records.set(k, (r = { summary: "", recent: [], meetings: 0 }));
    return r;
  }

  add(playerKey: string, npcId: string, exchange: Exchange) {
    const r = this.get(playerKey, npcId);
    if (r.recent.length === 0) r.meetings += 1;
    r.recent.push(exchange);
  }

  /** Exchanges ready to be folded into the summary, if the conversation has grown long. */
  overflow(playerKey: string, npcId: string): Exchange[] | null {
    const r = this.get(playerKey, npcId);
    return r.recent.length >= SUMMARISE_AT ? r.recent.slice(0, r.recent.length - KEEP_RECENT) : null;
  }

  fold(playerKey: string, npcId: string, count: number, summary: string) {
    const r = this.get(playerKey, npcId);
    r.recent = r.recent.slice(count);
    r.summary = summary;
  }
}
