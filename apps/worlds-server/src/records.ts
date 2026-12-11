import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import prismaPkg from "@prisma/client";
import { dataDir } from "./agent/memory";

/** Small keyed records of the shared city: characters, reports, the world clock. */
export interface Records {
  readonly name: string;
  get<T>(ns: string, key: string): Promise<T | null>;
  put(ns: string, key: string, value: unknown): Promise<void>;
}

class PostgresRecords implements Records {
  readonly name = "PostgreSQL";
  private prisma = new prismaPkg.PrismaClient();

  async check() {
    await this.prisma.worldsRecord.count();
  }
  async get<T>(ns: string, key: string) {
    const row = await this.prisma.worldsRecord.findUnique({ where: { ns_key: { ns, key } } });
    return row ? (row.data as unknown as T) : null;
  }
  async put(ns: string, key: string, value: unknown) {
    const data = value as object;
    await this.prisma.worldsRecord.upsert({ where: { ns_key: { ns, key } }, create: { ns, key, data }, update: { data } });
  }
}

/** One JSON file per record, for running without a database. */
export class FileRecords implements Records {
  readonly name: string;
  private writing: Promise<void> = Promise.resolve();

  constructor(private dir: string) {
    this.name = `files in ${path.relative(process.cwd(), dir)}`;
  }

  private file(ns: string, key: string) {
    const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    return path.join(this.dir, safe(ns), `${safe(key)}.json`);
  }
  async get<T>(ns: string, key: string) {
    await this.writing;
    try {
      return JSON.parse(await readFile(this.file(ns, key), "utf8")) as T;
    } catch {
      return null;
    }
  }
  async put(ns: string, key: string, value: unknown) {
    const text = JSON.stringify(value);
    this.writing = this.writing.then(async () => {
      await mkdir(path.dirname(this.file(ns, key)), { recursive: true });
      await writeFile(this.file(ns, key), text);
    }).catch((err) => console.warn("[records] write failed:", (err as Error).message));
    await this.writing;
  }
}

/** PostgreSQL when it is reachable and migrated, otherwise local files. */
export async function chooseRecords(): Promise<Records> {
  const files = new FileRecords(path.join(dataDir(), "public"));
  if (!process.env.DATABASE_URL) return files;
  try {
    const pg = new PostgresRecords();
    await pg.check();
    return pg;
  } catch {
    return files;
  }
}
