import type { Metadata } from "next";
import Link from "next/link";
import { BRAND, SIM_GENRES, SIM_MODES, slugify } from "@apollo/config";
import type { Prisma } from "@apollo/db";
import { PromptGrid } from "@/components/PromptCard";
import { getViewer } from "@/lib/session";
import { listPrompts, matureOk } from "@/lib/prompts";

export const metadata: Metadata = { title: "Search worlds" };

const WHEN = [["", "Any time"], ["day", "Last 24 hours"], ["week", "Last 7 days"], ["month", "Last 30 days"], ["year", "Last year"]] as const;
const DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };
const SORTS = [["top", "Most liked"], ["new", "Newest"], ["discussed", "Most comments"]] as const;

export default async function WorldSearch({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const genre = SIM_GENRES.find((g) => g.id === sp.genre)?.id;
  const mode = SIM_MODES.find((m) => m.id === sp.mode)?.id;
  const rating = (["EVERYONE", "TEEN", "MATURE"] as const).find((r) => r === sp.rating);
  const when = sp.when && DAYS[sp.when] ? sp.when : "";
  const sort = SORTS.find(([id]) => id === sp.sort)?.[0] ?? (q ? "top" : "new");
  const viewer = await getViewer();
  const mature = await matureOk(viewer);

  const has = { contains: q, mode: "insensitive" } as const;
  const tag = slugify(q);
  const where: Prisma.SimPromptWhereInput = {
    ...(q ? { OR: [
      { title: has }, { logline: has }, { era: has }, { place: has }, ...(tag ? [{ tags: { has: tag } }] : []),
      { creator: { profile: { OR: [{ username: { contains: q.replace(/^@/, "").toLowerCase() } }, { displayName: has }] } } },
    ] } : {}),
    ...(genre ? { genre } : {}), ...(mode ? { mode } : {}), ...(rating ? { rating } : {}),
    ...(when ? { publishedAt: { gt: new Date(Date.now() - DAYS[when]! * 86400_000) } } : {}),
  };
  const order: Prisma.SimPromptOrderByWithRelationInput[] =
    sort === "new" ? [{ publishedAt: "desc" }] : sort === "discussed" ? [{ commentCount: "desc" }, { publishedAt: "desc" }] : [{ likeCount: "desc" }, { publishedAt: "desc" }];
  const results = await listPrompts(mature, where, order, 60);
  const filtered = !!(q || genre || mode || rating || when);

  return (
    <div>
      <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / Search</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Search worlds</h1>
      <form className="mt-6 space-y-3">
        <div className="flex gap-2">
          <input name="q" type="search" defaultValue={q} placeholder="Title, tag, era, place or creator" aria-label="Search worlds" className="input h-11 rounded-full py-0" autoFocus={!filtered} />
          <button className="btn btn-primary h-11">Search</button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <select name="genre" defaultValue={genre ?? ""} aria-label="Genre" className="input"><option value="">Any genre</option>{SIM_GENRES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          <select name="rating" defaultValue={rating ?? ""} aria-label="Content rating" className="input">
            <option value="">Any rating</option><option value="EVERYONE">Everyone</option><option value="TEEN">Teen</option>{mature && <option value="MATURE">Mature</option>}
          </select>
          <select name="mode" defaultValue={mode ?? ""} aria-label="Meant for" className="input"><option value="">Public or private</option>{SIM_MODES.map((m) => <option key={m.id} value={m.id}>{m.id === "BOTH" ? "Works as both" : `${m.label} worlds`}</option>)}</select>
          <select name="when" defaultValue={when} aria-label="Published" className="input">{WHEN.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          <select name="sort" defaultValue={sort} aria-label="Sort by" className="input">{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        </div>
      </form>
      <p className="mb-5 mt-8 text-sm text-dim" role="status">
        {results.length === 60 ? "Showing the first 60 worlds" : `${results.length} ${results.length === 1 ? "world" : "worlds"}`}{q ? ` for "${q}"` : ""}
        {filtered && <> · <Link href="/s/search" className="text-sun hover:underline">Clear</Link></>}
      </p>
      <PromptGrid prompts={results} empty="No worlds match. Try fewer filters, or a different word." />
    </div>
  );
}
