import type { Metadata } from "next";
import Link from "next/link";
import { SIM_GENRES } from "@apollo/config";
import { prisma } from "@apollo/db";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { PromptCover } from "@/components/PromptCover";
import { PromptRow } from "@/components/PromptRow";
import { compact } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { chartPrompts, listPrompts, matureOk } from "@/lib/worlds";

export const metadata: Metadata = { title: "Worlds", description: "Write, publish and compete with simulation prompts: blueprints for worlds people want to live in." };

export default async function WorldsHome() {
  const viewer = await getViewer();
  const mature = await matureOk(viewer);
  const followed = viewer ? (await prisma.follow.findMany({ where: { followerId: viewer.id }, select: { followingId: true } })).map((f) => f.followingId) : [];
  const [featured, trending, week, fresh, discussed, following, ...genres] = await Promise.all([
    listPrompts(mature, { featured: true }, [{ publishedAt: "desc" }], 6),
    chartPrompts("trending", mature, { take: 12 }),
    chartPrompts("top-week", mature, { take: 12 }),
    listPrompts(mature, {}, [{ publishedAt: "desc" }], 12),
    chartPrompts("most-discussed", mature, { take: 12 }),
    followed.length ? listPrompts(mature, { creatorId: { in: followed } }, [{ publishedAt: "desc" }], 12) : [],
    ...SIM_GENRES.map((g) => chartPrompts("trending", mature, { genre: g.id, take: 12 })),
  ]);
  const cards = (rows: Awaited<ReturnType<typeof chartPrompts>>) => rows.map((r) => r.prompt);
  const empty = fresh.length === 0;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Worlds</h1>
          <p className="mt-2 max-w-xl text-dim">Blueprints for places and moments people want to live in. Write one, publish it, and see whose world everyone wants most.</p>
        </div>
        <div className="flex gap-2">
          {viewer && <Link href="/worlds/drafts" className="btn">Your drafts</Link>}
          <Link href={viewer ? "/worlds/new" : "/signin"} className="btn btn-primary">Write a world</Link>
        </div>
      </div>

      <form action="/worlds/search" className="mt-6 flex gap-2">
        <input name="q" type="search" placeholder="Search worlds by title, tag, era, place or creator" aria-label="Search worlds" className="input h-11 rounded-full py-0" />
        <button className="btn h-11">Search</button>
      </form>

      {featured.length > 0 && (
        <FeaturedCarousel
          slides={featured.map((p) => ({
            id: p.id, title: p.title, logline: p.logline, by: p.creator.profile?.username ?? "", likes: `${compact(p.likeCount)} ${p.likeCount === 1 ? "like" : "likes"}`,
            cover: <PromptCover {...p} rounded="" className="aspect-[16/9] h-full md:aspect-auto md:min-h-72" />,
          }))}
        />
      )}

      {empty && <p className="card mt-10 p-12 text-center text-dim">No worlds yet. Write the first.</p>}
      <PromptRow title="From creators you follow" prompts={following} />
      <PromptRow title="Trending" href="/worlds/charts/trending" prompts={cards(trending)} ranked />
      <PromptRow title="Top This Week" href="/worlds/charts/top-week" prompts={cards(week)} ranked />
      <PromptRow title="New" href="/worlds/search?sort=new" prompts={fresh} />
      <PromptRow title="Most Discussed" href="/worlds/charts/most-discussed" prompts={cards(discussed)} ranked />
      {SIM_GENRES.map((g, i) => <PromptRow key={g.id} title={g.label} href={`/worlds/charts/trending?genre=${g.id}`} prompts={cards(genres[i]!)} />)}
    </div>
  );
}
