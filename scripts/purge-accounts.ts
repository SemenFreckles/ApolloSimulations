/**
 * Erases accounts whose 14-day deletion grace period has ended, and their stored images.
 * The worker runs this every hour; `npm run accounts:purge` runs it once by hand.
 */
import { logAction, prisma, purgeDue } from "@apollo/db";
import { deletePrefix } from "@apollo/infra";

export async function purgeAccountsOnce(now = new Date()): Promise<number> {
  const done = await purgeDue(prisma, now);
  for (const r of done) {
    // The log keeps only counts: nothing that identifies the person.
    await logAction(prisma, { action: "account_erased", targetType: "ACCOUNT", targetId: "erased", reason: `${r.prompts} prompts deleted, ${r.orphanedRemixes} remixes by others kept` });
    for (const key of r.storageKeys) await deletePrefix(key).catch((e) => console.error(`[purge] could not delete stored file ${key}:`, e instanceof Error ? e.message : e));
  }
  return done.length;
}

if (process.argv[1]?.endsWith("purge-accounts.ts")) {
  purgeAccountsOnce()
    .then((n) => { console.log(`Erased ${n} ${n === 1 ? "account" : "accounts"} whose grace period had ended.`); })
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => process.exit());
}
