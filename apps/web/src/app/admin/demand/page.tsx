import Link from "next/link";
import { prisma } from "@apollo/db";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Demand" };

export default async function DemandPage() {
  await requireAdmin();
  const [rows, total, people] = await Promise.all([
    prisma.simPrompt.findMany({ where: { wantCount: { gt: 0 }, status: "LIVE" }, orderBy: [{ wantCount: "desc" }, { likeCount: "desc" }], take: 100, select: { id: true, slug: true, title: true, wantCount: true, likeCount: true, genre: true, creator: { select: { profile: { select: { username: true } } } } } }),
    prisma.enterInterest.count(),
    prisma.enterInterest.findMany({ distinct: ["userId"], select: { userId: true } }),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Moderation</Link> / Demand</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Demand</h1>
          <a href="/admin/demand/export" className="btn" download>Download CSV (all prompts)</a>
        </div>
        <p className="mt-2 text-sm text-dim">How many people pressed &quot;Notify me when enterable&quot; on each prompt. {total} {total === 1 ? "request" : "requests"} from {people.length} {people.length === 1 ? "person" : "people"} in total. This is the same count that ranks the Most Wanted chart.</p>
      </div>
      {rows.length === 0 ? <p className="card p-10 text-center text-dim">Nobody has asked to enter a world yet.</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="p-4 font-medium">#</th><th className="p-4 font-medium">Prompt</th><th className="p-4 font-medium">Creator</th><th className="p-4 text-right font-medium">Want to enter</th><th className="p-4 text-right font-medium">Likes</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((p, i) => (
                <tr key={p.id}>
                  <td className="p-4 text-dim">{i + 1}</td>
                  <td className="p-4"><Link href={`/s/${p.slug}`} className="font-medium hover:underline">{p.title}</Link></td>
                  <td className="p-4 text-dim">@{p.creator.profile?.username}</td>
                  <td className="p-4 text-right font-semibold text-sun">{p.wantCount}</td>
                  <td className="p-4 text-right text-dim">{p.likeCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
