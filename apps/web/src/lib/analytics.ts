import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";

/**
 * Product analytics, sent from the server to PostHog. Built to respect privacy:
 *
 * - No cookies and nothing stored in the browser, so there is nothing to consent to.
 * - Signed-in events carry only the account's internal id. Never an email, name, username,
 *   date of birth or IP address, and never the text of a prompt or comment.
 * - Signed-out visits are counted with an id made from the address and browser, salted with
 *   the date and a secret, so it cannot be turned back into either and changes every day.
 * - Browsers that send "Do Not Track" or Global Privacy Control are not counted at all.
 * - No person profiles are built (`$process_person_profile: false`).
 *
 * With POSTHOG_KEY unset nothing leaves the server. Set ANALYTICS_DEBUG=true to see the
 * events in the server log instead.
 */
export type AnalyticsEvent =
  | "page_view" | "waitlist_joined" | "signup_completed" | "draft_created" | "prompt_published" | "prompt_held"
  | "prompt_liked" | "comment_posted" | "prompt_remixed" | "prompt_shared" | "notify_me_clicked" | "follow"
  | "account_deletion_requested" | "account_deletion_cancelled" | "data_exported";

type Props = Record<string, string | number | boolean | null | undefined>;

const host = () => (process.env.POSTHOG_HOST ?? "https://eu.i.posthog.com").replace(/\/$/, "");

/** An id for a signed-out visitor that lasts one day and identifies nobody. */
function visitorId(ip: string, agent: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return "anon_" + createHash("sha256").update(`${day}|${process.env.AUTH_SECRET ?? ""}|${ip}|${agent}`).digest("hex").slice(0, 24);
}

/**
 * Records one event. Never throws, and the sending happens after the response, so `await track(...)` costs nothing.
 * Pass `userId` for a signed-in person; without it the visitor is counted anonymously.
 */
export async function track(event: AnalyticsEvent, opts: { userId?: string; props?: Props } = {}): Promise<void> {
  try {
    const key = process.env.POSTHOG_KEY, debug = process.env.ANALYTICS_DEBUG === "true";
    if (!key && !debug) return;
    const h = await headers();
    if (h.get("dnt") === "1" || h.get("sec-gpc") === "1") return;
    const distinct_id = opts.userId ? `user_${opts.userId}` : visitorId(h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown", h.get("user-agent") ?? "");
    const properties = { ...opts.props, signed_in: !!opts.userId, $process_person_profile: false, $ip: null, $geoip_disable: true };
    if (debug) console.log(`[analytics] ${event} ${distinct_id} ${JSON.stringify(opts.props ?? {})}`);
    if (!key) return;
    const body = JSON.stringify({ api_key: key, event, distinct_id, properties, timestamp: new Date().toISOString() });
    after(() => fetch(`${host()}/i/v0/e/`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(3000), body }).catch(() => {}));
  } catch {
    // Analytics must never break the product.
  }
}
