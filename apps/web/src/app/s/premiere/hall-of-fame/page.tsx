import { BRAND } from "@apollo/config";
import type { Metadata } from "next";
import Link from "next/link";
import { finalizeDue, monthLabel, prisma } from "@apollo/db";
import { PromptCover } from "@/components/PromptCover";
import { worldsNow } from "@/lib/clock";
import { getViewer } from "@/lib/session";
import { matureOk, promptCard, visibleWhere } from "@/lib/prompts";

export const metadata: Metadata = { title: "Hall of Fame", description: "Every Monthly Premiere winner." };

export default async function HallOfFame() {
  await finalizeDue(prisma, worldsNow());
  const mature = await matureOk(await getViewer());
  const contests = await prisma.contest.findMany({ where: { finalizedAt: { not: null }, winnerId: { not: null } }, orderBy: { month: "desc" }, take: 60 });
  const winners = new Map((await prisma.simPrompt.findMany({ where: { AND: [visibleWhere(mature), { id: { in: contests.map((c) => c.winnerId!) } }] }, select: promptCard })).map((p) => [p.id, p]));
  const votes = new Map((await prisma.contestEntry.findMany({ where: { promptId: { in: [...winners.keys()] } }, select: { promptId: true, finalVotes: true } })).map((e) => [e.promptId, e.finalVotes]));
  const shown = contests.filter((c) => winners.has(c.winnerId!));
  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / <Link href="/s/premiere" className="hover:text-ink">Monthly Premiere</Link></p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Hall of Fame</h1>
      <p className="mt-2 text-dim">Every Monthly Premiere winner. The mark is permanent.</p>
      {shown.length === 0 ? <p className="card mt-8 p-12 text-center text-dim">No Premiere has finished yet. The first winner will appear here.</p> : (
        <ol className="mt-8 space-y-4">
          {shown.map((c) => {
            const p = winners.get(c.winnerId!)!;
            return (
              <li key={c.id} className="card grid gap-5 p-4 sm:grid-cols-[16rem_1fr] sm:p-5">
                <Link href={`/s/${p.slug}`}><PromptCover {...p} /></Link>
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-[0.25em] text-sun">★ {monthLabel(c.month)}</p>
                  <p className="mt-1 text-sm text-dim">Theme: {c.theme}</p>
                  <h2 className="mt-3 text-xl font-semibold"><Link href={`/s/${p.slug}`} className="hover:text-sun">{p.title}</Link></h2>
                  <p className="mt-1 line-clamp-2 text-sm text-dim">{p.logline}</p>
                  <p className="mt-3 text-sm">
                    <Link href={`/@${p.creator.profile?.username}`} className="hover:underline">{p.creator.profile?.displayName}</Link>
                    <span className="text-dim"> · {votes.get(p.id) ?? 0} votes · </span>
                    <Link href={`/s/premiere?month=${c.month}`} className="text-sun hover:underline">Full results</Link>
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
