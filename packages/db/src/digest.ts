import { createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { BRAND, EMAIL_CATEGORIES, emailCategoryOf, emailWanted, isEmailCategory, type EmailCategoryId } from "@apollo/config";

/**
 * Notification emails.
 *
 * Notifications are written to the database as things happen. Once an hour the worker gathers
 * each person's unread ones into a single email, so a busy prompt produces one message rather
 * than dozens. A notification the person has already read on the site is not emailed. Every
 * email carries a link that switches its kind off without signing in.
 */

/** Notifications newer than this wait for the next run, to give the person time to see them on the site first. */
export const DIGEST_DELAY_MINUTES = 10;
const MAX_LINES = 20;

const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const sign = (userId: string, scope: string) => createHmac("sha256", `unsubscribe:${process.env.AUTH_SECRET ?? ""}`).update(`${userId}:${scope}`).digest("base64url").slice(0, 32);

/** A link that switches one kind of email (or "all") off for one account, with no sign-in. */
export function unsubscribeLink(userId: string, scope: EmailCategoryId | "all", path = "/unsubscribe"): string {
  return `${appUrl()}${path}?u=${encodeURIComponent(userId)}&c=${scope}&t=${sign(userId, scope)}`;
}

export function unsubscribeTokenOk(userId: string, scope: string, token: string): boolean {
  if (scope !== "all" && !isEmailCategory(scope)) return false;
  const want = Buffer.from(sign(userId, scope)), got = Buffer.from(String(token));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Switches a kind of email off (or all optional kinds). Returns false if the account no longer exists. */
export async function unsubscribe(db: PrismaClient, userId: string, scope: EmailCategoryId | "all"): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { emailPrefs: true } });
  if (!user) return false;
  const prefs = { ...((user.emailPrefs && typeof user.emailPrefs === "object" ? user.emailPrefs : {}) as Record<string, unknown>), [scope]: false };
  await db.user.update({ where: { id: userId }, data: { emailPrefs: prefs as object } });
  return true;
}

export interface Digest { userId: string; to: string; subject: string; text: string; unsubscribeUrl: string; count: number }

/** Addresses that can never receive mail: local development accounts and example accounts. */
const deliverable = (email: string) => !/@(dev\.local|example\.(com|org|net)|.*\.(local|test|invalid))$/i.test(email);

/**
 * Builds one email per person from the notifications that have not been handled yet, and
 * marks all of them handled. Call `send` with each; a failed send is not retried, so a mail
 * outage cannot turn into a flood later.
 */
export async function collectDigests(db: PrismaClient, now = new Date()): Promise<Digest[]> {
  const types = EMAIL_CATEGORIES.flatMap((c) => [...c.types]);
  const before = new Date(now.getTime() - DIGEST_DELAY_MINUTES * 60_000);
  const pending = await db.notification.findMany({
    where: { emailedAt: null, createdAt: { lt: before } },
    orderBy: { createdAt: "asc" }, take: 5000,
    include: { actor: { select: { status: true, profile: { select: { displayName: true, username: true } } } }, user: { select: { email: true, status: true, isDemo: true, emailPrefs: true } } },
  });
  if (!pending.length) return [];
  const promptIds = [...new Set(pending.map((n) => n.promptId).filter((id): id is string => !!id))];
  const prompts = new Map((await db.simPrompt.findMany({ where: { id: { in: promptIds } }, select: { id: true, title: true, slug: true, status: true } })).map((p) => [p.id, p]));

  const byUser = new Map<string, { to: string; lines: string[]; cats: Set<EmailCategoryId> }>();
  for (const n of pending) {
    const cat = emailCategoryOf(n.type);
    // Not emailed: already read, a kind we do not email, switched off, or an account that cannot or should not get mail.
    if (!cat || !types.includes(n.type as never) || n.readAt || n.user.status !== "ACTIVE" || n.user.isDemo || !deliverable(n.user.email) || !emailWanted(n.user.emailPrefs, cat.id)) continue;
    if (n.actor && n.actor.status !== "ACTIVE") continue;
    const prompt = n.promptId ? prompts.get(n.promptId) : undefined;
    if (n.promptId && !prompt) continue;
    const who = n.actor?.profile?.displayName ?? "Someone", title = prompt?.title ?? "your prompt";
    const count = (n.data as { count?: number } | null)?.count;
    const link = n.type === "NEW_FOLLOWER" && n.actor?.profile ? `${appUrl()}/@${n.actor.profile.username}` : prompt && prompt.status === "LIVE" ? `${appUrl()}/s/${prompt.slug}` : `${appUrl()}/notifications`;
    const line =
      n.type === "PROMPT_COMMENT" ? `${who} commented on "${title}"`
      : n.type === "PROMPT_REPLY" ? `${who} replied to your comment on "${title}"`
      : n.type === "PROMPT_REMIXED" ? `${who} remixed your prompt as "${title}"`
      : n.type === "PROMPT_LIKE_MILESTONE" ? `"${title}" reached ${count} ${count === 1 ? "like" : "likes"}`
      : n.type === "NEW_FOLLOWER" ? `${who} started following you`
      : n.type === "NEW_PROMPT" ? `${who} published "${title}"`
      : n.type === "PROMPT_APPROVED" ? `"${title}" passed review and is now public`
      : `"${title}" was removed by a moderator`;
    const entry = byUser.get(n.userId) ?? { to: n.user.email, lines: [], cats: new Set<EmailCategoryId>() };
    entry.lines.push(`- ${line}\n  ${link}`);
    entry.cats.add(cat.id);
    byUser.set(n.userId, entry);
  }
  await db.notification.updateMany({ where: { id: { in: pending.map((n) => n.id) } }, data: { emailedAt: now } });

  return [...byUser].map(([userId, e]) => {
    const count = e.lines.length, shown = e.lines.slice(0, MAX_LINES);
    const optional = [...e.cats].filter((c) => !EMAIL_CATEGORIES.find((x) => x.id === c)!.required);
    const off = optional.map((c) => `Stop "${EMAIL_CATEGORIES.find((x) => x.id === c)!.label}" emails: ${unsubscribeLink(userId, c)}`);
    const text = [
      count === 1 ? `Something happened on ${BRAND.name}:` : `${count} things happened on ${BRAND.name}:`, "",
      ...shown, ...(count > shown.length ? [`…and ${count - shown.length} more: ${appUrl()}/notifications`] : []), "",
      "—", `You are getting this because you have an account on ${BRAND.name}.`,
      `Choose which emails you get: ${appUrl()}/settings#emails`, ...off, `Stop all optional emails: ${unsubscribeLink(userId, "all")}`,
    ].join("\n");
    const first = shown[0]!.split("\n")[0]!.slice(2);
    return { userId, to: e.to, subject: count === 1 ? first.slice(0, 120) : `${count} new notifications on ${BRAND.name}`, text, unsubscribeUrl: unsubscribeLink(userId, "all", "/api/unsubscribe"), count };
  });
}
