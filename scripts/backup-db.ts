/**
 * Database backup.
 *
 *   npm run db:backup            one backup now
 *   npm run db:backup -- --test  one backup now, then prove it restores (see restore-test.ts)
 *
 * Writes a compressed `pg_dump` archive to BACKUP_DIR (default ./backups). With
 * BACKUP_UPLOAD=true it is also copied to object storage under `backups/`, which is never
 * served to the public. Archives older than BACKUP_KEEP_DAYS (default 30) are removed from
 * both places. The worker runs this once a day when BACKUP_DAILY=true.
 *
 * Needs the PostgreSQL client tools (`pg_dump`) on the machine that runs it, at the same
 * major version as the server or newer.
 */
import { execFile } from "node:child_process";
import { mkdir, readdir, stat, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { deletePrefix, listKeys, putFile } from "@apollo/infra";

const run = promisify(execFile);
const NAME = /^apollo-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.dump$/;

export const backupDir = () => resolve(process.env.BACKUP_DIR || "backups");
const keepDays = () => Math.max(1, Number(process.env.BACKUP_KEEP_DAYS) || 30);
const takenAt = (name: string) => { const m = NAME.exec(name); return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!) : null; };

/** `pg_dump` and `pg_restore` take the password from the environment, never from the command line. */
export function pgEnv(url: string): { args: string[]; env: NodeJS.ProcessEnv; database: string } {
  const u = new URL(url);
  const database = decodeURIComponent(u.pathname.slice(1));
  return {
    database,
    args: ["--host", u.hostname, "--port", u.port || "5432", "--username", decodeURIComponent(u.username)],
    env: { ...process.env, PGPASSWORD: decodeURIComponent(u.password), ...(u.searchParams.get("sslmode") ? { PGSSLMODE: u.searchParams.get("sslmode")! } : {}) },
  };
}

export async function backupOnce(now = new Date()): Promise<{ file: string; bytes: number; uploaded: boolean; pruned: number }> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const dir = backupDir();
  await mkdir(dir, { recursive: true });
  const name = `apollo-${now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)}.dump`;
  const file = join(dir, name), pg = pgEnv(url);
  await run("pg_dump", [...pg.args, "--format=custom", "--no-owner", "--no-privileges", "--file", file, pg.database], { env: pg.env, maxBuffer: 16 * 1024 * 1024 });
  const bytes = (await stat(file)).size;
  if (bytes < 1024) throw new Error(`The backup at ${file} is only ${bytes} bytes; something is wrong.`);

  const upload = process.env.BACKUP_UPLOAD === "true";
  if (upload) await putFile(`backups/${name}`, file, bytes, "application/octet-stream");

  // Remove archives past their keep-by date, locally and in storage.
  const cutoff = now.getTime() - keepDays() * 86400_000;
  let pruned = 0;
  for (const f of await readdir(dir)) {
    const at = takenAt(f);
    if (at !== null && at < cutoff) { await unlink(join(dir, f)); pruned++; }
  }
  if (upload) {
    for (const key of await listKeys("backups/")) {
      const at = takenAt(key.slice("backups/".length));
      if (at !== null && at < cutoff) { await deletePrefix(key); pruned++; }
    }
  }
  return { file, bytes, uploaded: upload, pruned };
}

/** The newest local archive, or null. */
export async function latestBackup(): Promise<string | null> {
  const dir = backupDir();
  const names = (await readdir(dir).catch(() => [] as string[])).filter((f) => NAME.test(f)).sort();
  return names.length ? join(dir, names[names.length - 1]!) : null;
}

if (process.argv[1]?.endsWith("backup-db.ts")) {
  backupOnce()
    .then(async (r) => {
      console.log(`Backup written: ${r.file} (${(r.bytes / 1024).toFixed(0)} KB)${r.uploaded ? ", copied to object storage under backups/" : ""}${r.pruned ? `, ${r.pruned} old archives removed` : ""}.`);
      if (process.argv.includes("--test")) {
        const { restoreTest } = await import("./restore-test");
        const t = await restoreTest(r.file);
        console.log(t.report);
        if (!t.ok) process.exitCode = 1;
      }
    })
    .catch((e) => { console.error("Backup failed:", e instanceof Error ? e.message : e); process.exitCode = 1; })
    .finally(() => process.exit());
}
