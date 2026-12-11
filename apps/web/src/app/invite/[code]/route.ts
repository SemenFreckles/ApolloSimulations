import { NextResponse, type NextRequest } from "next/server";
import { env } from "@apollo/config";
import { normalizeInviteCode } from "@apollo/db";
import { INVITE_COOKIE } from "@/lib/beta";

/**
 * An invite link. Remembers the code for a month and sends the visitor to sign in; the
 * welcome step then offers it already filled in. The code is checked there, not here, so this
 * address says nothing about whether a code exists.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeInviteCode((await params).code);
  const res = NextResponse.redirect(new URL("/welcome", env().APP_URL));
  if (code.length === 14) res.cookies.set(INVITE_COOKIE, code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400, secure: env().APP_URL.startsWith("https") });
  return res;
}
