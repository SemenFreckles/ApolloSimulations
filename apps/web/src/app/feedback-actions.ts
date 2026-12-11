"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import type { FormState } from "@/app/actions";
import { clientIp } from "@/lib/guard";
import { getViewer, requireAdminWrite } from "@/lib/session";

/** The "Send feedback" button on every page. Stored for the admin inbox; open to signed-out visitors too. */
export async function sendFeedback(_prev: FormState, form: FormData): Promise<FormState> {
  // A field people never see. Anything that fills it in is a script; it is told it worked.
  if (String(form.get("website") ?? "")) return { ok: true };
  const viewer = await getViewer();
  if (!(await rateLimit(`feedback:${viewer?.id ?? `ip:${await clientIp()}`}`, 5, 3600))) return { error: "That is a lot of feedback in one hour. Please try again later." };
  const message = String(form.get("message") ?? "").trim().slice(0, 4000);
  if (message.length < 5) return { error: "Write a few words so we know what you mean." };
  const email = viewer ? "" : String(form.get("email") ?? "").trim().slice(0, 200);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That email address does not look right. Leave it empty if you prefer." };
  const path = String(form.get("path") ?? "").slice(0, 300);
  await prisma.feedback.create({ data: { userId: viewer?.id ?? null, email, path: path.startsWith("/") ? path : "", message } });
  return { ok: true };
}

export async function adminSetFeedbackDone(id: string, done: boolean) {
  await requireAdminWrite();
  await prisma.feedback.updateMany({ where: { id }, data: { doneAt: done ? new Date() : null } });
  revalidatePath("/admin", "layout");
}
