import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@apollo/infra";
import { track } from "@/lib/analytics";
import { sameOrigin } from "@/lib/guard";
import { getViewer } from "@/lib/session";

// Events the browser may report. Everything else is recorded by the server where it happens.
const SHARE_VIA = new Set(["copy", "native", "x", "reddit", "whatsapp"]);
// A path with ids and names taken out, so pages can be grouped without recording who was viewed.
const shape = (path: string) => path.slice(0, 200).replace(/^\/@[^/]+/, "/@handle").replace(/^\/s\/drafts\/[^/]+/, "/s/drafts/id").replace(/^\/s\/(?!new$|drafts|search|charts|premiere|versus)[^/]+$/, "/s/slug").replace(/^\/invite\/.+/, "/invite/code");

/** Page views and share clicks from the browser. No cookies; see lib/analytics.ts. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new NextResponse(null, { status: 204 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`t:${ip}`, 120, 60))) return new NextResponse(null, { status: 204 });
  const body = (await req.json().catch(() => null)) as { type?: string; path?: string; referrer?: string; via?: string; kind?: string } | null;
  const viewer = await getViewer();
  const userId = viewer?.id;
  if (body?.type === "view" && typeof body.path === "string" && body.path.startsWith("/")) {
    let ref: string | null = null;
    try { ref = body.referrer ? new URL(body.referrer).hostname : null; } catch { /* not a URL */ }
    await track("page_view", { userId, props: { path: shape(body.path), referrer: ref && ref !== req.nextUrl.hostname ? ref : null } });
  } else if (body?.type === "share" && SHARE_VIA.has(body.via ?? "")) {
    await track("prompt_shared", { userId, props: { via: body.via, kind: body.kind === "profile" ? "profile" : "prompt" } });
  }
  return new NextResponse(null, { status: 204 });
}
