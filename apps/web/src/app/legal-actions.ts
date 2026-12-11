"use server";

import { track } from "@/lib/analytics";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { LEGAL_DOCS, LEGAL_MUST_ACCEPT, MIN_AGE, ageOn } from "@apollo/config";
import { INVITE_PROBLEMS, logAction, prisma, redeemInvite } from "@apollo/db";
import { INVITE_COOKIE } from "@/lib/beta";
import { rateLimit } from "@apollo/infra";
import { signOut } from "@/auth";
import { getViewer, requireAdminWrite } from "@/lib/session";
import type { FormState } from "./actions";
import { HUMAN_ERROR, WRITE_LIMIT_ERROR, humanOk, writeLimit } from "@/lib/guard";

/**
 * The welcome step: a date of birth (once) and agreement to the current Terms and Privacy
 * Policy. Each agreement is stored with the document's version and the time. The same step
 * runs again whenever a document's version changes.
 */
export async function completeWelcome(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  if (viewer.pendingDeletion) redirect("/welcome");
  if (viewer.toAccept.length && form.get("agree") !== "on") return { error: "Tick the box to agree before continuing." };
  if (!(await writeLimit(viewer.id))) return { error: WRITE_LIMIT_ERROR };
  // Signing up is where automated accounts are stopped.
  if ((!viewer.birthDate || viewer.needsInvite) && !(await humanOk(viewer.id, form))) return { error: HUMAN_ERROR };
  const inviteCode = String(form.get("invite") ?? "").trim();
  if (viewer.needsInvite && !inviteCode) return { error: "Enter your invite code." };

  if (!viewer.birthDate) {
    const y = Number(form.get("year")), m = Number(form.get("month")), d = Number(form.get("day"));
    const birth = new Date(Date.UTC(y, m - 1, d));
    const real = Number.isInteger(y) && birth.getUTCFullYear() === y && birth.getUTCMonth() === m - 1 && birth.getUTCDate() === d;
    if (!real || y < 1900 || birth.getTime() > Date.now()) return { error: "Enter your date of birth." };
    if (ageOn(birth) < MIN_AGE) {
      // We do not keep an account, or the date, for anyone under the minimum age.
      const hasPrompts = (await prisma.simPrompt.count({ where: { creatorId: viewer.id } })) + (await prisma.game.count({ where: { ownerId: viewer.id } })) > 0;
      if (hasPrompts) await prisma.user.update({ where: { id: viewer.id }, data: { status: "BANNED" } });
      else await prisma.user.delete({ where: { id: viewer.id } });
      await signOut({ redirectTo: "/signin?age=1" });
      return {};
    }
    // The invite is spent only once the date of birth is known to be acceptable.
    if (viewer.needsInvite) {
      const used = await useInvite(viewer.id, inviteCode);
      if (used) return used;
    }
    await prisma.user.update({ where: { id: viewer.id }, data: { birthDate: birth } });
  } else if (viewer.needsInvite) {
    const used = await useInvite(viewer.id, inviteCode);
    if (used) return used;
  }
  // Signup is open: note when the account was let in, so closing signup later does not lock it out.
  if (!viewer.accessAt && !viewer.needsInvite) await prisma.user.updateMany({ where: { id: viewer.id, accessAt: null }, data: { accessAt: new Date() } });
  await prisma.legalAcceptance.createMany({
    data: LEGAL_MUST_ACCEPT.map((doc) => ({ userId: viewer.id, doc, version: LEGAL_DOCS[doc].version })),
    skipDuplicates: true,
  });
  // The first time through is the signup; later visits are only re-accepting changed terms.
  if (!viewer.birthDate) await track("signup_completed", { userId: viewer.id, props: { invited: viewer.needsInvite } });
  revalidatePath("/", "layout");
  redirect("/");
}

/** Spends an invite code on the account. Returns the message to show if it cannot be used. */
async function useInvite(userId: string, code: string): Promise<FormState | null> {
  if (!(await rateLimit(`invite:${userId}`, 10, 3600))) return { error: "Too many attempts. Try again in an hour." };
  const res = await redeemInvite(prisma, userId, code);
  if (!res.ok) return { error: INVITE_PROBLEMS[res.problem] };
  (await cookies()).delete(INVITE_COOKIE);
  return null;
}

/** A copyright takedown notice from the public form. Stored for the admin queue; nothing is removed automatically. */
export async function submitDmca(_prev: FormState, form: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`dmca:${ip}`, 5, 86400))) return { error: "Too many notices from this connection today. Please write to the designated agent instead." };
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const data = { name: text("name", 120), email: text("email", 200), organization: text("organization", 300), work: text("work", 2000), urls: text("urls", 2000), signature: text("signature", 120) };
  if (!data.name || !data.work || !data.urls || !data.signature || !data.organization) return { error: "Fill in every field." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return { error: "Enter a valid email address." };
  if (form.get("goodFaith") !== "on" || form.get("accurate") !== "on") return { error: "Both statements must be ticked for the notice to be valid." };
  const row = await prisma.dmcaRequest.create({ data });
  await logAction(prisma, { action: "dmca_received", targetType: "DMCA", targetId: row.id, reason: data.work.slice(0, 120) });
  return { ok: true };
}

export async function adminResolveDmca(id: string, form: FormData) {
  const admin = await requireAdminWrite();
  const upheld = form.get("outcome") === "upheld";
  const resolution = String(form.get("resolution") ?? "").trim().slice(0, 500);
  await prisma.dmcaRequest.update({ where: { id }, data: { status: upheld ? "RESOLVED" : "DISMISSED", resolution } });
  await logAction(prisma, { actorId: admin.id, action: upheld ? "dmca_upheld" : "dmca_rejected", targetType: "DMCA", targetId: id, reason: resolution });
  revalidatePath("/admin", "layout");
}
