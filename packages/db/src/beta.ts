import { randomInt } from "node:crypto";
import type { InviteCode, PrismaClient, WaitlistEntry } from "@prisma/client";

/**
 * The private beta: invite codes, the waitlist, and "notify me when enterable".
 * The web app's server actions call these; nothing else writes these tables.
 */

// No 0/O, 1/I/L: codes get read aloud and typed from screenshots.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const block = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
/** A new code, for example "K7QM-X2RD-9HTP". About 59 bits: not guessable. */
export const newInviteCode = (): string => `${block()}-${block()}-${block()}`;
/** What someone typed or pasted, tidied to the stored form. */
export const normalizeInviteCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-").slice(0, 14);

export const INVITE_LIMITS = { batch: 500, maxUses: 10_000, label: 80 } as const;

export interface InviteBatchInput { count: number; maxUses: number; label: string; expiresAt?: Date | null; createdById?: string | null }

/** Makes `count` codes that share a batch id and a label. */
export async function createInvites(db: PrismaClient, input: InviteBatchInput): Promise<InviteCode[]> {
  const count = Math.min(Math.max(Math.trunc(input.count) || 1, 1), INVITE_LIMITS.batch);
  const maxUses = Math.min(Math.max(Math.trunc(input.maxUses) || 1, 1), INVITE_LIMITS.maxUses);
  const batch = `b${Date.now().toString(36)}${randomInt(1296).toString(36).padStart(2, "0")}`;
  const data = Array.from({ length: count }, () => ({ code: newInviteCode(), label: input.label.trim().slice(0, INVITE_LIMITS.label), batch, maxUses, expiresAt: input.expiresAt ?? null, createdById: input.createdById ?? null }));
  await db.inviteCode.createMany({ data });
  return db.inviteCode.findMany({ where: { batch }, orderBy: { code: "asc" } });
}

export type InviteProblem = "unknown" | "disabled" | "expired" | "used_up";
export const INVITE_PROBLEMS: Record<InviteProblem, string> = {
  unknown: "That invite code isn't one of ours. Check it and try again.",
  disabled: "That invite code has been switched off.",
  expired: "That invite code has expired.",
  used_up: "That invite code has already been used as many times as it allows.",
};

/** Why a code cannot be used right now, or null if it can. */
export function inviteProblem(code: Pick<InviteCode, "uses" | "maxUses" | "expiresAt" | "disabledAt"> | null, now = new Date()): InviteProblem | null {
  if (!code) return "unknown";
  if (code.disabledAt) return "disabled";
  if (code.expiresAt && code.expiresAt <= now) return "expired";
  if (code.uses >= code.maxUses) return "used_up";
  return null;
}

/**
 * Spends one use of a code on an account and lets the account in. The use is taken with a
 * single conditional UPDATE, so two people racing for the last use cannot both get it.
 */
export async function redeemInvite(db: PrismaClient, userId: string, rawCode: string, now = new Date()): Promise<{ ok: true } | { ok: false; problem: InviteProblem }> {
  const code = normalizeInviteCode(rawCode);
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { accessAt: true } });
    if (user?.accessAt) return { ok: true as const };
    const taken = await tx.$executeRaw`
      UPDATE "InviteCode" SET "uses" = "uses" + 1
      WHERE "code" = ${code} AND "uses" < "maxUses" AND "disabledAt" IS NULL AND ("expiresAt" IS NULL OR "expiresAt" > ${now})`;
    if (taken !== 1) return { ok: false as const, problem: inviteProblem(await tx.inviteCode.findUnique({ where: { code } }), now) ?? "used_up" };
    const invite = await tx.inviteCode.findUniqueOrThrow({ where: { code }, select: { id: true } });
    await tx.user.update({ where: { id: userId }, data: { accessAt: now, inviteCodeId: invite.id } });
    return { ok: true as const };
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const normalizeEmail = (raw: string): string | null => {
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
};

/** Adds an address to the waitlist. Joining twice is not an error and changes nothing. */
export async function joinWaitlist(db: PrismaClient, rawEmail: string, note = ""): Promise<{ ok: boolean; already?: boolean }> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false };
  const existing = await db.waitlistEntry.findUnique({ where: { email } });
  if (existing) return { ok: true, already: true };
  await db.waitlistEntry.create({ data: { email, note: note.trim().slice(0, 300) } });
  return { ok: true };
}

/** Gives a waitlist entry its own single-use code. Asking again returns the same code. */
export async function inviteFromWaitlist(db: PrismaClient, entryId: string, adminId: string | null, now = new Date()): Promise<{ entry: WaitlistEntry; code: InviteCode } | null> {
  const entry = await db.waitlistEntry.findUnique({ where: { id: entryId }, include: { inviteCode: true } });
  if (!entry) return null;
  if (entry.inviteCode) return { entry, code: entry.inviteCode };
  const [code] = await createInvites(db, { count: 1, maxUses: 1, label: `Waitlist: ${entry.email}`, createdById: adminId });
  const updated = await db.waitlistEntry.update({ where: { id: entryId }, data: { invitedAt: now, inviteCodeId: code!.id } });
  return { entry: updated, code: code! };
}

/** Switches "notify me when enterable" on or off for one person and one prompt, keeping the public count in step. */
export async function toggleInterest(db: PrismaClient, userId: string, promptId: string): Promise<{ wanted: boolean; count: number }> {
  const key = { promptId_userId: { promptId, userId } };
  return db.$transaction(async (tx) => {
    const had = await tx.enterInterest.findUnique({ where: key });
    if (had) await tx.enterInterest.delete({ where: key });
    else await tx.enterInterest.create({ data: { promptId, userId } });
    const by = had ? -1 : 1;
    const updated = await tx.simPrompt.update({ where: { id: promptId }, data: { wantCount: { increment: by } } });
    return { wanted: !had, count: updated.wantCount };
  });
}
