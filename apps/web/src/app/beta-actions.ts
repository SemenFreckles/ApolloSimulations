"use server";

import { track } from "@/lib/analytics";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { BRAND } from "@apollo/config";
import { createInvites, inviteFromWaitlist, joinWaitlist, logAction, normalizeEmail, prisma } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import { inviteLink } from "@/lib/beta";
import { sendMail } from "@/lib/mail";
import { requireAdminWrite } from "@/lib/session";
import { HUMAN_ERROR, verifyHuman } from "@/lib/guard";
import type { FormState } from "./actions";

/** The waitlist form on the landing page. */
export async function joinWaitlistAction(_prev: FormState, form: FormData): Promise<FormState> {
  // A field people never see. Anything that fills it in is a script; it is told it worked.
  if (String(form.get("website") ?? "")) return { ok: true };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`waitlist:${ip}`, 5, 3600))) return { error: "Too many requests from this connection. Try again in an hour." };
  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (!email) return { error: "Enter a valid email address." };
  if (!(await verifyHuman(form))) return { error: HUMAN_ERROR };
  // The reply is the same whether or not the address was already on the list.
  await joinWaitlist(prisma, email, String(form.get("note") ?? ""));
  await track("waitlist_joined");
  return { ok: true };
}

export interface InviteFormState extends FormState { codes?: string[]; label?: string }

/** Makes a batch of invite codes. */
export async function adminCreateInvites(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  const admin = await requireAdminWrite();
  const label = String(form.get("label") ?? "").trim();
  if (!label) return { error: "Give the batch a label, so you know later who these were for." };
  const days = Number(form.get("days") ?? 0);
  const codes = await createInvites(prisma, {
    count: Number(form.get("count") ?? 1), maxUses: Number(form.get("maxUses") ?? 1), label, createdById: admin.id,
    expiresAt: days > 0 ? new Date(Date.now() + Math.min(days, 365) * 86400_000) : null,
  });
  await logAction(prisma, { actorId: admin.id, action: "invites_created", targetType: "INVITE", targetId: codes[0]!.batch, reason: `${codes.length} × ${codes[0]!.maxUses} use${codes[0]!.maxUses === 1 ? "" : "s"}: ${label}` });
  revalidatePath("/admin/invites");
  return { ok: true, codes: codes.map((c) => c.code), label };
}

/** Switches one code, or a whole batch, off or back on. Accounts already let in are not affected. */
export async function adminSetInvitesDisabled(where: { id: string } | { batch: string }, disabled: boolean) {
  const admin = await requireAdminWrite();
  await prisma.inviteCode.updateMany({ where, data: { disabledAt: disabled ? new Date() : null } });
  await logAction(prisma, { actorId: admin.id, action: disabled ? "invites_disabled" : "invites_enabled", targetType: "INVITE", targetId: "id" in where ? where.id : where.batch });
  revalidatePath("/admin/invites");
}

/** One click on the waitlist: make this address its own single-use code and email it. */
export async function adminSendInvite(entryId: string) {
  const admin = await requireAdminWrite();
  const made = await inviteFromWaitlist(prisma, entryId, admin.id);
  if (!made) return;
  const link = inviteLink(made.code.code);
  const mail = await sendMail({
    to: made.entry.email,
    subject: `Your invite to ${BRAND.name}`,
    text: [
      `You asked for an invite to ${BRAND.name}. Here it is.`, "",
      `Open this link to get started:`, link, "",
      `Or sign in and enter this code when asked: ${made.code.code}`, "",
      `The code works once. If you did not ask for this, you can ignore this email.`,
    ].join("\n"),
  });
  if (mail.sent) await prisma.waitlistEntry.update({ where: { id: entryId }, data: { emailedAt: new Date() } });
  await logAction(prisma, { actorId: admin.id, action: "waitlist_invited", targetType: "WAITLIST", targetId: entryId, reason: mail.sent ? "emailed" : "email not sent" });
  revalidatePath("/admin/waitlist");
}

export async function adminRemoveWaitlistEntry(entryId: string) {
  await requireAdminWrite();
  await prisma.waitlistEntry.deleteMany({ where: { id: entryId } });
  revalidatePath("/admin/waitlist");
}

