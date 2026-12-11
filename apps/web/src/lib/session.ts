import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LEGAL_DOCS, LEGAL_MUST_ACCEPT, type LegalDocId } from "@apollo/config";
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
  return { ...user, profile: user.profile, toAccept, needsOnboarding: toAccept.length > 0 || !user.birthDate };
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
