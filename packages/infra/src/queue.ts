import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env, QUEUE_NAME } from "@apollo/config";

export interface ProcessJob {
  versionId: string;
}

const g = globalThis as unknown as { __apolloRedis?: IORedis; __apolloQueue?: Queue<ProcessJob> };

export function redis(): IORedis {
  return (g.__apolloRedis ??= new IORedis(env().REDIS_URL, { maxRetriesPerRequest: null }));
}

export function processQueue(): Queue<ProcessJob> {
  return (g.__apolloQueue ??= new Queue<ProcessJob>(QUEUE_NAME, { connection: redis() }));
}

export async function enqueueProcessing(versionId: string) {
  await processQueue().add("process", { versionId }, { attempts: 2, backoff: { type: "fixed", delay: 5000 }, removeOnComplete: 500, removeOnFail: 500 });
}

/** Fixed-window rate limiter. Returns true when the action is allowed. */
export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const k = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
  const n = await redis().incr(k);
  if (n === 1) await redis().expire(k, windowSec);
  return n <= max;
}

/** Gives back one use of a rate-limited action that did not happen after all (e.g. an outage). */
export async function rateRefund(key: string, windowSec: number): Promise<void> {
  await redis().decr(`rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`);
}
