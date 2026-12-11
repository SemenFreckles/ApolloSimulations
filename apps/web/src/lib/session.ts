import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LEGAL_DOCS, LEGAL_MUST_ACCEPT, flagDefault, type LegalDocId } from "@apollo/config";
import { prisma } from "@apollo/db";
import { rateLimit, redis } from "@apollo/infra";
import { admin2faPassed, admin2faSkipped } from "./admin2fa";

/**
 * Notes that this account used the site today: one row per account per day, written at most
 * once a day thanks to a marker in Redis. Used only for the retention figures on the admin page.
 */
async function noteActiveDay(userId: string) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    if ((await redis().set(`seen:${userId}:${day}`, "1", "EX", 90_000, "NX")) !== "OK") return;
    await prisma.userActiveDay.createMany({ data: [{ userId, day: new Date(day) }], skipDuplicates: true });
  } catch { /* never in the way of a page */ }
}

/** The signed-in user with their profile, read fresh so bans, role and flag changes apply at once. */
export const getViewer = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    include: { profile: true, flags: { select: { flag: true, enabled: true } }, acceptances: { select: { doc: true, version: true } } },
  });
  if (!user || user.status === "BANNED" || !user.profile) return null;
  await noteActiveDay(user.id);
  /** Legal documents whose current version this account has not agreed to yet. */
  const toAccept: LegalDocId[] = LEGAL_MUST_ACCEPT.filter((d) => !user.acceptances.some((a) => a.doc === d && a.version === LEGAL_DOCS[d].version));
  /** While signup is by invite only, an account that has not used an invite code yet. Admins are let in. */
  const needsInvite = !flagDefault("PUBLIC_SIGNUP") && !user.accessAt && user.role !== "ADMIN";
  /** The person asked to delete this account. Until they cancel, it can do nothing but cancel or sign out. */
  const pendingDeletion = user.status === "DELETING";
  return { ...user, profile: user.profile, toAccept, needsInvite, pendingDeletion, needsOnboarding: pendingDeletion || toAccept.length > 0 || !user.birthDate || needsInvite };
});

export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

/**
 * A signed-in account that has agreed to the current terms and given its date of birth.
 * Everything that reads or writes on a person's behalf goes through here, so an account that
 * has not finished the welcome step can do nothing else first.
 */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  if (viewer.needsOnboarding) redirect("/welcome");
  return viewer;
}

/**
 * For anything that writes: a signed-in, set-up account that is not writing implausibly fast.
 * Every server action uses this (or requireAdminWrite), on top of the action's own limit.
 */
export async function requireWriter(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!(await rateLimit(`w:${viewer.id}`, 120, 60))) redirect("/slow-down");
  return viewer;
}

/** An admin account, before the second step. Only the two-step page itself uses this. */
export async function requireAdminRole(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== "ADMIN") redirect("/");
  return viewer;
}

/**
 * Every admin page and every admin action goes through here: the account must have the admin
 * role AND have passed two-step sign-in in the last twelve hours.
 */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireAdminRole();
  if (!admin2faSkipped() && !(await admin2faPassed(viewer))) redirect("/admin/2fa");
  return viewer;
}

/** For admin actions: the admin checks, plus a ceiling on how fast one admin account can change things. */
export async function requireAdminWrite(): Promise<Viewer> {
  const viewer = await requireAdmin();
  if (!(await rateLimit(`aw:${viewer.id}`, 300, 60))) redirect("/slow-down");
  return viewer;
}
