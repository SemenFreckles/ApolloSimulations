import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * The second step of admin sign-in. After an admin enters a code from their authenticator
 * app, a signed cookie records that for twelve hours. Every admin page and every admin
 * action checks it (see requireAdmin in session.ts).
 */
const COOKIE = "apollo_admin_2fa";
const HOURS = 12;
type Admin = { id: string; totpEnabledAt: Date | null };

// Bound to the moment 2FA was switched on, so resetting it signs every old session out.
const sign = (a: Admin, exp: number) => createHmac("sha256", `admin2fa:${process.env.AUTH_SECRET ?? ""}`).update(`${a.id}:${a.totpEnabledAt?.getTime() ?? 0}:${exp}`).digest("base64url");

/** Local development only: lets `DEV_SKIP_ADMIN_2FA=true` skip the second step. Never honoured in production. */
export const admin2faSkipped = () => process.env.NODE_ENV !== "production" && process.env.DEV_SKIP_ADMIN_2FA === "true";

export async function admin2faPassed(a: Admin): Promise<boolean> {
  if (!a.totpEnabledAt) return false;
  const [id, exp, mac] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (id !== a.id || !exp || !mac || Number(exp) < Date.now()) return false;
  const want = Buffer.from(sign(a, Number(exp))), got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

export async function markAdmin2fa(a: Admin): Promise<void> {
  const exp = Date.now() + HOURS * 3600_000;
  (await cookies()).set(COOKIE, `${a.id}.${exp}.${sign(a, exp)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: HOURS * 3600 });
}

export async function clearAdmin2fa(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
