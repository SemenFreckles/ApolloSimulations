import Link from "next/link";
import { prisma } from "@apollo/db";
import { Avatar } from "@/components/Avatar";
import { GameGrid } from "@/components/GameCard";
import { searchGames } from "@/lib/queries";
import { getViewer } from "@/lib/session";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const viewer = await getViewer();
  const [games, creators] = q
    ? await Promise.all([
        searchGames(viewer, q),
        prisma.profile.findMany({
          where: { user: { status: "ACTIVE" }, OR: [{ username: { contains: q.replace(/^@/, ""), mode: "insensitive" } }, { displayName: { contains: q, mode: "insensitive" } }] },
          take: 6,
        }),
      ])
    : [[], []];
  return (
    <div>
      <form action="/search" className="mb-8 sm:hidden">
        <input name="q" type="search" defaultValue={q} placeholder="Search games, tags, creators" aria-label="Search" className="input" autoFocus />
      </form>
      {q ? (
        <>
          <h1 className="mb-6 text-2xl font-semibold tracking-tight">Results for &ldquo;{q}&rdquo;</h1>
          {creators.length > 0 && (
            <div className="mb-10 flex flex-wrap gap-3">
              {creators.map((c) => (
                <Link key={c.userId} href={`/@${c.username}`} className="card flex items-center gap-3 py-2 pl-2 pr-5 transition hover:border-dim/60">
                  <Avatar name={c.displayName} src={c.avatarKey} size={36} />
                  <span className="text-sm"><span className="block font-medium">{c.displayName}</span><span className="text-dim">@{c.username}</span></span>
                </Link>
              ))}
            </div>
          )}
          <GameGrid games={games} empty={creators.length ? undefined : "Nothing matched. Try a different word, a tag or a creator's name."} />
        </>
      ) : (
        <p className="py-20 text-center text-dim">Search by title, tag, genre or creator.</p>
      )}
    </div>
  );
}
