"use server";

import { track } from "@/lib/analytics";
import { requireFeature } from "@/lib/flags";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ASPECT_RATIOS, CONTROLS, GENRES, LIMITS, REPORT_REASONS, RESERVED_USERNAMES, USERNAME_RE, slugify } from "@apollo/config";
import { logAction, prisma, publishIfReady } from "@apollo/db";
import { deletePrefix, rateLimit } from "@apollo/infra";
import { signOut } from "@/auth";
import { storeImage } from "@/lib/images";
import { requireAdminWrite, requireWriter } from "@/lib/session";

export interface FormState {
  ok?: boolean;
  error?: string;
}

const LIKE_MILESTONES = [1, 10, 50, 100, 500, 1000, 5000, 10000];

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

// ── Social ──────────────────────────────────────────────────────

export async function toggleLike(gameId: string) {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const game = await prisma.game.findUnique({ where: { id: gameId }, select: { id: true, ownerId: true, status: true } });
  if (!game || game.status !== "LIVE") return;
  const where = { userId_gameId: { userId: viewer.id, gameId } };
  if (await prisma.like.findUnique({ where })) {
    await prisma.$transaction([prisma.like.delete({ where }), prisma.game.update({ where: { id: gameId }, data: { likeCount: { decrement: 1 } } })]);
  } else {
    const [, updated] = await prisma.$transaction([
      prisma.like.create({ data: { userId: viewer.id, gameId } }),
      prisma.game.update({ where: { id: gameId }, data: { likeCount: { increment: 1 } } }),
    ]);
    if (LIKE_MILESTONES.includes(updated.likeCount) && game.ownerId !== viewer.id) {
      const already = await prisma.notification.findFirst({ where: { userId: game.ownerId, gameId, type: "LIKE_MILESTONE", data: { equals: { count: updated.likeCount } } } });
      if (!already) await prisma.notification.create({ data: { userId: game.ownerId, type: "LIKE_MILESTONE", gameId, data: { count: updated.likeCount } } });
    }
  }
  revalidatePath("/u/[username]/[slug]", "page");
}

export async function toggleFollow(userId: string) {
  const viewer = await requireWriter();
  if (userId === viewer.id) return;
  const where = { followerId_followingId: { followerId: viewer.id, followingId: userId } };
  if (await prisma.follow.findUnique({ where })) {
    await prisma.follow.delete({ where });
  } else {
    if (!(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) return;
    await prisma.follow.create({ data: { followerId: viewer.id, followingId: userId } });
    await prisma.notification.create({ data: { userId, type: "NEW_FOLLOWER", actorId: viewer.id } });
    await track("follow", { userId: viewer.id });
  }
  revalidatePath("/u/[username]", "layout");
}

export async function addComment(gameId: string, parentId: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > 2000) return { error: "Comments can be up to 2,000 characters." };
  if (!(await rateLimit(`comment:${viewer.id}`, LIMITS.commentsPerMinute, 60))) return { error: "You're commenting very fast. Give it a minute." };
  const game = await prisma.game.findUnique({ where: { id: gameId }, select: { ownerId: true, status: true } });
  if (!game || game.status !== "LIVE") return { error: "This game isn't available." };

  let threadRoot: string | null = null;
  let replyTo: string | null = null;
  if (parentId) {
    const parent = await prisma.comment.findUnique({ where: { id: parentId } });
    if (!parent || parent.gameId !== gameId) return { error: "That comment no longer exists." };
    threadRoot = parent.parentId ?? parent.id; // threads are one level deep
    replyTo = parent.authorId;
  }
  await prisma.$transaction([
    prisma.comment.create({ data: { gameId, authorId: viewer.id, parentId: threadRoot, body } }),
    prisma.game.update({ where: { id: gameId }, data: { commentCount: { increment: 1 } } }),
  ]);
  const recipients = new Set([game.ownerId, replyTo].filter((id): id is string => !!id && id !== viewer.id));
  if (recipients.size) {
    await prisma.notification.createMany({
      data: [...recipients].map((userId) => ({ userId, type: userId === replyTo ? "REPLY" : "COMMENT", actorId: viewer.id, gameId })),
    });
  }
  revalidatePath("/u/[username]/[slug]", "page");
  return { ok: true };
}

/** Authors can delete their own comments; the game's creator and admins can delete any. */
export async function deleteComment(commentId: string) {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const comment = await prisma.comment.findUnique({ where: { id: commentId }, include: { game: { select: { ownerId: true } }, _count: { select: { replies: true } } } });
  if (!comment) return;
  if (comment.authorId !== viewer.id && comment.game.ownerId !== viewer.id && viewer.role !== "ADMIN") return;
  await prisma.$transaction([
    prisma.comment.delete({ where: { id: commentId } }),
    prisma.game.update({ where: { id: comment.gameId }, data: { commentCount: { decrement: 1 + comment._count.replies } } }),
  ]);
  revalidatePath("/u/[username]/[slug]", "page");
}

export async function submitReport(targetType: "GAME" | "COMMENT" | "PROFILE" | "PROMPT" | "PROMPT_COMMENT", targetId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  const reason = String(form.get("reason") ?? "");
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { error: "Pick a reason." };
  if (!(await rateLimit(`report:${viewer.id}`, LIMITS.reportsPerHour, 3600))) return { error: "You've sent a lot of reports. Try again later." };
  const exists =
    targetType === "GAME" ? await prisma.game.findUnique({ where: { id: targetId }, select: { id: true } })
    : targetType === "COMMENT" ? await prisma.comment.findUnique({ where: { id: targetId }, select: { id: true } })
    : targetType === "PROMPT" ? await prisma.simPrompt.findUnique({ where: { id: targetId }, select: { id: true } })
    : targetType === "PROMPT_COMMENT" ? await prisma.simPromptComment.findUnique({ where: { id: targetId }, select: { id: true } })
    : await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!exists) return { error: "That no longer exists." };
  await prisma.report.create({ data: { reporterId: viewer.id, targetType, targetId, reason, details: String(form.get("details") ?? "").slice(0, 1000) } });
  return { ok: true };
}

export async function markNotificationsRead() {
  const viewer = await requireWriter();
  await prisma.notification.updateMany({ where: { userId: viewer.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

// ── Games ───────────────────────────────────────────────────────

const Details = z.object({
  title: z.string().trim().min(1, "Give your game a title.").max(80),
  description: z.string().trim().max(5000),
  genre: z.enum(GENRES),
  orientation: z.enum(["LANDSCAPE", "PORTRAIT"]),
  aspectRatio: z.enum(ASPECT_RATIOS),
  rating: z.enum(["EVERYONE", "TEEN", "MATURE"]),
  visibility: z.enum(["PUBLIC", "UNLISTED", "PRIVATE", "DRAFT"]),
});

export async function saveGameDetails(gameId: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || game.ownerId !== viewer.id) return { error: "Game not found." };

  const parsed = Details.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const d = parsed.data;
  if (d.visibility !== "DRAFT" && d.visibility !== "PRIVATE" && !viewer.emailVerified) return { error: "Verify your email address before publishing." };

  const controls = form.getAll("controls").map(String).filter((c) => (CONTROLS as readonly string[]).includes(c));
  const tags = [...new Set(String(form.get("tags") ?? "").split(",").map((t) => slugify(t.trim()).slice(0, 24)).filter((t) => t && t !== "game"))].slice(0, 8);

  const cover = await storeImage(form.get("cover"), `covers/${game.id}`);
  if (cover && typeof cover === "object") return { error: cover.error };

  // The slug (and so the URL) is fixed once a game has been published.
  let slug = game.slug;
  if (!game.publishedAt && d.title !== game.title) {
    const base = slugify(d.title);
    slug = base;
    for (let i = 2; ; i++) {
      const clash = await prisma.game.findUnique({ where: { ownerId_slug: { ownerId: viewer.id, slug } } });
      if (!clash || clash.id === game.id) break;
      slug = `${base}-${i}`;
    }
  }

  await prisma.$transaction([
    prisma.gameTag.deleteMany({ where: { gameId } }),
    prisma.game.update({
      where: { id: gameId },
      data: {
        ...d, slug, controls, madeWithAi: form.get("madeWithAi") === "on",
        ...(typeof cover === "string" ? { coverKey: cover } : {}),
        tags: { create: tags.map((t) => ({ tag: { connectOrCreate: { where: { slug: t }, create: { slug: t, name: t } } } })) },
      },
    }),
  ]);
  await publishIfReady(gameId);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteGame(gameId: string) {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || (game.ownerId !== viewer.id && viewer.role !== "ADMIN")) return;
  await prisma.game.delete({ where: { id: gameId } });
  await Promise.all([deletePrefix(`bundles/${gameId}/`), deletePrefix(`uploads/${gameId}/`), deletePrefix(`media/games/${gameId}/`), deletePrefix(`media/covers/${gameId}/`)]).catch(() => {});
  revalidatePath("/", "layout");
  redirect("/studio");
}

export async function togglePin(gameId: string) {
  await requireFeature("GAME_UPLOADS");
  const viewer = await requireWriter();
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || game.ownerId !== viewer.id) return;
  await prisma.game.update({ where: { id: gameId }, data: { pinnedAt: game.pinnedAt ? null : new Date() } });
  revalidatePath("/", "layout");
}

// ── Profile ─────────────────────────────────────────────────────

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const displayName = String(form.get("displayName") ?? "").trim().slice(0, 40);
  if (!USERNAME_RE.test(username)) return { error: "Usernames are 3-24 characters: lowercase letters, numbers and underscores." };
  if (!displayName) return { error: "Add a display name." };
  if (username !== viewer.profile.username) {
    if (RESERVED_USERNAMES.has(username) || (await prisma.profile.findUnique({ where: { username } }))) return { error: "That username is taken." };
  }
  const links = String(form.get("links") ?? "").split(/\s+/).filter((l) => /^https:\/\/[^\s]+$/.test(l)).slice(0, 5);
  const avatar = await storeImage(form.get("avatar"), `avatars/${viewer.id}`);
  if (avatar && typeof avatar === "object") return { error: avatar.error };
  const banner = await storeImage(form.get("banner"), `banners/${viewer.id}`);
  if (banner && typeof banner === "object") return { error: banner.error };
  await prisma.profile.update({
    where: { userId: viewer.id },
    data: {
      username, displayName, bio: String(form.get("bio") ?? "").trim().slice(0, 300), links,
      ...(typeof avatar === "string" ? { avatarKey: avatar } : {}),
      ...(typeof banner === "string" ? { bannerKey: banner } : {}),
    },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

// ── Admin ───────────────────────────────────────────────────────

export async function adminSetGameStatus(gameId: string, action: "unpublish" | "restore" | "approve") {
  await requireFeature("GAME_UPLOADS");
  await requireAdminWrite();
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game) return;
  await prisma.game.update({
    where: { id: gameId },
    data:
      action === "unpublish" ? { status: "UNPUBLISHED", flaggedForReview: false }
      : action === "restore" ? { status: game.currentVersionId ? "LIVE" : "FAILED" }
      : { flaggedForReview: false },
  });
  if (action === "unpublish") await prisma.notification.create({ data: { userId: game.ownerId, type: "GAME_UNPUBLISHED", gameId } });
  revalidatePath("/", "layout");
}

export async function adminSetUserStatus(userId: string, status: "ACTIVE" | "BANNED") {
  const admin = await requireAdminWrite();
  if (userId === admin.id) return;
  await prisma.user.update({ where: { id: userId }, data: { status } });
  await logAction(prisma, { actorId: admin.id, action: status === "BANNED" ? "user_banned" : "user_unbanned", targetType: "PROFILE", targetId: userId });
  revalidatePath("/", "layout");
}

export async function adminResolveReport(reportId: string, status: "RESOLVED" | "DISMISSED") {
  const admin = await requireAdminWrite();
  await prisma.report.update({ where: { id: reportId }, data: { status, resolvedById: admin.id } });
  revalidatePath("/admin");
}
