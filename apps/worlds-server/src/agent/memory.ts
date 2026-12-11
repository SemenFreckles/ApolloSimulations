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
    // Writes are queued so two saves never interleave.
    this.writing = this.writing.then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true });
      await writeFile(this.file, JSON.stringify(this.data));
    });
    await this.writing;
  }
}

/** Nothing persisted: used in tests. */
export class NullBackend implements MemoryBackend {
  readonly name = "memory only";
  async load() {
    return null;
  }
  async save() {}
}

/** Uses PostgreSQL when DATABASE_URL points at a migrated database, otherwise a local file. */
export async function chooseBackend(): Promise<MemoryBackend> {
  const file = new FileBackend(path.resolve(process.env.WORLDS_DATA_DIR || "../../.worlds-data", "npc-memory.json"));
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
}
