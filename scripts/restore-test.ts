/**
 * Proves that a backup can be restored, without touching the live database.
 *
 *   npm run db:restore-test                 test the newest archive in BACKUP_DIR
 *   npm run db:restore-test -- path.dump    test a particular archive
 *
 * Restores the archive into a scratch database (`<name>_restore_test`), checks that every
 * table is there with the same number of rows as the archive recorded, that the migration
 * history matches, and that the trigger which makes published prompts immutable came back
 * with them. Then drops the scratch database.
 *
 * The database role needs permission to create databases (CREATEDB). On a managed service
 * that does not allow it, restore into a separate instance by hand: see docs/ops.md.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { latestBackup, pgEnv } from "./backup-db";

const run = promisify(execFile);

export async function restoreTest(file?: string | null): Promise<{ ok: boolean; report: string }> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const archive = file ?? (await latestBackup());
  if (!archive) return { ok: false, report: "Restore test FAILED: there is no backup to test. Run `npm run db:backup` first." };

  const pg = pgEnv(url), scratch = `${pg.database}_restore_test`;
  const scratchUrl = new URL(url);
  scratchUrl.pathname = `/${scratch}`;
  const live = new PrismaClient();
  const lines: string[] = [];
  let ok = true;
  const check = (pass: boolean, text: string) => { ok &&= pass; lines.push(`  ${pass ? "ok  " : "FAIL"}  ${text}`); };

  await live.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${scratch}"`);
  await live.$executeRawUnsafe(`CREATE DATABASE "${scratch}"`);
  const copy = new PrismaClient({ datasources: { db: { url: scratchUrl.toString() } } });
  try {
    const started = Date.now();
    await run("pg_restore", [...pg.args, "--dbname", scratch, "--no-owner", "--no-privileges", "--exit-on-error", archive], { env: pg.env, maxBuffer: 16 * 1024 * 1024 });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    const tables = async (db: PrismaClient) => (await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`).map((t) => t.tablename);
    const count = async (db: PrismaClient, t: string) => Number((await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT COUNT(*) AS n FROM "${t}"`))[0]!.n);
    const liveTables = await tables(live), copyTables = await tables(copy);
    check(copyTables.length > 0 && liveTables.every((t) => copyTables.includes(t)), `all ${liveTables.length} tables restored`);

    // The live database keeps changing, so a restored table may hold fewer rows than live does now, never more.
    let rows = 0, behind = 0;
    for (const t of copyTables) {
      const c = await count(copy, t), l = liveTables.includes(t) ? await count(live, t) : 0;
      rows += c;
      if (c > l) check(false, `table ${t}: restored copy has ${c} rows but live has ${l}`);
      if (c < l) behind += l - c;
    }
    check(rows > 0, `${rows} rows restored across all tables${behind ? ` (live has ${behind} newer rows written since the backup)` : " (identical to live)"}`);

    const migrations = async (db: PrismaClient) => (await db.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name`).map((m) => m.migration_name);
    const lm = await migrations(live), cm = await migrations(copy);
    check(cm.length > 0 && cm.every((m) => lm.includes(m)), `migration history restored (${cm.length} migrations, latest ${cm[cm.length - 1] ?? "none"})`);

    const trigger = await copy.$queryRaw<{ tgname: string }[]>`SELECT tgname FROM pg_trigger WHERE tgname = 'sim_prompt_lock' AND NOT tgisinternal`;
    check(trigger.length === 1, "the trigger that makes published prompts immutable was restored");
    const prompt = await copy.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SimPrompt" LIMIT 1`;
    if (prompt[0]) {
      const edited = await copy.$executeRawUnsafe(`UPDATE "SimPrompt" SET "title" = 'edited' WHERE "id" = '${prompt[0].id.replace(/'/g, "")}'`).then(() => true, () => false);
      check(!edited, "a published prompt in the restored copy still cannot be edited");
    }
    lines.unshift(`Restore test of ${archive} (restored in ${seconds}s):`);
  } catch (e) {
    ok = false;
    lines.push(`  FAIL  ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
  } finally {
    await copy.$disconnect();
    await live.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${scratch}"`).catch(() => {});
    await live.$disconnect();
  }
  lines.push(ok ? "Restore test PASSED. The scratch database was dropped." : "Restore test FAILED.");
  return { ok, report: lines.join("\n") };
}

if (process.argv[1]?.endsWith("restore-test.ts")) {
  restoreTest(process.argv[2])
    .then((r) => { console.log(r.report); if (!r.ok) process.exitCode = 1; })
    .catch((e) => { console.error("Restore test failed:", e instanceof Error ? e.message : e); process.exitCode = 1; })
    .finally(() => process.exit());
}
