import type { PrismaClient } from "@prisma/client";

/**
 * Account deletion and data export.
 *
 * Deleting is in two steps. Asking for it hides everything of the account's at once (status
 * DELETING) and starts a grace period. When the period ends the account is erased: its
 * published prompts are DELETED (never edited: the immutability trigger still refuses that),
 * together with its drafts, comments, likes, follows and personal details.
 */
export const DELETION_GRACE_DAYS = 14;

/** Starts the grace period. Returns when the account will be erased, or null if it cannot be (not active). */
export async function requestDeletion(db: PrismaClient, userId: string, now = new Date()): Promise<Date | null> {
  const deleteAfter = new Date(now.getTime() + DELETION_GRACE_DAYS * 86400_000);
  const done = await db.user.updateMany({ where: { id: userId, status: "ACTIVE" }, data: { status: "DELETING", deletionRequestedAt: now, deleteAfter } });
  return done.count === 1 ? deleteAfter : null;
}

/** The person changed their mind within the grace period. Everything comes back as it was. */
export async function cancelDeletion(db: PrismaClient, userId: string): Promise<boolean> {
  const done = await db.user.updateMany({ where: { id: userId, status: "DELETING" }, data: { status: "ACTIVE", deletionRequestedAt: null, deleteAfter: null } });
  return done.count === 1;
}

export interface PurgeResult { userId: string; prompts: number; orphanedRemixes: number; storageKeys: string[] }

/**
 * Erases one account for good. Other people's remixes of its prompts stay up: the database
 * clears their link to the original and remembers that there was one.
 * Returns the storage keys (covers, avatar, banner) the caller should now delete.
 */
export async function purgeAccount(db: PrismaClient, userId: string): Promise<PurgeResult | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, profile: { select: { avatarKey: true, bannerKey: true } } } });
  if (!user) return null;
  const mine = await db.simPrompt.findMany({ where: { creatorId: userId }, select: { id: true, coverKey: true, parentId: true, status: true } });
  const ids = mine.map((p) => p.id);
  // Other people's prompts whose counters include something of this account's.
  const [liked, commented, wanted] = await Promise.all([
    db.simPromptLike.findMany({ where: { userId }, select: { promptId: true } }),
    db.simPromptComment.findMany({ where: { authorId: userId }, select: { promptId: true } }),
    db.enterInterest.findMany({ where: { userId }, select: { promptId: true } }),
  ]);
  const remixedByMe = mine.filter((p) => p.parentId && !ids.includes(p.parentId)).map((p) => p.parentId!);
  const touched = [...new Set([...liked, ...commented, ...wanted].map((r) => r.promptId).concat(remixedByMe))].filter((id) => !ids.includes(id));
  const orphanedRemixes = await db.simPrompt.count({ where: { parentId: { in: ids }, creatorId: { not: userId } } });

  await db.$transaction(async (tx) => {
    await tx.notification.deleteMany({ where: { promptId: { in: ids } } });
    await tx.versusMatch.deleteMany({ where: { OR: [{ winnerId: { in: ids } }, { loserId: { in: ids } }] } });
    await tx.moderationFlag.deleteMany({ where: { OR: [{ targetType: "PROMPT", targetId: { in: ids } }, { targetType: "PROFILE", targetId: userId }] } });
    // The prompts go, with their likes, comments and requests. This is a DELETE, the one thing
    // that may happen to a published prompt besides being hidden.
    await tx.simPrompt.deleteMany({ where: { creatorId: userId } });
    // Everything else belonging to the account goes with it (ON DELETE CASCADE).
    await tx.user.delete({ where: { id: userId } });
    for (const p of await tx.simPrompt.findMany({ where: { id: { in: touched } }, select: { id: true, _count: { select: { likes: true, comments: true, interests: true } } } })) {
      const remixCount = await tx.simPrompt.count({ where: { parentId: p.id, status: "LIVE" } });
      await tx.simPrompt.update({ where: { id: p.id }, data: { likeCount: p._count.likes, commentCount: p._count.comments, wantCount: p._count.interests, remixCount } });
    }
  }, { timeout: 60_000 });
  const storageKeys = [...mine.map((p) => p.coverKey), user.profile?.avatarKey, user.profile?.bannerKey].filter((k): k is string => !!k);
  return { userId, prompts: ids.length, orphanedRemixes, storageKeys };
}

/**
 * Erases every account whose grace period has ended. Safe to run as often as you like.
 * An account banned during its grace period is still erased on the date its owner was given.
 */
export async function purgeDue(db: PrismaClient, now = new Date()): Promise<PurgeResult[]> {
  const due = await db.user.findMany({ where: { status: { in: ["DELETING", "BANNED"] }, deleteAfter: { lte: now } }, select: { id: true } });
  const done: PurgeResult[] = [];
  for (const u of due) {
    const res = await purgeAccount(db, u.id);
    if (res) done.push(res);
  }
  return done;
}

/** Everything we hold that the person made or did, as plain data they can keep. */
export async function exportAccount(db: PrismaClient, userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      email: true, name: true, createdAt: true, birthDate: true, status: true,
      profile: { select: { username: true, displayName: true, bio: true, links: true } },
      acceptances: { select: { doc: true, version: true, acceptedAt: true }, orderBy: { acceptedAt: "asc" } },
      accounts: { select: { provider: true } },
    },
  });
  if (!user) return null;
  const [prompts, drafts, comments, likes, interests, following, followers, gameComments] = await Promise.all([
    db.simPrompt.findMany({ where: { creatorId: userId }, orderBy: { publishedAt: "asc" }, select: { id: true, slug: true, title: true, logline: true, body: true, genre: true, tags: true, era: true, place: true, mode: true, rating: true, status: true, contentHash: true, publishedAt: true, parentId: true, deletedParentId: true, likeCount: true, commentCount: true, remixCount: true, viewCount: true, wantCount: true } }),
    db.simPromptDraft.findMany({ where: { ownerId: userId }, orderBy: { updatedAt: "asc" }, select: { id: true, title: true, logline: true, body: true, genre: true, tags: true, era: true, place: true, mode: true, rating: true, sections: true, remixOfId: true, createdAt: true, updatedAt: true } }),
    db.simPromptComment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" }, select: { id: true, promptId: true, parentId: true, body: true, createdAt: true, prompt: { select: { slug: true, title: true } } } }),
    db.simPromptLike.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { createdAt: true, prompt: { select: { slug: true, title: true } } } }),
    db.enterInterest.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { createdAt: true, prompt: { select: { slug: true, title: true } } } }),
    db.follow.findMany({ where: { followerId: userId }, select: { createdAt: true, following: { select: { profile: { select: { username: true } } } } } }),
    db.follow.count({ where: { followingId: userId } }),
    db.comment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "asc" }, select: { id: true, gameId: true, body: true, createdAt: true } }),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    account: {
      email: user.email, name: user.name, createdAt: user.createdAt, dateOfBirth: user.birthDate?.toISOString().slice(0, 10) ?? null, status: user.status,
      signInMethods: [...new Set(user.accounts.map((a) => a.provider))],
      legalAgreements: user.acceptances,
    },
    profile: user.profile,
    prompts: prompts.map(({ deletedParentId, ...p }) => ({ ...p, remixOf: p.parentId ?? deletedParentId ?? null })),
    drafts,
    comments: comments.map(({ prompt, ...c }) => ({ ...c, on: prompt })),
    likes: likes.map((l) => ({ at: l.createdAt, ...l.prompt })),
    notifyMeWhenEnterable: interests.map((l) => ({ at: l.createdAt, ...l.prompt })),
    following: following.map((f) => ({ at: f.createdAt, username: f.following.profile?.username ?? null })),
    followerCount: followers,
    gameComments,
    feedback: await db.feedback.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: { message: true, path: true, createdAt: true } }),
    emailPreferences: (await db.user.findUnique({ where: { id: userId }, select: { emailPrefs: true } }))?.emailPrefs ?? {},
  };
}
