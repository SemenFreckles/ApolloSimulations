import type { Metadata } from "next";
import Link from "next/link";
import { SIM_GENRES } from "@apollo/config";
import { PromptGrid } from "@/components/PromptCard";
import { PromptCover } from "@/components/PromptCover";
import { compact } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { listPrompts, matureOk } from "@/lib/worlds";

export const metadata: Metadata = { title: "Worlds", description: "Write, publish and compete with simulation prompts: blueprints for worlds people want to live in." };

export default async function WorldsHub({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const viewer = await getViewer();
  const mature = await matureOk(viewer);
  const wanted = (await searchParams).genre;
  const genre = SIM_GENRES.find((g) => g.id === wanted);
  const [featured, prompts] = await Promise.all([
    genre ? [] : listPrompts(mature, { featured: true }, [{ publishedAt: "desc" }], 1),
    listPrompts(mature, genre ? { genre: genre.id } : {}, [{ publishedAt: "desc" }], 48),
  ]);
  const hero = featured[0];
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

      {hero && (
        <Link href={`/worlds/p/${hero.id}`} className="group mt-8 grid overflow-hidden rounded-3xl border border-line bg-panel transition hover:border-sun/50 md:grid-cols-[1.25fr_1fr]">
          <PromptCover {...hero} rounded="" className="aspect-[16/9] h-full md:aspect-auto md:min-h-72" />
          <div className="flex flex-col justify-center p-6 sm:p-8">
            <span className="badge w-fit text-sun">Featured</span>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance">{hero.title}</h2>
            <p className="mt-2 line-clamp-4 text-dim">{hero.logline}</p>
            <p className="mt-4 text-sm text-dim">by @{hero.creator.profile?.username} · {compact(hero.likeCount)} {hero.likeCount === 1 ? "like" : "likes"}</p>
            <span className="btn btn-primary mt-6 w-fit">Read the prompt</span>
          </div>
        </Link>
      )}

      <nav className="mt-10 flex gap-2 overflow-x-auto pb-2" aria-label="Genres">
        <Link href="/worlds" className={`chip shrink-0 ${genre ? "" : "chip-on"}`}>All</Link>
        {SIM_GENRES.map((g) => <Link key={g.id} href={`/worlds?genre=${g.id}`} className={`chip shrink-0 ${genre?.id === g.id ? "chip-on" : ""}`}>{g.label}</Link>)}
      </nav>
      <section className="mt-6">
        <h2 className="section-title mb-5">{genre ? genre.label : "New"}</h2>
        <PromptGrid prompts={prompts} empty={genre ? "No worlds in this genre yet. Write the first." : "No worlds yet. Write the first."} />
      </section>
    </div>
  );
}
