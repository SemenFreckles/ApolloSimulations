import type { Prisma, PrismaClient } from "@prisma/client";

/** The audit log and the automatic signals that feed the moderation queue. */

export async function logAction(db: PrismaClient | Prisma.TransactionClient, a: { actorId?: string | null; action: string; targetType: string; targetId: string; reason?: string; data?: Prisma.InputJsonValue }): Promise<void> {
  await db.moderationAction.create({ data: { actorId: a.actorId ?? null, action: a.action, targetType: a.targetType, targetId: a.targetId, reason: (a.reason ?? "").slice(0, 500), data: a.data ?? {} } });
}

/** Raises a flag for moderators unless the same thing is already waiting for them. */
export async function raiseFlag(db: PrismaClient, f: { kind: string; targetType: string; targetId: string; summary: string; data?: Prisma.InputJsonValue }): Promise<boolean> {
  if (await db.moderationFlag.findFirst({ where: { kind: f.kind, targetId: f.targetId, status: "OPEN" }, select: { id: true } })) return false;
  await db.moderationFlag.create({ data: { ...f, data: f.data ?? {} } });
  return true;
}

export const SUSPICION = { newAccountHours: 24, likesWindowHours: 1, newAccountLikes: 5, newAccountVotes: 3, sharedDeviceVotes: 3 } as const;

/** Flags a prompt that is being liked by a burst of brand-new accounts. */
export async function checkLikePattern(db: PrismaClient, promptId: string, now = new Date()): Promise<boolean> {
  const fresh = await db.simPromptLike.count({
    where: { promptId, createdAt: { gt: new Date(now.getTime() - SUSPICION.likesWindowHours * 3600_000) }, user: { createdAt: { gt: new Date(now.getTime() - SUSPICION.newAccountHours * 3600_000) } } },
  });
  if (fresh < SUSPICION.newAccountLikes) return false;
  return raiseFlag(db, { kind: "new_account_likes", targetType: "PROMPT", targetId: promptId, summary: `${fresh} likes in the last hour came from accounts less than a day old.`, data: { count: fresh } });
}

/** Flags a contest entry being voted for by brand-new accounts, or by several accounts on one device. */
export async function checkVotePattern(db: PrismaClient, entryId: string, now = new Date()): Promise<boolean> {
  const entry = await db.contestEntry.findUnique({ where: { id: entryId }, select: { promptId: true } });
  if (!entry) return false;
  let raised = false;
  const fresh = await db.contestVote.count({ where: { entryId, user: { createdAt: { gt: new Date(now.getTime() - SUSPICION.newAccountHours * 3600_000) } } } });
  if (fresh >= SUSPICION.newAccountVotes) {
    raised = (await raiseFlag(db, { kind: "new_account_votes", targetType: "PROMPT", targetId: entry.promptId, summary: `${fresh} Premiere votes for this entry came from accounts less than a day old.`, data: { count: fresh, entryId } })) || raised;
  }
  const devices = await db.contestVote.groupBy({ by: ["deviceKey"], where: { entryId, deviceKey: { not: "" } }, _count: true });
  const worst = Math.max(0, ...devices.map((d) => d._count));
  if (worst >= SUSPICION.sharedDeviceVotes) {
    raised = (await raiseFlag(db, { kind: "shared_device_votes", targetType: "PROMPT", targetId: entry.promptId, summary: `${worst} different accounts voted for this Premiere entry from the same device.`, data: { count: worst, entryId } })) || raised;
  }
  return raised;
}
