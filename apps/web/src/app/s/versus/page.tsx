import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, simGenre } from "@apollo/config";
import { prisma } from "@apollo/db";
import { PromptCover } from "@/components/PromptCover";
import { VersusArena, type Contender } from "@/components/VersusArena";
import { getViewer } from "@/lib/session";
import { currentVersusPair } from "@/lib/versus";
import { matureOk } from "@/lib/prompts";

export const metadata: Metadata = { title: "Versus", description: "Two worlds. Which would you rather live in?" };

export default async function VersusPage() {
  const viewer = await getViewer();
  const head = (
    <div className="text-center">
      <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / Versus</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Which world would you rather live in?</h1>
      <p className="mx-auto mt-3 max-w-xl text-dim">Pick one. Every choice moves both worlds on the <Link href="/s/charts/versus-ranking" className="text-sun hover:underline">Versus Ranking</Link> chart.</p>
    </div>
  );
  if (!viewer) return <div className="mx-auto max-w-3xl">{head}<p className="card mt-10 p-12 text-center"><Link href="/signin" className="btn btn-primary">Sign in to play Versus</Link></p></div>;
  if (!viewer.emailVerified) return <div className="mx-auto max-w-3xl">{head}<p className="card mt-10 p-12 text-center text-dim">Confirm your email address to play Versus.</p></div>;

  const ids = await currentVersusPair(viewer.id, await matureOk(viewer));
  const judged = await prisma.versusMatch.count({ where: { userId: viewer.id } });
  const rows = ids ? await prisma.simPrompt.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, logline: true, genre: true, era: true, place: true, coverKey: true } }) : [];
  const pair = ids?.map((id) => rows.find((r) => r.id === id)).filter((r) => !!r).map((r): Contender => ({
    id: r.id, title: r.title, logline: r.logline, genre: simGenre(r.genre).label, setting: [r.era, r.place].filter(Boolean).join(" · "),
    cover: <PromptCover {...r} rounded="" className="aspect-[16/9]" />,
  }));
  return (
    <div className="mx-auto max-w-5xl">
      {head}
      <div className="mt-10">
        {pair?.length === 2 ? <VersusArena key={pair.map((p) => p.id).join()} pair={pair as [Contender, Contender]} />
          : <p className="card p-12 text-center text-dim">You have judged every pair there is for now. New worlds bring new matches.</p>}
      </div>
      <p className="mt-8 text-center text-xs text-dim">You have judged {judged} {judged === 1 ? "match" : "matches"}. You are never shown your own prompts, or the same pair twice.</p>
    </div>
  );
}
