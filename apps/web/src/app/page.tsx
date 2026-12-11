import Link from "next/link";
import { redirect } from "next/navigation";
import { GENRES, ROUTES } from "@apollo/config";
import { featureOn } from "@/lib/flags";
import { prisma } from "@apollo/db";
import { GameGrid } from "@/components/GameCard";
import { listGames, listedWhere, cardSelect } from "@/lib/queries";
import { Landing } from "@/components/Landing";
import { getViewer } from "@/lib/session";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 first:mt-0">
      <h2 className="section-title mb-5">{title}</h2>
      {children}
    </section>
  );
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const viewer = await getViewer();
  // With the game platform switched off, the prompt hub is the home page.
  if (!featureOn("GAME_UPLOADS", viewer)) {
    if (viewer) redirect(ROUTES.hub);
    return <Landing />;
  }
  const { genre } = await searchParams;
  const activeGenre = (GENRES as readonly string[]).includes(genre ?? "") ? genre! : null;

  const chips = (
    <div className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      <Link href="/" className={`chip shrink-0 ${activeGenre ? "" : "chip-on"}`}>All</Link>
      {GENRES.map((g) => (
        <Link key={g} href={`/?genre=${g}`} className={`chip shrink-0 capitalize ${activeGenre === g ? "chip-on" : ""}`}>{g}</Link>
      ))}
    </div>
  );

  if (activeGenre) {
    const games = await listGames(viewer, { genre: activeGenre }, [{ playCount: "desc" }, { publishedAt: "desc" }], 48);
    return (
      <>
        {chips}
        <Section title={activeGenre.charAt(0).toUpperCase() + activeGenre.slice(1)}>
          <GameGrid games={games} empty="No games in this genre yet. Yours could be the first." />
        </Section>
      </>
    );
  }

  const [trending, fresh, following, ai, shortIds] = await Promise.all([
    listGames(viewer, {}, [{ playCount: "desc" }, { likeCount: "desc" }, { publishedAt: "desc" }], 8),
    listGames(viewer, {}, [{ publishedAt: "desc" }], 8),
    viewer ? listGames(viewer, { owner: { followers: { some: { followerId: viewer.id } } } }, [{ publishedAt: "desc" }], 8) : Promise.resolve([]),
    listGames(viewer, { madeWithAi: true }, [{ publishedAt: "desc" }], 8),
    // "Short games": average session under two minutes.
    prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Game" WHERE "playCount" > 0 AND "totalPlaySeconds" > 0 AND "totalPlaySeconds"::float / "playCount" < 120 ORDER BY "playCount" DESC LIMIT 8`,
  ]);
  const short = shortIds.length
    ? await prisma.game.findMany({ where: { AND: [listedWhere(viewer), { id: { in: shortIds.map((r) => r.id) } }] }, select: cardSelect })
    : [];

  return (
    <>
      {!viewer && (
        <div className="mb-10 flex flex-col items-start justify-between gap-5 rounded-3xl border border-line bg-gradient-to-br from-panel to-void p-8 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Play anything. Publish in a minute.</h1>
            <p className="mt-2 max-w-xl text-dim">Drop in an HTML file or a web build and it&apos;s live, playable by anyone, instantly.</p>
          </div>
          <Link href="/signin" className="btn btn-primary shrink-0">Start creating</Link>
        </div>
      )}
      {chips}
      {trending.length === 0 && <p className="py-20 text-center text-dim">No games are live yet. Upload the first one.</p>}
      {following.length > 0 && <Section title="From creators you follow"><GameGrid games={following} /></Section>}
      {trending.length > 0 && <Section title="Trending"><GameGrid games={trending} /></Section>}
      {fresh.length > 0 && <Section title="New"><GameGrid games={fresh} /></Section>}
      {ai.length > 0 && <Section title="Made with AI"><GameGrid games={ai} /></Section>}
      {short.length > 0 && <Section title="Short games · under 2 minutes"><GameGrid games={short} /></Section>}
    </>
  );
}
