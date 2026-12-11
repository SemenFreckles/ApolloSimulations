/**
 * The Rome prototype is hidden unless FEATURE_ROME_SIM=true. While it is off, an account that an admin
 * has switched Rome on for is given a short-lived signed pass by the main app; the Rome
 * web app and its server each verify the pass themselves. Uses Web Crypto so the same code
 * runs in Node and in Next.js middleware. No imports: three apps load this file.
 */
export const romeEnabled = (): boolean => process.env.FEATURE_ROME_SIM === "true"; // = flagDefault("ROME_SIM"); kept import-free for middleware

export const ROME_PASS_COOKIE = "rome_pass";
const TTL_MS = 12 * 60 * 60 * 1000;

const secret = (): string => process.env.AUTH_SECRET ?? "";
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function mac(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`rome-pass:${payload}`)));
}

export async function signRomePass(userId: string, now = Date.now()): Promise<string> {
  const payload = `${userId}.${now + TTL_MS}`;
  return `${payload}.${await mac(payload)}`;
}

export async function verifyRomePass(token: unknown, now = Date.now()): Promise<boolean> {
  if (typeof token !== "string" || secret().length < 16) return false;
  const i = token.lastIndexOf(".");
  if (i < 0) return false;
  const payload = token.slice(0, i);
  const expires = Number(payload.split(".")[1]);
  if (!Number.isFinite(expires) || expires < now) return false;
  const want = await mac(payload);
  const got = token.slice(i + 1);
  if (want.length !== got.length) return false;
  let diff = 0;
  for (let k = 0; k < want.length; k++) diff |= want.charCodeAt(k) ^ got.charCodeAt(k);
  return diff === 0;
}

/** Whether a request may reach Rome: the flag is on, or it carries a valid admin pass. */
export async function romeAllowed(pass: unknown): Promise<boolean> {
  return romeEnabled() || (await verifyRomePass(pass));
}
