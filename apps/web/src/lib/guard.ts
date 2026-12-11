import { headers } from "next/headers";
import { rateLimit, redis } from "@apollo/infra";

/**
 * Abuse protection shared by every write: per-account and per-connection rate limits, and
 * the "are you a person" check (Cloudflare Turnstile).
 *
 * Turnstile is on when TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are both set. With either
 * missing, checks pass, so local development needs no account. It guards signup, the
 * waitlist, publishing, commenting and voting. A signed-in account that passes is not asked
 * again for twelve hours.
 */
export const HUMAN_ERROR = "Please complete the \"I am human\" check and try again.";
const HUMAN_HOURS = 12;

export async function clientIp(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** A general ceiling on how fast one account can write anything, on top of each action's own limit. */
export const writeLimit = (userId: string) => rateLimit(`w:${userId}`, 120, 60);
export const WRITE_LIMIT_ERROR = "You are doing that too fast. Give it a minute.";

export const turnstileSiteKey = (): string | null => (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : null);

/** Checks the token a Turnstile widget put in the form. True when Turnstile is not configured. */
export async function verifyHuman(form: FormData | null): Promise<boolean> {
  if (!turnstileSiteKey()) return true;
  const token = String(form?.get("cf-turnstile-response") ?? "");
  if (!token || token.length > 4096) return false;
  try {
    const res = await fetch(process.env.TURNSTILE_VERIFY_URL ?? "https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token, remoteip: await clientIp() }),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch (e) {
    // If Cloudflare cannot be reached we let people through rather than lock everyone out; rate limits still apply.
    console.error("[turnstile] verification unavailable:", e instanceof Error ? e.message : e);
    return true;
  }
}

/** Whether this account passed the check recently. True when Turnstile is not configured. */
export async function humanRecently(userId: string): Promise<boolean> {
  if (!turnstileSiteKey()) return true;
  return (await redis().get(`human:${userId}`)) === "1";
}

export async function markHuman(userId: string): Promise<void> {
  if (turnstileSiteKey()) await redis().set(`human:${userId}`, "1", "EX", HUMAN_HOURS * 3600);
}

/** For a signed-in account: passed recently, or passes now with the token in this form. */
export async function humanOk(userId: string, form: FormData | null): Promise<boolean> {
  if (await humanRecently(userId)) return true;
  if (!(await verifyHuman(form))) return false;
  await markHuman(userId);
  return true;
}

/** Route handlers that change something for the signed-in person only accept requests from our own pages. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin" || req.headers.get("sec-fetch-site") === null;
  try { return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")); } catch { return false; }
}
