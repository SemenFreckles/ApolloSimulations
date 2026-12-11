import { NextResponse, type NextRequest } from "next/server";
import { ROME_PASS_COOKIE, romeEnabled, verifyRomePass } from "@apollo/config/src/rome";

/**
 * The Rome prototype is hidden from users. Unless FEATURE_ROME_SIM=true, every route of this
 * app sends the visitor to the Worlds hub on the main site. The one exception is an admin
 * arriving with the signed pass the main site issues (see /worlds/rome there).
 */
export async function middleware(req: NextRequest) {
  if (romeEnabled()) return NextResponse.next();
  const fresh = req.nextUrl.searchParams.get("pass");
  if (fresh && (await verifyRomePass(fresh))) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("pass");
    const res = NextResponse.redirect(url);
    // Readable by the page so it can show the pass to the simulation server when joining.
    res.cookies.set(ROME_PASS_COOKIE, fresh, { sameSite: "lax", path: "/", maxAge: 12 * 60 * 60 });
    return res;
  }
  if (await verifyRomePass(req.cookies.get(ROME_PASS_COOKIE)?.value)) return NextResponse.next();
  const hub = `${(process.env.APP_URL ?? process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")}/worlds`;
  return NextResponse.redirect(hub);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon).*)"] };
