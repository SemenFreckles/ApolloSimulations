import { env } from "@apollo/config";
import { prisma } from "@apollo/db";
import { getViewer, requireAdmin } from "@/lib/session";

// Values that a spreadsheet would run as a formula are made inert.
const cell = (v: string | number) => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Demand per prompt as CSV: every prompt at least one person has asked to enter. Admins only. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "ADMIN" || viewer.needsOnboarding) return new Response("Not found", { status: 404 });
  // Admins must also have passed two-step sign-in; this sends them to it if not.
  await requireAdmin();
  const base = env().APP_URL.replace(/\/$/, "");
  const rows = await prisma.simPrompt.findMany({
    where: { wantCount: { gt: 0 } }, orderBy: [{ wantCount: "desc" }, { likeCount: "desc" }],
    select: { id: true, slug: true, title: true, genre: true, rating: true, status: true, wantCount: true, likeCount: true, commentCount: true, remixCount: true, viewCount: true, publishedAt: true, creator: { select: { profile: { select: { username: true } } } } },
  });
  const lines = [
    ["rank", "want_to_enter", "title", "creator", "genre", "rating", "status", "likes", "comments", "remixes", "views", "published", "url", "id"].join(","),
    ...rows.map((p, i) => [i + 1, p.wantCount, p.title, `@${p.creator.profile?.username ?? ""}`, p.genre, p.rating, p.status, p.likeCount, p.commentCount, p.remixCount, p.viewCount, p.publishedAt.toISOString().slice(0, 10), `${base}/s/${p.slug}`, p.id].map(cell).join(",")),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="demand-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
