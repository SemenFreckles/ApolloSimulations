import { reportError } from "./sentry";
import { Worker } from "bullmq";
import { QUEUE_NAME } from "@apollo/config";
import { type ProcessJob, redis } from "@apollo/infra";
import { markFailed, processVersion } from "./pipeline";
import { purgeAccountsOnce } from "../../../scripts/purge-accounts";
import { sendDigestsOnce } from "../../../scripts/send-digests";
import { backupOnce } from "../../../scripts/backup-db";

const worker = new Worker<ProcessJob>(QUEUE_NAME, (job) => processVersion(job.data.versionId), {
  connection: redis(),
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
});

worker.on("failed", async (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err);
  reportError(err);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await markFailed(job.data.versionId, "Something went wrong on our side while processing this game. Please try uploading again.").catch(() => {});
  }
});

// Housekeeping that has nothing to do with uploads: erase accounts whose deletion grace period has ended.
const purge = () => purgeAccountsOnce().then((n) => { if (n) console.log(`[worker] erased ${n} account(s) after their grace period`); }).catch((e) => { console.error("[worker] account purge failed:", e); reportError(e); });
void purge();
const digests = () => sendDigestsOnce().then((r) => { if (r.sent || r.failed) console.log(`[worker] notification emails: ${r.sent} sent, ${r.failed} failed`); }).catch((e) => { console.error("[worker] notification emails failed:", e); reportError(e); });
// A database backup once a day, when BACKUP_DAILY=true. Checked hourly; runs when the newest archive is a day old.
let lastBackup = 0;
const backup = async () => {
  if (process.env.BACKUP_DAILY !== "true" || Date.now() - lastBackup < 24 * 3600_000) return;
  lastBackup = Date.now();
  try { const r = await backupOnce(); console.log(`[worker] database backup written: ${r.file} (${(r.bytes / 1024).toFixed(0)} KB)`); }
  catch (e) { lastBackup = 0; console.error("[worker] DATABASE BACKUP FAILED:", e); reportError(e); }
};
const hourly = () => { void purge(); void digests(); void backup(); };
void backup();
void digests();
const purgeTimer = setInterval(hourly, 60 * 60 * 1000);

console.log("[worker] waiting for uploads to process");
const stop = async () => {
  clearInterval(purgeTimer);
  await worker.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
