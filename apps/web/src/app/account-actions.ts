"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BRAND, EMAIL_CATEGORIES, env } from "@apollo/config";
import { cancelDeletion, prisma, requestDeletion } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import { track } from "@/lib/analytics";
import { sendMail } from "@/lib/mail";
import { getViewer, requireWriter } from "@/lib/session";
import type { FormState } from "./actions";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The person asks to delete their own account. Everything of theirs is hidden at once; it is
 * erased when the grace period ends unless they cancel.
 */
export async function requestAccountDeletion(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  if (String(form.get("confirm") ?? "").trim().toLowerCase().replace(/^@/, "") !== viewer.profile.username) return { error: `Type your username (${viewer.profile.username}) to confirm.` };
  if (form.get("understand") !== "on") return { error: "Tick the box to confirm you understand." };
  if (viewer.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })) <= 1) return { error: "You are the only admin. Make someone else an admin before deleting this account." };
  if (!(await rateLimit(`acctdelete:${viewer.id}`, 5, 86400))) return { error: "Too many attempts today. Try again tomorrow." };
  const when = await requestDeletion(prisma, viewer.id);
  if (!when) return { error: "This account cannot be deleted right now." };
  await track("account_deletion_requested", { userId: viewer.id });
  await sendMail({
    to: viewer.email,
    subject: `Your ${BRAND.name} account will be deleted on ${day(when)}`,
    text: [
      `You asked us to delete your ${BRAND.name} account (@${viewer.profile.username}).`, "",
      `Your profile, prompts and comments are hidden now. On ${day(when)} they will be erased for good, together with your drafts, likes and personal details.`, "",
      `Changed your mind? Sign in before then and choose "Keep my account":`, `${env().APP_URL.replace(/\/$/, "")}/signin`, "",
      `If you did not ask for this, sign in now, keep your account, and check who has access to your email.`,
    ].join("\n"),
  });
  revalidatePath("/", "layout");
  redirect("/welcome");
}

export async function cancelAccountDeletion() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  if (!(await rateLimit(`acctcancel:${viewer.id}`, 10, 3600))) redirect("/slow-down");
  if (await cancelDeletion(prisma, viewer.id)) await track("account_deletion_cancelled", { userId: viewer.id });
  revalidatePath("/", "layout");
  redirect("/settings");
}

/** Which notification emails this account gets. */
export async function saveEmailPrefs(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireWriter();
  if (!(await rateLimit(`emailprefs:${viewer.id}`, 30, 3600))) return { error: "Too many changes. Try again later." };
  const prefs = Object.fromEntries(EMAIL_CATEGORIES.filter((c) => !c.required).map((c) => [c.id, form.get(c.id) === "on"]));
  await prisma.user.update({ where: { id: viewer.id }, data: { emailPrefs: { ...prefs, all: Object.values(prefs).some(Boolean) } } });
  revalidatePath("/settings");
  return { ok: true };
}
