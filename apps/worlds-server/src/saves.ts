import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import prismaPkg from "@prisma/client";
import type { Clock, NewsItem, PlayerKeep, WorldState } from "@apollo/sim-core";
import { dataDir, type MemoryRecord } from "./agent/memory";

export type Mode = "witness" | "live" | "diverge" | "study";
export const MODES: Mode[] = ["witness", "live", "diverge", "study"];

/** One change the player made to history, and what was projected to follow from it. */
export interface Divergence {
  id: string;
  /** When in the world it was made. */
  date: string;
  title: string;
  /** What happens in the days that follow. */
  immediate: string;
  /** Whether the consequences were projected by the language model or taken from a prepared scenario. */
  source: "model" | "scripted";
}

/** What the timeline browser shows for a save. */
export interface SaveMeta {
  id: string;
  parentId: string | null;
  name: string;
  kind: "manual" | "auto";
  createdAt: number;
  clock: Clock;
  date: string;
  hour: string;
  mode: Mode;
  playerName: string;
  role: string;
  place: string;
  divergences: string[];
}

export interface SaveData {
  world: WorldState;
  player: { district: string; x: number; z: number; heading: number; keep?: PlayerKeep };
  timeline: NewsItem[];
  divergences: Divergence[];
  memories: Record<string, MemoryRecord>;
}

export interface Save {
  meta: SaveMeta;
  data: SaveData;
}

export interface SaveBackend {
  readonly name: string;
  list(playerKey: string): Promise<SaveMeta[]>;
  get(playerKey: string, id: string): Promise<Save | null>;
  put(playerKey: string, save: Save): Promise<void>;
  remove(playerKey: string, id: string): Promise<void>;
}

class PostgresSaves implements SaveBackend {
  readonly name = "PostgreSQL";
  private prisma = new prismaPkg.PrismaClient();

  async check() {
    await this.prisma.worldsSave.count();
  }
  async list(playerKey: string) {
    const rows = await this.prisma.worldsSave.findMany({ where: { playerKey }, select: { meta: true }, orderBy: { createdAt: "asc" } });
    return rows.map((r) => r.meta as unknown as SaveMeta);
  }
  async get(playerKey: string, id: string) {
    const row = await this.prisma.worldsSave.findUnique({ where: { playerKey_id: { playerKey, id } } });
    return row ? { meta: row.meta as unknown as SaveMeta, data: row.data as unknown as SaveData } : null;
  }
  async put(playerKey: string, save: Save) {
    const fields = { parentId: save.meta.parentId, meta: save.meta as unknown as object, data: save.data as unknown as object };
    await this.prisma.worldsSave.upsert({ where: { playerKey_id: { playerKey, id: save.meta.id } }, create: { playerKey, id: save.meta.id, ...fields }, update: fields });
  }
  async remove(playerKey: string, id: string) {
    await this.prisma.worldsSave.deleteMany({ where: { playerKey, id } });
  }
}

/** One JSON file per player, for running without a database. */
export class FileSaves implements SaveBackend {
  readonly name: string;
  private cache = new Map<string, Record<string, Save>>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private dir: string) {
    this.name = `files in ${path.relative(process.cwd(), dir)}`;
  }

  private file(playerKey: string) {
    return path.join(this.dir, `${playerKey.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64)}.json`);
  }

  private async all(playerKey: string) {
    let saves = this.cache.get(playerKey);
    if (!saves) {
      try {
        saves = JSON.parse(await readFile(this.file(playerKey), "utf8")) as Record<string, Save>;
      } catch {
        saves = {};
      }
      this.cache.set(playerKey, saves);
    }
    return saves;
  }

  private async flush(playerKey: string) {
    this.writing = this.writing.then(async () => {
      await mkdir(this.dir, { recursive: true });
      await writeFile(this.file(playerKey), JSON.stringify(this.cache.get(playerKey) ?? {}));
    });
    await this.writing;
  }

  async list(playerKey: string) {
    return Object.values(await this.all(playerKey)).map((s) => s.meta).sort((a, b) => a.createdAt - b.createdAt);
  }
  async get(playerKey: string, id: string) {
    const save = (await this.all(playerKey))[id];
    return save ? structuredClone(save) : null;
  }
  async put(playerKey: string, save: Save) {
    (await this.all(playerKey))[save.meta.id] = structuredClone(save);
    await this.flush(playerKey);
  }
  async remove(playerKey: string, id: string) {
    delete (await this.all(playerKey))[id];
    await this.flush(playerKey);
  }
}

/** PostgreSQL when it is reachable and migrated, otherwise local files. */
export async function chooseSaves(): Promise<SaveBackend> {
  const files = new FileSaves(path.join(dataDir(), "saves"));
  if (!process.env.DATABASE_URL) return files;
  try {
    const pg = new PostgresSaves();
    await pg.check();
    return pg;
  } catch {
    return files;
  }
}

/** Automatic checkpoints kept per player; older ones are dropped unless something branches from them. */
export const KEEP_AUTO = 8;

/** Deletes a save. Anything that branched from it is attached to its parent, so the tree stays whole. */
export async function removeSave(backend: SaveBackend, playerKey: string, id: string) {
  const all = await backend.list(playerKey);
  const gone = all.find((s) => s.id === id);
  if (!gone) return;
  for (const child of all.filter((s) => s.parentId === id)) {
    const full = await backend.get(playerKey, child.id);
    if (full) await backend.put(playerKey, { ...full, meta: { ...full.meta, parentId: gone.parentId } });
  }
  await backend.remove(playerKey, id);
}

export async function pruneAutos(backend: SaveBackend, playerKey: string, keep?: string | null) {
  const autos = (await backend.list(playerKey)).filter((s) => s.kind === "auto" && s.id !== keep);
  for (const s of autos.slice(0, Math.max(0, autos.length - KEEP_AUTO))) await removeSave(backend, playerKey, s.id);
}
