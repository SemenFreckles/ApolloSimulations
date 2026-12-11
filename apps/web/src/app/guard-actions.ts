"use server";

import { revalidatePath } from "next/cache";
import { rateLimit } from "@apollo/infra";
import type { FormState } from "@/app/actions";
import { signIn } from "@/auth";
import { HUMAN_ERROR, clientIp, humanOk, verifyHuman } from "@/lib/guard";
import { getViewer } from "@/lib/session";

/** Passes the "I am human" check for the signed-in account, for actions that have no form of their own. */
export async function confirmHuman(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in first." };
  if (!(await rateLimit(`human:${viewer.id}`, 20, 3600))) return { error: "Too many attempts. Try again in an hour." };
  if (!(await humanOk(viewer.id, form))) return { error: HUMAN_ERROR };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Emails a sign-in link. Limited per connection and per address, and guarded by the human check. */
export async function emailSignIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!(await rateLimit(`signin:ip:${await clientIp()}`, 10, 3600)) || !(await rateLimit(`signin:to:${email}`, 5, 3600))) return { error: "Too many sign-in emails requested. Try again in an hour." };
  if (!(await verifyHuman(form))) return { error: HUMAN_ERROR };
  await signIn("nodemailer", { email, redirectTo: "/welcome" });
  return { ok: true };
}
