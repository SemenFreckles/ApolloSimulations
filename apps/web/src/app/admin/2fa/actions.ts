"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { logAction, prisma } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import type { FormState } from "@/app/actions";
import { admin2faPassed, clearAdmin2fa, markAdmin2fa } from "@/lib/admin2fa";
import { requireAdminRole } from "@/lib/session";
import { hashRecoveryCode, newRecoveryCodes, newTotpSecret, openSecret, sealSecret, totpValid } from "@/lib/totp";

export interface TwoFactorState extends FormState { recovery?: string[] }
const TOO_MANY = "Too many attempts. Wait fifteen minutes and try again.";

/** Step 1 of setup: make a secret for the authenticator app. Nothing is switched on until a code is confirmed. */
export async function beginTotpSetup() {
  const admin = await requireAdminRole();
  if (admin.totpEnabledAt) redirect("/admin/2fa");
  if (!(await rateLimit(`2fa:${admin.id}`, 10, 900))) return;
  await prisma.user.update({ where: { id: admin.id }, data: { totpSecret: sealSecret(newTotpSecret()) } });
  revalidatePath("/admin/2fa");
}

/** Step 2 of setup: the first code from the app proves it was set up correctly. Returns the recovery codes, once. */
export async function confirmTotpSetup(_prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const admin = await requireAdminRole();
  if (admin.totpEnabledAt) return { error: "Two-step sign-in is already on." };
  if (!(await rateLimit(`2fa:${admin.id}`, 10, 900))) return { error: TOO_MANY };
  const secret = admin.totpSecret && openSecret(admin.totpSecret);
  if (!secret) return { error: "Start the setup again." };
  if (!totpValid(secret, String(form.get("code") ?? ""))) return { error: "That code is not right. Check your device's clock and enter the newest code." };
  const recovery = newRecoveryCodes(), totpEnabledAt = new Date();
  await prisma.user.update({ where: { id: admin.id }, data: { totpEnabledAt, totpRecovery: recovery.map(hashRecoveryCode) } });
  await markAdmin2fa({ id: admin.id, totpEnabledAt });
  await logAction(prisma, { action: "admin_2fa_enabled", targetType: "PROFILE", targetId: admin.id, actorId: admin.id });
  return { ok: true, recovery };
}

/** The second step itself: a code from the app, or one of the recovery codes (each works once). */
export async function verifyTotp(_prev: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdminRole();
  if (!admin.totpEnabledAt || !admin.totpSecret) redirect("/admin/2fa");
  if (!(await rateLimit(`2fa:${admin.id}`, 10, 900))) return { error: TOO_MANY };
  const code = String(form.get("code") ?? "").trim();
  const secret = openSecret(admin.totpSecret);
  let ok = !!secret && totpValid(secret, code);
  if (!ok && code.length > 6) {
    const hash = hashRecoveryCode(code);
    if (admin.totpRecovery.includes(hash)) {
      // Removed in the same statement that checks it is still there, so one code cannot be used twice at once.
      const used = await prisma.user.updateMany({ where: { id: admin.id, totpRecovery: { has: hash } }, data: { totpRecovery: admin.totpRecovery.filter((h) => h !== hash) } });
      ok = used.count === 1;
      if (ok) await logAction(prisma, { action: "admin_2fa_recovery_used", targetType: "PROFILE", targetId: admin.id, actorId: admin.id });
    }
  }
  if (!ok) return { error: "That code is not right." };
  await markAdmin2fa(admin);
  redirect("/admin");
}

/** Ends the admin session on this device without signing out of the site. */
export async function lockAdmin() {
  const admin = await requireAdminRole();
  if (!(await rateLimit(`2fa:${admin.id}`, 10, 900))) redirect("/slow-down");
  await clearAdmin2fa();
  redirect("/");
}

/** New recovery codes; the old ones stop working. Needs a current code. */
export async function regenerateRecovery(_prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const admin = await requireAdminRole();
  if (!(await admin2faPassed(admin)) || !admin.totpSecret) redirect("/admin/2fa");
  if (!(await rateLimit(`2fa:${admin.id}`, 10, 900))) return { error: TOO_MANY };
  const secret = openSecret(admin.totpSecret);
  if (!secret || !totpValid(secret, String(form.get("code") ?? ""))) return { error: "That code is not right." };
  const recovery = newRecoveryCodes();
  await prisma.user.update({ where: { id: admin.id }, data: { totpRecovery: recovery.map(hashRecoveryCode) } });
  return { ok: true, recovery };
}
