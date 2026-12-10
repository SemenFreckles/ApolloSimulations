import Link from "next/link";
import type { GameCardData } from "@/lib/queries";
import { avgPlayTime, compact, mediaUrl } from "@/lib/format";

export function Thumb({ title, src, className = "" }: { title: string; src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-gradient-to-br from-raised to-panel text-4xl font-semibold text-dim/40 ${className}`}>{title.charAt(0)}</div>
  );
}

export function GameCard({ game }: { game: GameCardData }) {
  const p = game.owner.profile!;
  const href = `/@${p.username}/${game.slug}`;
  const avg = avgPlayTime(game.totalPlaySeconds, game.playCount);
  return (
    <article className="group">
      <Link href={href} className="relative block aspect-video overflow-hidden rounded-2xl bg-panel ring-1 ring-line transition duration-300 group-hover:ring-sun/50">
        <Thumb title={game.title} src={mediaUrl(game.coverKey ?? game.currentVersion?.thumbnailKey)} className="transition duration-500 group-hover:scale-[1.04]" />
        <div className="absolute left-2.5 top-2.5 flex gap-1.5">
          {game.madeWithAi && <span className="badge bg-black/70 text-sun backdrop-blur">AI</span>}
          {game.rating === "MATURE" && <span className="badge bg-black/70 text-danger backdrop-blur">18+</span>}
        </div>
      </Link>
      <div className="mt-3 px-0.5">
        <Link href={href} className="line-clamp-1 font-medium tracking-tight">{game.title}</Link>
        <p className="mt-0.5 line-clamp-1 text-sm text-dim">
          <Link href={`/@${p.username}`} className="hover:text-ink">{p.displayName}</Link>
          <span className="mx-1.5">·</span>
          {compact(game.playCount)} {game.playCount === 1 ? "play" : "plays"}
          {avg && <><span className="mx-1.5">·</span>~{avg}</>}
        </p>
      </div>
    </article>
  );
}

export function GameGrid({ games, empty }: { games: GameCardData[]; empty?: string }) {
  if (games.length === 0) return empty ? <p className="py-10 text-center text-dim">{empty}</p> : null;
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {games.map((g) => <GameCard key={g.id} game={g} />)}
    </div>
  );
}
