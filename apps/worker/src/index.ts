import { Worker } from "bullmq";
import { QUEUE_NAME } from "@apollo/config";
import { type ProcessJob, redis } from "@apollo/infra";
import { markFailed, processVersion } from "./pipeline";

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

console.log("[worker] waiting for uploads to process");
const stop = async () => {
  await worker.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
