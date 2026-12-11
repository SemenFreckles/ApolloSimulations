import { NextResponse, type NextRequest } from "next/server";
import { prisma, unsubscribe, unsubscribeTokenOk } from "@apollo/db";
import { rateLimit } from "@apollo/infra";

/**
 * One-click unsubscribe (RFC 8058): mail providers POST here when someone presses the
 * "Unsubscribe" button their mail app shows. The signed link is the only credential.
 */
export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams, u = q.get("u") ?? "", c = q.get("c") ?? "", t = q.get("t") ?? "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await rateLimit(`unsub:${ip}`, 60, 3600))) return new NextResponse(null, { status: 429 });
  if (!unsubscribeTokenOk(u, c, t)) return new NextResponse(null, { status: 400 });
  await unsubscribe(prisma, u, c as "all");
  return new NextResponse(null, { status: 200 });
}

/** People who open the link by hand are sent to the page with the button. */
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/unsubscribe${req.nextUrl.search}`, req.nextUrl.origin));
}
