import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Public URLs are /@username and /@username/game-slug; the App Router reserves "@" folders
 *    for parallel routes, so they are rewritten to the internal /u/... routes.
 * 2. Player pages for threaded builds (?coi=1) are served cross-origin isolated, which the
 *    browser requires of the embedding page before a framed game may use SharedArrayBuffer.
 * 3. Every request carries its own path in a header, so the root layout can tell whether an
 *    account that still has to finish the welcome step is on a page it may read first.
 * 4. Every page gets a Content-Security-Policy with a fresh nonce: only our own scripts (and
 *    what they load) may run, pages cannot be framed, and forms cannot post elsewhere.
 */
const origin = (url: string | undefined) => { try { return url ? new URL(url).origin : ""; } catch { return ""; } };

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  const storage = origin(process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT);
  const sentry = origin(process.env.NEXT_PUBLIC_SENTRY_DSN);
  const play = `${process.env.PLAY_PROTOCOL ?? "http"}://*.${process.env.PLAY_HOST_SUFFIX ?? "play.localhost:4000"}`;
  const turnstile = "https://challenges.cloudflare.com";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${storage}`,
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src 'self' ${storage} ${sentry} ${turnstile}${dev ? " ws: wss:" : ""}`,
    `frame-src ${play} ${turnstile}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    // Sign-in with Google or Discord leaves through a form when scripts are unavailable.
    "form-action 'self' https://accounts.google.com https://discord.com",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ").replace(/ {2,}/g, " ");
}

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  headers.set("x-nonce", nonce);
  // Next.js reads the policy from the request to put the nonce on its own scripts.
  headers.set("content-security-policy", csp);

  const m = /^\/(?:@|%40)([^/]+)(\/.*)?$/.exec(pathname);
  let res: NextResponse;
  if (m) {
    const url = req.nextUrl.clone();
    url.pathname = `/u/${m[1]}${m[2] ?? ""}`;
    res = NextResponse.rewrite(url, { request: { headers } });
    if (searchParams.get("coi") === "1") {
      res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
      res.headers.set("Cross-Origin-Embedder-Policy", "credentialless");
    }
  } else {
    res = NextResponse.next({ request: { headers } });
  }
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = { matcher: ["/((?!_next|api|media|og|favicon).*)"] };
