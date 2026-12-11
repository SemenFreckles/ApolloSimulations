import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import prismaPkg from "@prisma/client";
import type { Exchange } from "./prompt";

export interface MemoryRecord {
  /** Summary of older meetings, written from the NPC's point of view. */
  summary: string;
  recent: Exchange[];
  meetings: number;
}

export const KEEP_RECENT = 6;
export const SUMMARISE_AT = 12;

/** Where memories are kept between server restarts. */
export interface MemoryBackend {
  readonly name: string;
  load(playerKey: string, npcId: string): Promise<MemoryRecord | null>;
  save(playerKey: string, npcId: string, record: MemoryRecord): Promise<void>;
  /** Everything every NPC remembers about one player, keyed by NPC id. */
  list(playerKey: string): Promise<Record<string, MemoryRecord>>;
  /** Replaces all of one player's memories (used when a saved moment is restored). */
  replace(playerKey: string, records: Record<string, MemoryRecord>): Promise<void>;
}

/** PostgreSQL through Prisma: the `WorldsNpcMemory` table. */
export class PostgresBackend implements MemoryBackend {
  readonly name = "PostgreSQL";
  private prisma = new prismaPkg.PrismaClient();

  /** Throws if the database is unreachable or the table has not been migrated. */
  async check() {
    await this.prisma.worldsNpcMemory.count();
  }

  async load(playerKey: string, npcId: string) {
    const row = await this.prisma.worldsNpcMemory.findUnique({ where: { playerKey_npcId: { playerKey, npcId } } });
    return row ? { summary: row.summary, recent: row.recent as unknown as Exchange[], meetings: row.meetings } : null;
  }

  async save(playerKey: string, npcId: string, r: MemoryRecord) {
    const data = { summary: r.summary, recent: r.recent as unknown as object[], meetings: r.meetings };
    await this.prisma.worldsNpcMemory.upsert({ where: { playerKey_npcId: { playerKey, npcId } }, create: { playerKey, npcId, ...data }, update: data });
  }

  async list(playerKey: string) {
    const rows = await this.prisma.worldsNpcMemory.findMany({ where: { playerKey } });
    return Object.fromEntries(rows.map((r) => [r.npcId, { summary: r.summary, recent: r.recent as unknown as Exchange[], meetings: r.meetings }]));
  }

  async replace(playerKey: string, records: Record<string, MemoryRecord>) {
    await this.prisma.$transaction([
      this.prisma.worldsNpcMemory.deleteMany({ where: { playerKey } }),
      this.prisma.worldsNpcMemory.createMany({
        data: Object.entries(records).map(([npcId, r]) => ({ playerKey, npcId, summary: r.summary, recent: r.recent as unknown as object[], meetings: r.meetings })),
      }),
    ]);
  }
}

/** A JSON file, for running without a database. */
export class FileBackend implements MemoryBackend {
  readonly name: string;
  private data: Record<string, MemoryRecord> | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(private file: string) {
    this.name = `file ${path.relative(process.cwd(), file)}`;
  }

  private async all() {
    if (!this.data) {
      try {
        this.data = JSON.parse(await readFile(this.file, "utf8"));
      } catch {
        this.data = {};
      }
    }
    return this.data!;
  }

  async load(playerKey: string, npcId: string) {
    return (await this.all())[`${playerKey}::${npcId}`] ?? null;
  }

  async save(playerKey: string, npcId: string, record: MemoryRecord) {
    (await this.all())[`${playerKey}::${npcId}`] = record;
    await this.flush();
  }

  private async flush() {
    // Writes are queued so two saves never interleave.
    this.writing = this.writing.then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      await writeFile(this.file, JSON.stringify(this.data));
    });
    await this.writing;
  }

  async list(playerKey: string) {
    const prefix = `${playerKey}::`;
    return Object.fromEntries(Object.entries(await this.all()).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
  }

  async replace(playerKey: string, records: Record<string, MemoryRecord>) {
    const all = await this.all();
    for (const k of Object.keys(all)) if (k.startsWith(`${playerKey}::`)) delete all[k];
    for (const [npcId, r] of Object.entries(records)) all[`${playerKey}::${npcId}`] = r;
    await this.flush();
  }
}

/** Nothing persisted: used in tests. */
export class NullBackend implements MemoryBackend {
  readonly name = "memory only";
  async load() {
    return null;
  }
  async save() {}
  async list() {
    return {};
  }
  async replace() {}
}

export const dataDir = () => path.resolve(process.env.WORLDS_DATA_DIR || "../../.worlds-data");

/** Uses PostgreSQL when DATABASE_URL points at a migrated database, otherwise a local file. */
export async function chooseBackend(): Promise<MemoryBackend> {
  const file = new FileBackend(path.join(dataDir(), "npc-memory.json"));
  if (!process.env.DATABASE_URL) return file;
  try {
    const pg = new PostgresBackend();
    await pg.check();
    return pg;
  } catch (err) {
    console.warn(`[memory] PostgreSQL not usable (${(err as Error).message.split("\n").pop()?.trim()}). Run \`npm run db:deploy\` once the database is up. Using a local file meanwhile.`);
    return file;
  }
}

/**
 * Per-player, per-NPC memory: the latest exchanges verbatim and a summary of everything older.
 * Records are cached in process and written through to the backend.
 */
export class MemoryStore {
  private cache = new Map<string, MemoryRecord>();

  constructor(private backend: MemoryBackend | Promise<MemoryBackend> = new NullBackend()) {}

  private key(playerKey: string, npcId: string) {
    return `${playerKey}::${npcId}`;
  }

  async get(playerKey: string, npcId: string): Promise<MemoryRecord> {
    const k = this.key(playerKey, npcId);
    let r = this.cache.get(k);
    if (!r) {
      let stored: MemoryRecord | null = null;
      try {
        stored = await (await this.backend).load(playerKey, npcId);
      } catch (err) {
        console.warn("[memory] load failed:", (err as Error).message);
      }
      // A stored conversation is a past meeting: the next exchange starts a new one.
      r = this.cache.get(k) ?? stored ?? { summary: "", recent: [], meetings: 0 };
      this.cache.set(k, r);
    }
    return r;
  }

  private async persist(playerKey: string, npcId: string, r: MemoryRecord) {
    try {
      await (await this.backend).save(playerKey, npcId, r);
    } catch (err) {
      console.warn("[memory] save failed:", (err as Error).message);
    }
  }

  /** Marks the start of a new meeting (the player walked up again). */
  async meet(playerKey: string, npcId: string) {
    (await this.get(playerKey, npcId)).meetings += 1;
  }

  async add(playerKey: string, npcId: string, exchange: Exchange) {
    const r = await this.get(playerKey, npcId);
    if (r.meetings === 0) r.meetings = 1;
    r.recent.push(exchange);
    await this.persist(playerKey, npcId, r);
  }

  /** Exchanges ready to be folded into the summary, if the conversation has grown long. */
  async overflow(playerKey: string, npcId: string): Promise<Exchange[] | null> {
    const r = await this.get(playerKey, npcId);
    return r.recent.length >= SUMMARISE_AT ? r.recent.slice(0, r.recent.length - KEEP_RECENT) : null;
  }

  async fold(playerKey: string, npcId: string, count: number, summary: string) {
    const r = await this.get(playerKey, npcId);
    r.recent = r.recent.slice(count);
    r.summary = summary;
    await this.persist(playerKey, npcId, r);
  }

  /** A copy of everything people remember about this player: stored with each save. */
  async exportAll(playerKey: string): Promise<Record<string, MemoryRecord>> {
    let stored: Record<string, MemoryRecord> = {};
    try {
      stored = await (await this.backend).list(playerKey);
    } catch (err) {
      console.warn("[memory] list failed:", (err as Error).message);
    }
    const prefix = `${playerKey}::`;
    for (const [k, r] of this.cache) if (k.startsWith(prefix)) stored[k.slice(prefix.length)] = r;
    return structuredClone(stored);
  }

  /** Puts memories back as they were at a saved moment. People forget what came after. */
  async importAll(playerKey: string, records: Record<string, MemoryRecord>) {
    const prefix = `${playerKey}::`;
    for (const k of [...this.cache.keys()]) if (k.startsWith(prefix)) this.cache.delete(k);
    const copy = structuredClone(records);
    for (const [npcId, r] of Object.entries(copy)) this.cache.set(prefix + npcId, r);
    try {
      await (await this.backend).replace(playerKey, copy);
    } catch (err) {
      console.warn("[memory] replace failed:", (err as Error).message);
    }
  }
}
