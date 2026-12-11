import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient, Rating, SimGenre, SimMode, SimPrompt } from "@prisma/client";
import { SIM_GENRES, SIM_LIMITS, slugify } from "@apollo/config";

/**
 * Everything that is written to a published prompt goes through this file. There is
 * deliberately no function here that changes a prompt's title, logline, body, genre, tags,
 * setting, mode, rating, cover, creator or parent, and the database refuses such an UPDATE
 * anyway (trigger `sim_prompt_lock`).
 */

export interface PromptFields {
  title: string;
  logline: string;
  body: string;
  genre: SimGenre;
  tags: string[];
  era: string;
  place: string;
  mode: SimMode;
  rating: Rating;
}

export const LOCKED_COLUMNS = ["id", "creatorId", "slug", "title", "logline", "body", "genre", "tags", "era", "place", "mode", "rating", "coverKey", "parentId", "contentHash", "publishedAt", "deletedParentId"] as const;

const oneLine = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function cleanTags(input: unknown): string[] {
  const list = Array.isArray(input) ? input.map(String) : String(input ?? "").split(",");
  return [...new Set(list.map((t) => slugify(t.trim()).slice(0, SIM_LIMITS.tagLength)).filter((t) => t && t !== "game"))].slice(0, SIM_LIMITS.tags);
}

/** Tidies what a creator typed. Used for drafts (lenient) and again, strictly, at publish. */
export function normalizeFields(input: Partial<Record<keyof PromptFields, unknown>>): PromptFields {
  const genre = SIM_GENRES.some((g) => g.id === input.genre) ? (input.genre as SimGenre) : "OTHER";
  const mode = (["PUBLIC", "PRIVATE", "BOTH"] as const).find((m) => m === input.mode) ?? "BOTH";
  const rating = (["EVERYONE", "TEEN", "MATURE"] as const).find((r) => r === input.rating) ?? "EVERYONE";
  return {
    title: oneLine(input.title, SIM_LIMITS.title),
    logline: oneLine(input.logline, SIM_LIMITS.logline),
    body: String(input.body ?? "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim().slice(0, SIM_LIMITS.body),
    genre, mode, rating,
    tags: cleanTags(input.tags),
    era: oneLine(input.era, SIM_LIMITS.era),
    place: oneLine(input.place, SIM_LIMITS.place),
  };
}

/** Why these fields cannot be published yet, or null. */
export function publishProblem(f: PromptFields): string | null {
  if (!f.title) return "Give your world a title.";
  if (!f.logline) return "Add a one-sentence logline. It is what people see on the card.";
  if (f.body.length < SIM_LIMITS.minBody) return `The prompt itself is too short to be a blueprint yet. Write at least ${SIM_LIMITS.minBody} characters.`;
  return null;
}

/**
 * The exact text that is hashed. Field order is fixed and the format is versioned, so the
 * hash of a prompt can be recomputed by anyone from what the page shows.
 */
export function canonicalPrompt(f: PromptFields & { creatorId: string; parentId: string | null }): string {
  return JSON.stringify({
    v: 1, title: f.title, logline: f.logline, body: f.body, genre: f.genre, tags: f.tags, era: f.era, place: f.place,
    mode: f.mode, rating: f.rating, creatorId: f.creatorId, parentId: f.parentId,
  });
}

export function promptHash(f: PromptFields & { creatorId: string; parentId: string | null }): string {
  return createHash("sha256").update(canonicalPrompt(f), "utf8").digest("hex");
}

export class PublishError extends Error {}

interface PublishInput extends PromptFields {
  creatorId: string;
  parentId?: string | null;
  coverKey?: string | null;
  isSeed?: boolean;
  featured?: boolean;
  publishedAt?: Date;
  /** HELD: published but waiting for a moderator before anyone else can see it. */
  status?: "LIVE" | "HELD";
  /** Went live without the automatic check; listed for moderators to look at. */
  flagged?: boolean;
  statusReason?: string;
}

/**
 * The readable part of a prompt's URL: the title in lower case with hyphens, then a short
 * random suffix so two prompts with one title never collide and no slug is ever a route name.
 */
export function promptSlug(title: string): string {
  const base = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "prompt";
  return `${base}-${randomBytes(4).toString("hex").slice(0, 6)}`;
}

/** Creates the permanent record. The only INSERT into SimPrompt anywhere. */
export async function publishPrompt(db: PrismaClient | Prisma.TransactionClient, input: PublishInput): Promise<SimPrompt> {
  const fields = normalizeFields(input);
  const problem = publishProblem(fields);
  if (problem) throw new PublishError(problem);
  let parentId: string | null = null;
  if (input.parentId) {
    const parent = await db.simPrompt.findUnique({ where: { id: input.parentId }, select: { id: true, status: true, body: true } });
    // A remix of something that has since been taken down is published as an original.
    if (parent && parent.status === "LIVE") {
      if (parent.body === fields.body) throw new PublishError("This is still word for word the prompt you are remixing. Change it to make it yours before publishing.");
      parentId = parent.id;
    }
  }
  const prompt = await db.simPrompt.create({
    data: {
      ...fields, creatorId: input.creatorId, parentId, coverKey: input.coverKey ?? null, slug: promptSlug(fields.title),
      contentHash: promptHash({ ...fields, creatorId: input.creatorId, parentId }),
      isSeed: input.isSeed ?? false, featured: input.featured ?? false, status: input.status ?? "LIVE", flagged: input.flagged ?? false, statusReason: input.statusReason ?? "",
      ...(input.publishedAt ? { publishedAt: input.publishedAt } : {}),
    },
  });
  if (parentId && prompt.status === "LIVE") await db.simPrompt.update({ where: { id: parentId }, data: { remixCount: { increment: 1 } } });
  return prompt;
}

/** Tells followers, and the creator of the original if this is a remix, that a prompt is now public. */
export async function announcePrompt(db: PrismaClient, prompt: Pick<SimPrompt, "id" | "creatorId" | "parentId">): Promise<void> {
  const followers = await db.follow.findMany({ where: { followingId: prompt.creatorId }, select: { followerId: true } });
  const notes: Prisma.NotificationCreateManyInput[] = followers.map((f) => ({ userId: f.followerId, type: "NEW_PROMPT", actorId: prompt.creatorId, promptId: prompt.id }));
  if (prompt.parentId) {
    const parent = await db.simPrompt.findUnique({ where: { id: prompt.parentId }, select: { creatorId: true } });
    if (parent && parent.creatorId !== prompt.creatorId) notes.push({ userId: parent.creatorId, type: "PROMPT_REMIXED", actorId: prompt.creatorId, promptId: prompt.id });
  }
  if (notes.length) await db.notification.createMany({ data: notes });
}

/** A moderator lets a held prompt go public. Its content is exactly what was submitted. */
export async function approveHeldPrompt(db: PrismaClient, promptId: string): Promise<SimPrompt | null> {
  const done = await db.simPrompt.updateMany({ where: { id: promptId, status: "HELD" }, data: { status: "LIVE", flagged: false } });
  if (done.count !== 1) return null;
  await countAsRemix(db, promptId, 1);
  const prompt = await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } });
  await announcePrompt(db, prompt);
  return prompt;
}

/** Turns a draft into a published prompt, tells followers (unless it is held), and discards the draft. */
export async function publishDraft(db: PrismaClient, draftId: string, ownerId: string, opts: { status?: "LIVE" | "HELD"; flagged?: boolean; statusReason?: string } = {}): Promise<SimPrompt> {
  const prompt = await db.$transaction(async (tx) => {
    const draft = await tx.simPromptDraft.findUnique({ where: { id: draftId } });
    if (!draft || draft.ownerId !== ownerId) throw new PublishError("That draft no longer exists.");
    const created = await publishPrompt(tx, { ...draft, creatorId: ownerId, parentId: draft.remixOfId, ...opts });
    await tx.simPromptDraft.delete({ where: { id: draftId } });
    return created;
  });
  if (prompt.status === "LIVE") await announcePrompt(db, prompt);
  return prompt;
}

/** An original's remix count covers only remixes people can still see. */
async function countAsRemix(db: PrismaClient, promptId: string, by: 1 | -1): Promise<void> {
  const prompt = await db.simPrompt.findUnique({ where: { id: promptId }, select: { parentId: true } });
  if (prompt?.parentId) await db.simPrompt.update({ where: { id: prompt.parentId }, data: { remixCount: { increment: by } } });
}

/** A creator removes their own prompt. It disappears for everyone, with its likes and comments; the row is kept. */
export async function softDeletePrompt(db: PrismaClient, promptId: string, actorId: string): Promise<boolean> {
  const done = await db.simPrompt.updateMany({ where: { id: promptId, creatorId: actorId, status: "LIVE" }, data: { status: "DELETED" } });
  if (done.count === 1) await countAsRemix(db, promptId, -1);
  return done.count === 1;
}

/** A moderator takes a prompt down for breaking the rules. The content is hidden, never altered. */
export async function removePromptForPolicy(db: PrismaClient, promptId: string, reason: string): Promise<SimPrompt | null> {
  const prompt = await db.simPrompt.findUnique({ where: { id: promptId } });
  if (!prompt || prompt.status === "DELETED") return null;
  if (prompt.status === "LIVE") await countAsRemix(db, promptId, -1);
  return db.simPrompt.update({ where: { id: promptId }, data: { status: "REMOVED", statusReason: reason.slice(0, 300), featured: false } });
}

export async function restorePrompt(db: PrismaClient, promptId: string): Promise<void> {
  const done = await db.simPrompt.updateMany({ where: { id: promptId, status: "REMOVED" }, data: { status: "LIVE", statusReason: "" } });
  if (done.count === 1) await countAsRemix(db, promptId, 1);
}

export async function setCommentsEnabled(db: PrismaClient, promptId: string, creatorId: string, enabled: boolean): Promise<void> {
  await db.simPrompt.updateMany({ where: { id: promptId, creatorId }, data: { commentsEnabled: enabled } });
}

/** The creator pins one top-level comment (or none). */
export async function pinComment(db: PrismaClient, promptId: string, creatorId: string, commentId: string | null): Promise<void> {
  if (commentId) {
    const c = await db.simPromptComment.findUnique({ where: { id: commentId }, select: { promptId: true, parentId: true } });
    if (!c || c.promptId !== promptId || c.parentId) return;
  }
  await db.simPrompt.updateMany({ where: { id: promptId, creatorId }, data: { pinnedCommentId: commentId } });
}
