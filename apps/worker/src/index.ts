import { Worker } from "bullmq";
import { QUEUE_NAME } from "@apollo/config";
import { type ProcessJob, redis } from "@apollo/infra";
import { markFailed, processVersion } from "./pipeline";
import { purgeAccountsOnce } from "../../../scripts/purge-accounts";

const worker = new Worker<ProcessJob>(QUEUE_NAME, (job) => processVersion(job.data.versionId), {
  connection: redis(),
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
});

worker.on("failed", async (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await markFailed(job.data.versionId, "Something went wrong on our side while processing this game. Please try uploading again.").catch(() => {});
  }
});

// Housekeeping that has nothing to do with uploads: erase accounts whose deletion grace period has ended.
const purge = () => purgeAccountsOnce().then((n) => { if (n) console.log(`[worker] erased ${n} account(s) after their grace period`); }).catch((e) => console.error("[worker] account purge failed:", e));
void purge();
const purgeTimer = setInterval(purge, 60 * 60 * 1000);

console.log("[worker] waiting for uploads to process");
const stop = async () => {
  clearInterval(purgeTimer);
  await worker.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
