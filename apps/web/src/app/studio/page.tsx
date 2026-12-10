import Link from "next/link";
import { prisma } from "@apollo/db";
import { togglePin } from "@/app/actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Thumb } from "@/components/GameCard";
import { StatusBadge } from "@/components/StatusBadge";
import { avgPlayTime, compact, mediaUrl, timeAgo } from "@/lib/format";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Studio" };

export default async function StudioPage() {
  const viewer = await requireViewer();
  const games = await prisma.game.findMany({
    where: { ownerId: viewer.id },
    orderBy: { createdAt: "desc" },
    include: { currentVersion: { select: { thumbnailKey: true } }, versions: { orderBy: { number: "desc" }, take: 1, select: { status: true, errorMessage: true } } },
  });
  const totals = games.reduce((a, g) => ({ plays: a.plays + g.playCount, likes: a.likes + g.likeCount, seconds: a.seconds + g.totalPlaySeconds }), { plays: 0, likes: 0, seconds: 0 });
  return (
    <div>
      {games.some((g) => g.status === "PROCESSING") && <AutoRefresh />}
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-3xl font-semibold tracking-tight">Studio</h1>
        <Link href="/upload" className="btn btn-primary">Upload a game</Link>
      </div>
      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[["Games", String(games.length)], ["Plays", compact(totals.plays)], ["Likes", compact(totals.likes)], ["Avg session", avgPlayTime(totals.seconds, totals.plays) ?? "-"]].map(([label, value]) => (
          <div key={label} className="card p-5">
            <p className="text-xs uppercase tracking-wider text-dim">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      {games.length === 0 ? (
        <div className="card p-14 text-center text-dim">Nothing here yet. Upload your first game - it takes under a minute.</div>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {games.map((g) => {
            const v = g.versions[0];
            return (
              <div key={g.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-raised sm:w-36">
                  <Thumb title={g.title} src={mediaUrl(g.coverKey ?? g.currentVersion?.thumbnailKey)} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2.5">
                    <span className="truncate font-medium">{g.title}</span>
                    <StatusBadge status={g.status} visibility={g.visibility} versionStatus={v?.status} />
                    {g.flaggedForReview && <span className="badge">In review</span>}
                    {g.pinnedAt && <span className="badge">Pinned</span>}
                  </p>
                  {g.status === "FAILED" && v?.errorMessage
                    ? <p className="mt-1 line-clamp-2 text-sm text-danger">{v.errorMessage}</p>
                    : <p className="mt-1 text-sm text-dim">{compact(g.playCount)} plays · {compact(g.likeCount)} likes · {avgPlayTime(g.totalPlaySeconds, g.playCount) ?? "-"} avg session · uploaded {timeAgo(g.createdAt)}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  {g.status === "LIVE" && <form action={togglePin.bind(null, g.id)}><button className="btn btn-ghost btn-sm">{g.pinnedAt ? "Unpin" : "Pin"}</button></form>}
                  {g.status === "LIVE" && <Link href={`/@${viewer.profile.username}/${g.slug}`} className="btn btn-sm">View</Link>}
                  <Link href={`/studio/${g.id}`} className="btn btn-sm">Edit</Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
