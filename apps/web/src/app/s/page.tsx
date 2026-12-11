import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, BRAND_TAGLINE, SIM_GENRES } from "@apollo/config";
import { contestPhase, finalizeDue, heroWinner, monthKey, monthLabel, prisma } from "@apollo/db";
import { worldsNow } from "@/lib/clock";
import { featureOn } from "@/lib/flags";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { PromptCover } from "@/components/PromptCover";
import { PromptRow } from "@/components/PromptRow";
import { compact } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { chartPrompts, listPrompts, matureOk } from "@/lib/prompts";

export const metadata: Metadata = { title: BRAND.section, description: BRAND_TAGLINE };

export default async function HubPage() {
  const now = worldsNow();
  const viewer = await getViewer();
  const premiere = featureOn("PREMIERE", viewer), versus = featureOn("VERSUS", viewer);
  if (premiere) await finalizeDue(prisma, now);
  const contest = premiere ? await prisma.contest.findUnique({ where: { month: monthKey(now) }, include: { _count: { select: { entries: true } } } }) : null;
  const phase = contest ? contestPhase(contest.month, now) : null;
  const heroId = premiere ? await heroWinner(prisma, now) : null;
  const mature = await matureOk(viewer);
  const followed = viewer ? (await prisma.follow.findMany({ where: { followerId: viewer.id }, select: { followingId: true } })).map((f) => f.followingId) : [];
  const [featured, trending, week, fresh, discussed, wanted, versusTop, following, ...genres] = await Promise.all([
    listPrompts(mature, { OR: [{ featured: true }, { id: heroId ?? "" }] }, [{ publishedAt: "desc" }], 7).then((rows) => [...rows.filter((r) => r.id === heroId), ...rows.filter((r) => r.id !== heroId)].slice(0, 6)),
    chartPrompts("trending", mature, { take: 12 }),
    chartPrompts("top-week", mature, { take: 12 }),
    listPrompts(mature, {}, [{ publishedAt: "desc" }], 12),
    chartPrompts("most-discussed", mature, { take: 12 }),
    chartPrompts("most-wanted", mature, { take: 12 }),
    versus ? chartPrompts("versus-ranking", mature, { take: 12 }) : [],
    followed.length ? listPrompts(mature, { creatorId: { in: followed } }, [{ publishedAt: "desc" }], 12) : [],
    ...SIM_GENRES.map((g) => chartPrompts("trending", mature, { genre: g.id, take: 12 })),
  ]);
  const cards = (rows: Awaited<ReturnType<typeof chartPrompts>>) => rows.map((r) => r.prompt);
  const empty = fresh.length === 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{BRAND.section}</h1>
          <p className="mt-2 max-w-xl text-dim">Blueprints for places and moments people want to live in. Write one, publish it, and see which worlds people most want to enter.</p>
        </div>
        <div className="flex gap-2">
          {viewer && <Link href="/s/drafts" className="btn">Your drafts</Link>}
          <Link href={viewer ? "/s/new" : "/signin"} className="btn btn-primary">Write a prompt</Link>
        </div>
      </div>

      <form action="/s/search" className="mt-6 flex gap-2">
        <input name="q" type="search" placeholder="Search by title, tag, era, place or creator" aria-label={`Search ${BRAND.items}`} className="input h-11 rounded-full py-0" />
        <button className="btn h-11">Search</button>
      </form>

      {featured.length > 0 && (
        <FeaturedCarousel
          slides={featured.map((p) => ({
            label: p.id === heroId && p.premiereWon ? `★ Premiere Winner · ${monthLabel(p.premiereWon)}` : undefined,
            id: p.id, slug: p.slug, title: p.title, logline: p.logline, by: p.creator.profile?.username ?? "", likes: `${compact(p.likeCount)} ${p.likeCount === 1 ? "like" : "likes"}`,
            cover: <PromptCover {...p} rounded="" className="aspect-[16/9] h-full md:aspect-auto md:min-h-72" />,
          }))}
        />
      )}

      {(premiere || versus) && <div className="mt-8 grid gap-3 md:grid-cols-3">
        {premiere && <Link href="/s/premiere" className="card bg-gradient-to-br from-[#2a2110] to-panel p-5 transition hover:border-sun/60 md:col-span-2">
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-sun">Monthly Premiere{contest ? ` · ${monthLabel(contest.month)}` : ""}</p>
          <p className="mt-2 text-xl font-semibold text-balance">{contest ? contest.theme : "One theme a month. One winner."}</p>
          <p className="mt-1 text-sm text-dim">
            {!contest ? "The next theme is on its way." : phase === "voting" ? `Voting is open. ${contest._count.entries} ${contest._count.entries === 1 ? "entry" : "entries"}. One vote each.` : `Entries are open. ${contest._count.entries} so far. Voting runs through the last week of the month.`}
          </p>
        </Link>}
        {versus && <Link href="/s/versus" className="card p-5 transition hover:border-sun/60">
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-sun">Versus</p>
          <p className="mt-2 text-xl font-semibold">Which would you rather live in?</p>
          <p className="mt-1 text-sm text-dim">Two worlds, one pick. Your choices build the Versus Ranking chart.</p>
        </Link>}
      </div>}

      {empty && <p className="card mt-10 p-12 text-center text-dim">Nothing has been published yet. Write the first.</p>}
      <PromptRow title="From creators you follow" prompts={following} />
      <PromptRow title="Trending" href="/s/charts/trending" prompts={cards(trending)} ranked />
      <PromptRow title="Top This Week" href="/s/charts/top-week" prompts={cards(week)} ranked />
      <PromptRow title="New" href="/s/search?sort=new" prompts={fresh} />
      <PromptRow title="Most Wanted" href="/s/charts/most-wanted" prompts={cards(wanted)} ranked />
      <PromptRow title="Versus Ranking" href="/s/charts/versus-ranking" prompts={cards(versusTop)} ranked />
      <PromptRow title="Most Discussed" href="/s/charts/most-discussed" prompts={cards(discussed)} ranked />
      {SIM_GENRES.map((g, i) => <PromptRow key={g.id} title={g.label} href={`/s/charts/trending?genre=${g.id}`} prompts={cards(genres[i]!)} />)}
    </div>
  );
}
