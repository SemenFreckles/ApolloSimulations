"use server";

import { requireFeature } from "@/lib/flags";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FLAGS, isFlagKey, LIMITS, SIM_LIMITS, SIM_SECTIONS, SIM_TEMPLATES, composeSections, emptySections, leftoverNotes, readSections, type Sections } from "@apollo/config";
import {
  PremiereError, Prisma, PublishError, VersusError, approveHeldPrompt, castVote, checkLikePattern, checkVotePattern, enterContest, logAction,
  normalizeFields, pinComment, prisma, publishDraft, publishProblem, raiseFlag, recordMatch, removePromptForPolicy, restorePrompt, toggleInterest,
  setCommentsEnabled, softDeletePrompt, withdrawEntry, contestPhase, contestWindow,
} from "@apollo/db";
import { rateLimit, rateRefund, redis } from "@apollo/infra";
import { worldsNow } from "@/lib/clock";
import { BLOCK_CATEGORIES, checkPrompt } from "@/lib/moderate";
import { versusKey } from "@/lib/versus";
import { expandPassage } from "@/lib/expand";
import type { FormState } from "@/app/actions";
import { storeImage } from "@/lib/images";
import { getViewer, requireAdminWrite, requireWriter, type Viewer } from "@/lib/session";
import { isAdult, matureOk } from "@/lib/prompts";
import { track } from "@/lib/analytics";
import { HUMAN_ERROR, WRITE_LIMIT_ERROR, humanOk, humanRecently, writeLimit } from "@/lib/guard";

const LIKE_MILESTONES = [1, 10, 50, 100, 500, 1000, 5000, 10000];
const UNVERIFIED = "Confirm your email address first. Likes, comments and publishing need a verified account.";
// Also false for an account that has not finished the welcome step or is being deleted.
const verified = (v: Viewer) => !!v.emailVerified && !v.needsOnboarding;
/** /s/<id> forwards to the prompt's readable address. */
const promptPath = (id: string) => `/s/${id}`;

// ── Drafts ──────────────────────────────────────────────────────

/** Starts a draft from a starter template, as a guided draft (eight sections) or a freeform page. */
export async function createDraft(templateId: string, style: "guided" | "freeform") {
  const viewer = await requireWriter();
  if ((await prisma.simPromptDraft.count({ where: { ownerId: viewer.id } })) >= SIM_LIMITS.draftsPerUser) redirect("/s/drafts?full=1");
  const template = SIM_TEMPLATES.find((t) => t.id === templateId) ?? SIM_TEMPLATES[SIM_TEMPLATES.length - 1]!;
  const sections: Sections = { ...emptySections(), ...template.sections };
  const draft = await prisma.simPromptDraft.create({
    data: { ownerId: viewer.id, genre: template.genre, mode: template.mode, body: composeSections(sections), sections: style === "guided" ? sections : undefined },
  });
  await track("draft_created", { userId: viewer.id, props: { style, template: template.id } });
  redirect(`/s/drafts/${draft.id}`);
}

/** Starts a private draft from a published prompt. Publishing it credits the original for good. */
export async function remixPrompt(promptId: string) {
  const viewer = await requireWriter();
  const source = await prisma.simPrompt.findUnique({ where: { id: promptId } });
  if (!source || source.status !== "LIVE") redirect("/s");
  if (source.rating === "MATURE" && !(await matureOk(viewer))) redirect(promptPath(promptId));
  if ((await prisma.simPromptDraft.count({ where: { ownerId: viewer.id } })) >= SIM_LIMITS.draftsPerUser) redirect("/s/drafts?full=1");
  const { title, logline, body, genre, tags, era, place, mode, rating } = source;
  const draft = await prisma.simPromptDraft.create({ data: { ownerId: viewer.id, remixOfId: source.id, title, logline, body, genre, tags, era, place, mode, rating } });
  await track("prompt_remixed", { userId: viewer.id, props: { genre } });
  redirect(`/s/drafts/${draft.id}`);
}

export interface DraftInput {
  title: string; logline: string; body: string; genre: string; tags: string; era: string; place: string; mode: string; rating: string;
  /** Present for a guided draft; its body is then always composed from these. */
  sections: Sections | null;
}

/** Autosave. Drafts are private and freely editable, so this accepts anything and tidies it. */
export async function saveDraft(draftId: string, input: DraftInput): Promise<{ ok?: true; error?: string }> {
  const viewer = await requireWriter();
  if (!(await rateLimit(`draftsave:${viewer.id}`, 120, 60))) return { error: "Saving too fast. Your next change will be saved." };
  const sections = readSections(input.sections);
  const body = sections ? composeSections(sections) : String(input.body ?? "");
  if (body.length > SIM_LIMITS.body) return { error: `Your prompt is ${body.length.toLocaleString("en")} characters; the limit is ${SIM_LIMITS.body.toLocaleString("en")}. Trim it and it will save.` };
  const done = await prisma.simPromptDraft.updateMany({
    where: { id: draftId, ownerId: viewer.id },
    data: { ...normalizeFields({ ...input, body }), sections: sections ?? Prisma.DbNull },
  });
  return done.count ? { ok: true } : { error: "This draft no longer exists." };
}

/**
 * "Help me expand this". Works on the saved draft only, returns a suggestion and changes
 * nothing; each account gets a fixed number a day.
 */
export async function expandDraft(draftId: string, target: string, passage: string): Promise<{ text?: string; error?: string }> {
  const viewer = await requireWriter();
  const draft = await prisma.simPromptDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.ownerId !== viewer.id) return { error: "This draft no longer exists." };
  const text = String(passage ?? "").trim();
  if (text.length < 12) return { error: "Write a sentence or two first, so there is something to expand." };
  if (text.length > SIM_LIMITS.expandInput) return { error: `That is a lot to expand at once. Select up to ${SIM_LIMITS.expandInput.toLocaleString("en")} characters.` };
  const section = SIM_SECTIONS.find((s) => s.id === target);
  const sections = readSections(draft.sections);
  // Everything except the passage itself, so Claude stays consistent and doesn't repeat it.
  const rest = section && sections ? composeSections({ ...sections, [section.id]: "" }) : draft.body.replace(text, "[the passage]");
  if (!(await rateLimit(`expand:${viewer.id}`, SIM_LIMITS.expandsPerDay, 86400))) return { error: `You have used today's ${SIM_LIMITS.expandsPerDay} expansions. They reset at midnight UTC.` };
  const result = await expandPassage({
    label: section?.title ?? "a passage of the prompt", purpose: section?.ask, passage: text,
    world: { title: draft.title, logline: draft.logline, genre: draft.genre, era: draft.era, place: draft.place, rest },
  });
  if ("error" in result) {
    if (result.unavailable) await rateRefund(`expand:${viewer.id}`, 86400);
    return { error: result.error };
  }
  return { text: result.text };
}

export async function setDraftCover(draftId: string, form: FormData): Promise<{ coverKey?: string | null; error?: string }> {
  const viewer = await requireWriter();
  const draft = await prisma.simPromptDraft.findUnique({ where: { id: draftId }, select: { ownerId: true } });
  if (!draft || draft.ownerId !== viewer.id) return { error: "This draft no longer exists." };
  if (form.get("remove")) {
    await prisma.simPromptDraft.update({ where: { id: draftId }, data: { coverKey: null } });
    return { coverKey: null };
  }
  if (!(await rateLimit(`cover:${viewer.id}`, 30, 3600))) return { error: "Too many uploads. Try again later." };
  const stored = await storeImage(form.get("cover"), "prompt-covers").catch(() => ({ error: "The image could not be stored. Try again." }));
  if (!stored) return { error: "Choose an image first." };
  if (typeof stored !== "string") return stored;
  await prisma.simPromptDraft.update({ where: { id: draftId }, data: { coverKey: stored } });
  return { coverKey: stored };
}

export async function deleteDraft(draftId: string) {
  const viewer = await requireWriter();
  await prisma.simPromptDraft.deleteMany({ where: { id: draftId, ownerId: viewer.id } });
  redirect("/s/drafts");
}

/** The one-way door. The form must carry the ticked confirmation. */
export async function publishDraftAction(draftId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm you understand this cannot be edited after publishing." };
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await humanOk(viewer.id, form))) return { error: HUMAN_ERROR };
  const draft = await prisma.simPromptDraft.findUnique({ where: { id: draftId } });
  if (!draft || draft.ownerId !== viewer.id) return { error: "This draft no longer exists." };
  const problem = publishProblem(normalizeFields(draft));
  if (problem) return { error: problem };
  const notes = leftoverNotes(draft.body);
  if (notes.length) return { error: `There ${notes.length === 1 ? "is still a bracketed note" : `are still ${notes.length} bracketed notes`} from the template, starting with ${notes[0]!.slice(0, 80)}. Replace or remove ${notes.length === 1 ? "it" : "them"} before publishing.` };
  if (!(await rateLimit(`publish:${viewer.id}`, SIM_LIMITS.publishesPerDay, 86400))) return { error: "You have published a lot today. Try again tomorrow." };

  const fields = normalizeFields(draft);
  if (fields.rating === "MATURE" && !isAdult(viewer)) return { error: "Only accounts aged 18 or over can publish Mature prompts. Change the rating, or revise the prompt so a lower rating fits." };
  // The automatic check: fixed rules, then the classifier.
  const verdict = await checkPrompt(fields);
  if (verdict.outcome === "block") {
    await logAction(prisma, { action: "publish_blocked", targetType: "DRAFT", targetId: draftId, reason: verdict.category, data: { userId: viewer.id, title: fields.title, by: verdict.by, explanation: verdict.explanation } });
    return { error: `This prompt can't be published. ${BLOCK_CATEGORIES[verdict.category]}${verdict.by === "classifier" && verdict.explanation ? ` (${verdict.explanation})` : ""} Your draft is still here: revise it and try again.` };
  }
  if (verdict.outcome === "rating") {
    const label = verdict.needed === "MATURE" ? "Mature" : "Teen";
    return { error: `This prompt needs a content rating of ${label} or higher. ${verdict.explanation} Go back, change the rating to ${label} (or revise the prompt), and publish again.` };
  }
  // Looks franchise-based: held for a person to review. Not public until they approve it.
  const franchise = verdict.outcome === "franchise" ? verdict : null;
  // No verdict: a moderator decides. Locally, without credentials, it goes live with a flag so development isn't blocked.
  const hold = !!franchise || (verdict.outcome === "unchecked" && (verdict.why === "declined" || verdict.why === "budget" || process.env.NODE_ENV === "production"));
  const flagged = verdict.outcome === "unchecked" && !hold;

  let id: string, slug: string;
  try {
    ({ id, slug } = await publishDraft(prisma, draftId, viewer.id, { status: hold ? "HELD" : "LIVE", flagged, statusReason: franchise ? `Copyright review: it may be based on ${franchise.name}. ${franchise.explanation}`.slice(0, 500) : "" }));
  } catch (e) {
    if (e instanceof PublishError) return { error: e.message };
    throw e;
  }
  if (franchise) {
    await raiseFlag(prisma, { kind: "franchise", targetType: "PROMPT", targetId: id, summary: `May be based on ${franchise.name}. ${franchise.explanation}`.slice(0, 400), data: { franchise: franchise.name, by: franchise.by } });
    await logAction(prisma, { action: "publish_held", targetType: "PROMPT", targetId: id, reason: `franchise: ${franchise.name}` });
  }
  if (verdict.outcome === "unchecked") await logAction(prisma, { action: hold ? "publish_held" : "publish_unchecked", targetType: "PROMPT", targetId: id, reason: verdict.why });
  await track(hold ? "prompt_held" : "prompt_published", { userId: viewer.id, props: { genre: fields.genre, mode: fields.mode, rating: fields.rating, remix: !!draft.remixOfId } });
  revalidatePath("/s", "layout");
  redirect(`/s/${slug}?${hold ? "held" : "published"}=1`);
}

// ── After publishing: the only things a creator can still do ───

export async function deletePrompt(promptId: string) {
  const viewer = await requireWriter();
  if (await softDeletePrompt(prisma, promptId, viewer.id)) {
    revalidatePath("/s", "layout");
    redirect(`/@${viewer.profile.username}`);
  }
}

export async function setPromptComments(promptId: string, enabled: boolean) {
  const viewer = await requireWriter();
  await setCommentsEnabled(prisma, promptId, viewer.id, enabled);
  revalidatePath("/s/[slug]", "page");
}

export async function pinPromptComment(promptId: string, commentId: string | null) {
  const viewer = await requireWriter();
  await pinComment(prisma, promptId, viewer.id, commentId);
  revalidatePath("/s/[slug]", "page");
}

// ── Likes and views ─────────────────────────────────────────────

/** "Notify me when enterable": one per account per prompt, not on your own prompt. */
export async function toggleEnterInterest(promptId: string): Promise<{ wanted?: boolean; error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to ask for this." };
  if (viewer.needsOnboarding) return { error: "Finish setting up your account first." };
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await rateLimit(`want:${viewer.id}`, 30, 60))) return { error: "Slow down a little." };
  const prompt = await prisma.simPrompt.findUnique({ where: { id: promptId }, select: { creatorId: true, status: true, slug: true } });
  if (!prompt || prompt.status !== "LIVE") return { error: "This prompt is no longer available." };
  if (prompt.creatorId === viewer.id) return { error: "This is your own prompt." };
  const res = await toggleInterest(prisma, viewer.id, promptId);
  if (res.wanted) await track("notify_me_clicked", { userId: viewer.id });
  revalidatePath(`/s/${prompt.slug}`);
  return { wanted: res.wanted };
}

export async function togglePromptLike(promptId: string): Promise<{ liked?: boolean; error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to like this." };
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await rateLimit(`plike:${viewer.id}`, SIM_LIMITS.likesPerMinute, 60))) {
    await raiseFlag(prisma, { kind: "rapid_likes", targetType: "PROFILE", targetId: viewer.id, summary: `@${viewer.profile.username} hit the limit of ${SIM_LIMITS.likesPerMinute} likes in a minute.` });
    return { error: "Slow down a little." };
  }
  const prompt = await prisma.simPrompt.findUnique({ where: { id: promptId }, select: { creatorId: true, status: true } });
  if (!prompt || prompt.status !== "LIVE") return { error: "This prompt is no longer available." };
  const where = { userId_promptId: { userId: viewer.id, promptId } };
  let liked: boolean;
  if (await prisma.simPromptLike.findUnique({ where })) {
    await prisma.$transaction([prisma.simPromptLike.delete({ where }), prisma.simPrompt.update({ where: { id: promptId }, data: { likeCount: { decrement: 1 } } })]);
    liked = false;
  } else {
    const [, updated] = await prisma.$transaction([
      prisma.simPromptLike.create({ data: { userId: viewer.id, promptId } }),
      prisma.simPrompt.update({ where: { id: promptId }, data: { likeCount: { increment: 1 } } }),
    ]);
    liked = true;
    await track("prompt_liked", { userId: viewer.id });
    await checkLikePattern(prisma, promptId);
    if (LIKE_MILESTONES.includes(updated.likeCount) && prompt.creatorId !== viewer.id) {
      const already = await prisma.notification.findFirst({ where: { userId: prompt.creatorId, promptId, type: "PROMPT_LIKE_MILESTONE", data: { equals: { count: updated.likeCount } } } });
      if (!already) await prisma.notification.create({ data: { userId: prompt.creatorId, type: "PROMPT_LIKE_MILESTONE", promptId, data: { count: updated.likeCount } } });
    }
  }
  revalidatePath("/s/[slug]", "page");
  return { liked };
}

/** Counts a view once per account (or per device when signed out) in any 24 hours. The creator's own visits never count. */
export async function recordPromptView(promptId: string) {
  const viewer = await getViewer();
  const prompt = await prisma.simPrompt.findUnique({ where: { id: promptId }, select: { status: true, creatorId: true } });
  // A creator reading their own prompt is not an audience.
  if (prompt?.status !== "LIVE" || prompt.creatorId === viewer?.id) return;
  let key: string;
  if (viewer) key = `u:${viewer.id}`;
  else {
    const jar = await cookies();
    let device = jar.get("apollo_device")?.value;
    if (!device || !/^[0-9a-f]{32}$/.test(device)) {
      device = randomBytes(16).toString("hex");
      jar.set("apollo_device", device, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    }
    key = `d:${device}`;
  }
  // The Redis claim makes two tabs opening at once count once; the table is the record.
  if (!(await rateLimit(`pview:${promptId}:${key}`, 1, 86400))) return;
  const since = new Date(Date.now() - 86400_000);
  if (await prisma.simPromptView.findFirst({ where: { promptId, viewerKey: key, createdAt: { gt: since } }, select: { id: true } })) return;
  await prisma.$transaction([
    prisma.simPromptView.create({ data: { promptId, viewerKey: key } }),
    prisma.simPrompt.update({ where: { id: promptId }, data: { viewCount: { increment: 1 } } }),
  ]);
}

// ── Comments ────────────────────────────────────────────────────

function readComment(form: FormData): { body: string } | { error: string } {
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > SIM_LIMITS.comment) return { error: "Comments can be up to 2,000 characters." };
  return { body };
}

export async function addPromptComment(promptId: string, parentId: string | null, _prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  if (!verified(viewer)) return { error: UNVERIFIED };
  const read = readComment(form);
  if ("error" in read) return read;
  if (!(await rateLimit(`comment:${viewer.id}`, LIMITS.commentsPerMinute, 60))) return { error: "You're commenting very fast. Give it a minute." };
  if (!(await humanOk(viewer.id, form))) return { error: HUMAN_ERROR };
  const prompt = await prisma.simPrompt.findUnique({ where: { id: promptId }, select: { creatorId: true, status: true, commentsEnabled: true } });
  if (!prompt || prompt.status !== "LIVE") return { error: "This prompt is no longer available." };
  if (!prompt.commentsEnabled) return { error: "The creator has turned comments off." };

  let threadRoot: string | null = null;
  let replyTo: string | null = null;
  if (parentId) {
    const parent = await prisma.simPromptComment.findUnique({ where: { id: parentId } });
    if (!parent || parent.promptId !== promptId || parent.hidden) return { error: "That comment no longer exists." };
    threadRoot = parent.parentId ?? parent.id; // threads are one level deep
    replyTo = parent.authorId;
  }
  await prisma.$transaction([
    prisma.simPromptComment.create({ data: { promptId, authorId: viewer.id, parentId: threadRoot, body: read.body } }),
    prisma.simPrompt.update({ where: { id: promptId }, data: { commentCount: { increment: 1 } } }),
  ]);
  const notes = [];
  if (replyTo && replyTo !== viewer.id) notes.push({ userId: replyTo, type: "PROMPT_REPLY", actorId: viewer.id, promptId });
  if (prompt.creatorId !== viewer.id && prompt.creatorId !== replyTo) notes.push({ userId: prompt.creatorId, type: "PROMPT_COMMENT", actorId: viewer.id, promptId });
  if (notes.length) await prisma.notification.createMany({ data: notes });
  await track("comment_posted", { userId: viewer.id, props: { reply: !!parentId } });
  revalidatePath("/s/[slug]", "page");
  return { ok: true };
}

/** Authors may fix their own comment for five minutes after posting it. */
export async function editPromptComment(commentId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  const read = readComment(form);
  if ("error" in read) return read;
  const comment = await prisma.simPromptComment.findUnique({ where: { id: commentId } });
  if (!comment || comment.authorId !== viewer.id) return { error: "That comment no longer exists." };
  if (Date.now() - comment.createdAt.getTime() > SIM_LIMITS.commentEditMinutes * 60_000) return { error: "Comments can be edited for five minutes after posting." };
  await prisma.simPromptComment.update({ where: { id: commentId }, data: { body: read.body, editedAt: new Date() } });
  revalidatePath("/s/[slug]", "page");
  return { ok: true };
}

export async function deletePromptComment(commentId: string) {
  const viewer = await requireWriter();
  const comment = await prisma.simPromptComment.findUnique({ where: { id: commentId }, include: { _count: { select: { replies: true } } } });
  if (!comment) return;
  if (comment.authorId !== viewer.id && viewer.role !== "ADMIN") return;
  if (comment.authorId !== viewer.id) await logAction(prisma, { actorId: viewer.id, action: "comment_deleted", targetType: "PROMPT_COMMENT", targetId: commentId, data: { body: comment.body, authorId: comment.authorId } });
  await prisma.$transaction([
    prisma.simPromptComment.delete({ where: { id: commentId } }),
    prisma.simPrompt.update({ where: { id: comment.promptId }, data: { commentCount: { decrement: 1 + comment._count.replies } } }),
    prisma.simPrompt.updateMany({ where: { id: comment.promptId, pinnedCommentId: commentId }, data: { pinnedCommentId: null } }),
  ]);
  revalidatePath("/s/[slug]", "page");
}

/** The prompt's creator (or a moderator) hides a comment from everyone else, or shows it again. */
export async function hidePromptComment(commentId: string, hidden: boolean) {
  const viewer = await requireWriter();
  const comment = await prisma.simPromptComment.findUnique({ where: { id: commentId }, include: { prompt: { select: { creatorId: true } } } });
  if (!comment || (comment.prompt.creatorId !== viewer.id && viewer.role !== "ADMIN")) return;
  await prisma.simPromptComment.update({ where: { id: commentId }, data: { hidden } });
  if (comment.prompt.creatorId !== viewer.id) await logAction(prisma, { actorId: viewer.id, action: hidden ? "comment_hidden" : "comment_unhidden", targetType: "PROMPT_COMMENT", targetId: commentId });
  if (hidden) await prisma.simPrompt.updateMany({ where: { id: comment.promptId, pinnedCommentId: commentId }, data: { pinnedCommentId: null } });
  revalidatePath("/s/[slug]", "page");
}

export async function togglePromptCommentLike(commentId: string): Promise<{ liked?: boolean; error?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to like this." };
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await rateLimit(`plike:${viewer.id}`, SIM_LIMITS.likesPerMinute, 60))) return { error: "Slow down a little." };
  const comment = await prisma.simPromptComment.findUnique({ where: { id: commentId }, select: { promptId: true, hidden: true } });
  if (!comment || comment.hidden) return { error: "That comment no longer exists." };
  const where = { userId_commentId: { userId: viewer.id, commentId } };
  const had = await prisma.simPromptCommentLike.findUnique({ where });
  await prisma.$transaction([
    had ? prisma.simPromptCommentLike.delete({ where }) : prisma.simPromptCommentLike.create({ data: { userId: viewer.id, commentId } }),
    prisma.simPromptComment.update({ where: { id: commentId }, data: { likeCount: { [had ? "decrement" : "increment"]: 1 } } }),
  ]);
  revalidatePath("/s/[slug]", "page");
  return { liked: !had };
}

// ── Moderators: remove or restore, never alter. Everything is written to the audit log. ──

export async function adminRemovePrompt(promptId: string, form: FormData) {
  const admin = await requireAdminWrite();
  const reason = String(form.get("reason") ?? "").trim() || "Removed by a moderator";
  const removed = await removePromptForPolicy(prisma, promptId, reason);
  if (removed) {
    await prisma.notification.create({ data: { userId: removed.creatorId, type: "PROMPT_REMOVED", promptId } });
    await logAction(prisma, { actorId: admin.id, action: "prompt_removed", targetType: "PROMPT", targetId: promptId, reason });
    await prisma.moderationFlag.updateMany({ where: { kind: "franchise", targetId: promptId, status: "OPEN" }, data: { status: "RESOLVED" } });
  }
  revalidatePath("/", "layout");
}

export async function adminRestorePrompt(promptId: string) {
  const admin = await requireAdminWrite();
  await restorePrompt(prisma, promptId);
  await logAction(prisma, { actorId: admin.id, action: "prompt_restored", targetType: "PROMPT", targetId: promptId });
  revalidatePath("/", "layout");
}

/** Lets a held prompt go public, exactly as it was submitted. */
export async function adminApprovePrompt(promptId: string) {
  const admin = await requireAdminWrite();
  const prompt = await approveHeldPrompt(prisma, promptId);
  if (prompt) {
    await prisma.notification.create({ data: { userId: prompt.creatorId, type: "PROMPT_APPROVED", promptId } });
    await logAction(prisma, { actorId: admin.id, action: "prompt_approved", targetType: "PROMPT", targetId: promptId });
    await prisma.moderationFlag.updateMany({ where: { kind: "franchise", targetId: promptId, status: "OPEN" }, data: { status: "DISMISSED" } });
  }
  revalidatePath("/", "layout");
}

/** A moderator has read a prompt that went live without the automatic check, and it is fine. */
export async function adminMarkReviewed(promptId: string) {
  const admin = await requireAdminWrite();
  await prisma.simPrompt.updateMany({ where: { id: promptId }, data: { flagged: false } });
  await logAction(prisma, { actorId: admin.id, action: "prompt_reviewed", targetType: "PROMPT", targetId: promptId });
  revalidatePath("/admin/prompts");
}

export async function adminResolveFlag(flagId: string, status: "RESOLVED" | "DISMISSED") {
  const admin = await requireAdminWrite();
  const flag = await prisma.moderationFlag.update({ where: { id: flagId }, data: { status } });
  await logAction(prisma, { actorId: admin.id, action: status === "RESOLVED" ? "flag_resolved" : "flag_dismissed", targetType: flag.targetType, targetId: flag.targetId, reason: flag.kind });
  revalidatePath("/admin/prompts");
}

/** Puts a prompt in, or takes it out of, the hero carousel on the home page. */
export async function adminSetFeatured(promptId: string, featured: boolean) {
  const admin = await requireAdminWrite();
  await prisma.simPrompt.updateMany({ where: { id: promptId, status: "LIVE" }, data: { featured } });
  await logAction(prisma, { actorId: admin.id, action: featured ? "prompt_featured" : "prompt_unfeatured", targetType: "PROMPT", targetId: promptId });
  revalidatePath("/s", "layout");
}

/** Sets the theme of a Monthly Premiere. The theme is fixed once anyone has entered. */
export async function adminSaveContest(_prev: FormState, form: FormData): Promise<FormState> {
  await requireFeature("PREMIERE");
  const admin = await requireAdminWrite();
  const month = String(form.get("month") ?? "");
  const theme = String(form.get("theme") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const description = String(form.get("description") ?? "").trim().slice(0, 600);
  if (!theme) return { error: "Give the Premiere a theme." };
  try { contestWindow(month); } catch { return { error: "Choose a month." }; }
  if (contestPhase(month, worldsNow()) === "closed" || contestPhase(month, worldsNow()) === "voting") return { error: "That month's entries have already closed." };
  const existing = await prisma.contest.findUnique({ where: { month }, include: { _count: { select: { entries: true } } } });
  if (existing && existing._count.entries > 0) return { error: "People have already entered this Premiere, so its theme can no longer change." };
  const contest = await prisma.contest.upsert({ where: { month }, create: { month, theme, description }, update: { theme, description } });
  await logAction(prisma, { actorId: admin.id, action: existing ? "premiere_theme_changed" : "premiere_created", targetType: "CONTEST", targetId: contest.id, reason: `${month}: ${theme}` });
  revalidatePath("/", "layout");
  return { ok: true };
}

// ── Monthly Premiere ────────────────────────────────────────────

async function deviceKey(): Promise<string> {
  const jar = await cookies();
  let device = jar.get("apollo_device")?.value;
  if (!device || !/^[0-9a-f]{32}$/.test(device)) {
    device = randomBytes(16).toString("hex");
    jar.set("apollo_device", device, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return createHash("sha256").update(device).digest("hex").slice(0, 24);
}

export async function enterPremiere(contestId: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireFeature("PREMIERE");
  const viewer = await requireWriter();
  if (!verified(viewer)) return { error: UNVERIFIED };
  try {
    await enterContest(prisma, { contestId, userId: viewer.id, promptId: String(form.get("promptId") ?? ""), now: worldsNow() });
  } catch (e) {
    if (e instanceof PremiereError) return { error: e.message };
    throw e;
  }
  revalidatePath("/s/premiere");
  return { ok: true };
}

export async function withdrawPremiereEntry(contestId: string) {
  await requireFeature("PREMIERE");
  const viewer = await requireWriter();
  await withdrawEntry(prisma, { contestId, userId: viewer.id, now: worldsNow() }).catch((e) => { if (!(e instanceof PremiereError)) throw e; });
  revalidatePath("/s/premiere");
}

export async function votePremiere(contestId: string, entryId: string): Promise<{ ok?: true; error?: string }> {
  await requireFeature("PREMIERE");
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to vote." };
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await rateLimit(`pvote:${viewer.id}`, 20, 3600))) return { error: "You have changed your vote a lot. Try again later." };
  if (!(await humanRecently(viewer.id))) return { error: "Confirm you are a person first, using the check at the top of this page." };
  try {
    await castVote(prisma, { contestId, userId: viewer.id, entryId, deviceKey: await deviceKey(), now: worldsNow() });
  } catch (e) {
    if (e instanceof PremiereError) return { error: e.message };
    throw e;
  }
  await checkVotePattern(prisma, entryId);
  revalidatePath("/s/premiere");
  return { ok: true };
}

// ── Versus ──────────────────────────────────────────────────────

export async function judgeVersus(winnerId: string): Promise<{ ok?: true; error?: string }> {
  await requireFeature("VERSUS");
  const viewer = await requireWriter();
  if (!verified(viewer)) return { error: UNVERIFIED };
  if (!(await rateLimit(`versus:${viewer.id}`, 120, 3600))) return { error: "That's a lot of matches. Come back in a while." };
  const pair = (await redis().get(versusKey(viewer.id)))?.split(":");
  if (pair?.length !== 2 || !pair.includes(winnerId)) return { error: "That match has moved on. Here is a new one." };
  try {
    await recordMatch(prisma, { userId: viewer.id, winnerId, loserId: pair.find((id) => id !== winnerId)! });
  } catch (e) {
    if (!(e instanceof VersusError)) throw e;
  }
  await redis().del(versusKey(viewer.id));
  revalidatePath("/s/versus");
  return { ok: true };
}

export async function skipVersus() {
  await requireFeature("VERSUS");
  const viewer = await requireWriter();
  if (await rateLimit(`versusskip:${viewer.id}`, 30, 3600)) await redis().del(versusKey(viewer.id));
  revalidatePath("/s/versus");
}

/**
 * An admin switches one feature on or off for one account, or clears that override so the
 * account follows the environment again. Logged.
 */
export async function adminSetFlag(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdminWrite();
  const flag = String(form.get("flag") ?? "");
  const state = String(form.get("state") ?? "");
  const username = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!isFlagKey(flag) || !FLAGS[flag].perUser) return { error: "Choose a feature that can be set per account." };
  const target = await prisma.profile.findUnique({ where: { username }, select: { userId: true } });
  if (!target) return { error: `There is no account called @${username}.` };
  if (state === "clear") await prisma.userFlag.deleteMany({ where: { userId: target.userId, flag } });
  else {
    const enabled = state === "on";
    await prisma.userFlag.upsert({ where: { userId_flag: { userId: target.userId, flag } }, create: { userId: target.userId, flag, enabled, setById: admin.id }, update: { enabled, setById: admin.id } });
  }
  await logAction(prisma, { actorId: admin.id, action: "flag_override", targetType: "PROFILE", targetId: target.userId, reason: `${flag}: ${state}` });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function adminClearFlag(userId: string, flag: string) {
  const admin = await requireAdminWrite();
  await prisma.userFlag.deleteMany({ where: { userId, flag } });
  await logAction(prisma, { actorId: admin.id, action: "flag_override", targetType: "PROFILE", targetId: userId, reason: `${flag}: clear` });
  revalidatePath("/", "layout");
}
