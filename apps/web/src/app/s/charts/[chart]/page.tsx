import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND, SIM_GENRES } from "@apollo/config";
import { CHARTS } from "@apollo/db";
import { PromptCover } from "@/components/PromptCover";
import { compact } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { chartPrompts, matureOk, visibleCharts } from "@/lib/prompts";

type Props = { params: Promise<{ chart: string }>; searchParams: Promise<{ genre?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = decodeURIComponent((await params).chart);
  const c = CHARTS.find((x) => x.id === id);
  return c ? { title: `${c.label} chart`, description: c.blurb } : {};
}

export default async function ChartPage({ params, searchParams }: Props) {
  const chartId = decodeURIComponent((await params).chart);
  const viewer = await getViewer();
  const charts = visibleCharts(viewer);
  const current = charts.find((c) => c.id === chartId);
  if (!current) notFound();
  const wanted = (await searchParams).genre;
  const genre = SIM_GENRES.find((g) => g.id === wanted);
  const rows = await chartPrompts(current.id, await matureOk(viewer), { genre: genre?.id, take: 50 });
  const q = genre ? `?genre=${genre.id}` : "";
  const unit = (n: number) =>
    current.id === "most-discussed" ? `${compact(n)} ${n === 1 ? "person" : "people"} talking`
    : current.id === "trending" ? null
    : current.id === "most-wanted" ? `${compact(n)} want to enter`
    : current.id === "versus-ranking" ? `${Math.round(n)} rating`
    : `${compact(n)} ${n === 1 ? "like" : "likes"}${current.id === "top-week" ? " this week" : current.id === "top-month" ? " this month" : ""}`;

  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / Charts</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{current.label}{genre ? `: ${genre.label}` : ""}</h1>
      <p className="mt-2 text-dim">{current.blurb} <Link href="/s/charts/how" className="text-sun hover:underline">How charts work</Link>{current.id === "versus-ranking" && <> · <Link href="/s/versus" className="text-sun hover:underline">Play Versus</Link></>}</p>

      <nav className="mt-6 flex gap-2 overflow-x-auto pb-2" aria-label="Charts">
        {charts.map((c) => <Link key={c.id} href={`/s/charts/${c.id}${q}`} aria-current={c.id === current.id ? "page" : undefined} className={`chip shrink-0 ${c.id === current.id ? "chip-on" : ""}`}>{c.label}</Link>)}
      </nav>
      <nav className="mt-1 flex gap-2 overflow-x-auto pb-2" aria-label="Genre">
        <Link href={`/s/charts/${current.id}`} className={`chip shrink-0 ${genre ? "" : "chip-on"}`}>All genres</Link>
        {SIM_GENRES.map((g) => <Link key={g.id} href={`/s/charts/${current.id}?genre=${g.id}`} className={`chip shrink-0 ${genre?.id === g.id ? "chip-on" : ""}`}>{g.label}</Link>)}
      </nav>

      {rows.length === 0 ? (
        <p className="card mt-6 p-12 text-center text-dim">Nothing has charted here yet.</p>
      ) : (
        <ol className="mt-6 space-y-2">
          {rows.map(({ prompt: p, score }, i) => (
            <li key={p.id}>
              <Link href={`/s/${p.slug}`} className="card flex items-center gap-4 p-3 transition hover:border-sun/50">
                <span className={`w-8 shrink-0 text-center text-lg font-semibold tabular-nums ${i < 3 ? "text-sun" : "text-dim"}`}>{i + 1}</span>
                <div className="hidden w-36 shrink-0 sm:block"><PromptCover {...p} rounded="rounded-xl" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-sm text-dim">{p.logline}</p>
                  <p className="mt-1 text-xs text-dim">@{p.creator.profile?.username} · {compact(p.likeCount)} likes · {compact(p.commentCount)} comments · {compact(p.viewCount)} views</p>
                </div>
                {unit(score) && <span className="hidden shrink-0 text-right text-sm text-ink sm:block">{unit(score)}</span>}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
