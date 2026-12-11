import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LEGAL_DOCS, LEGAL_MUST_ACCEPT, flagDefault, type LegalDocId } from "@apollo/config";
import { prisma } from "@apollo/db";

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

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== "ADMIN") redirect("/");
  return viewer;
}
