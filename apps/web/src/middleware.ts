import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Public URLs are /@username and /@username/game-slug; the App Router reserves "@" folders
 *    for parallel routes, so they are rewritten to the internal /u/... routes.
 * 2. Player pages for threaded builds (?coi=1) are served cross-origin isolated, which the
 *    browser requires of the embedding page before a framed game may use SharedArrayBuffer.
 * 3. Every request carries its own path in a header, so the root layout can tell whether an
 *    account that still has to finish the welcome step is on a page it may read first.
 */
export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  const m = /^\/(?:@|%40)([^/]+)(\/.*)?$/.exec(pathname);
  if (!m) return NextResponse.next({ request: { headers } });
  const url = req.nextUrl.clone();
  url.pathname = `/u/${m[1]}${m[2] ?? ""}`;
  const res = NextResponse.rewrite(url, { request: { headers } });
  if (searchParams.get("coi") === "1") {
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    res.headers.set("Cross-Origin-Embedder-Policy", "credentialless");
  }
  return res;
}

export const config = { matcher: ["/((?!_next|api|media|favicon).*)"] };
