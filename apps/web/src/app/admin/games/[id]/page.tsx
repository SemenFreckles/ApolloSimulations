import Link from "next/link";
import { notFound } from "next/navigation";
import { gameOrigin } from "@apollo/config";
import { prisma } from "@apollo/db";
import { adminSetGameStatus, adminSetUserStatus, deleteGame } from "@/app/actions";
import { BuildInfo } from "@/components/BuildInfo";
import { StatusBadge } from "@/components/StatusBadge";
import { mediaUrl } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Review game" };

export default async function AdminGamePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const game = await prisma.game.findUnique({
    where: { id: (await params).id },
    include: { versions: { orderBy: { number: "desc" } }, owner: { include: { profile: true } } },
  });
  if (!game) notFound();
  const username = game.owner.profile?.username;
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/admin" className="text-sm text-dim hover:text-ink">← Moderation</Link>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight">
        {game.title} <StatusBadge status={game.status} visibility={game.visibility} versionStatus={game.versions[0]?.status} />
      </h1>
      <p className="mt-1 text-sm text-dim">
        by <Link href={`/@${username}`} className="text-ink hover:underline">@{username}</Link> ({game.owner.email}, {game.owner.status.toLowerCase()}) · rated {game.rating.toLowerCase()}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {game.status === "LIVE" && <Link href={`/@${username}/${game.slug}`} className="btn btn-sm">Open game page</Link>}
        {game.status === "LIVE" && <a href={`${gameOrigin(game.id)}/`} target="_blank" rel="noreferrer" className="btn btn-sm">Open raw build</a>}
        {game.flaggedForReview && <form action={adminSetGameStatus.bind(null, game.id, "approve")}><button className="btn btn-sm">Approve</button></form>}
        {game.status === "UNPUBLISHED"
          ? <form action={adminSetGameStatus.bind(null, game.id, "restore")}><button className="btn btn-sm">Restore</button></form>
          : <form action={adminSetGameStatus.bind(null, game.id, "unpublish")}><button className="btn btn-danger btn-sm">Unpublish</button></form>}
        {game.owner.status === "ACTIVE"
          ? <form action={adminSetUserStatus.bind(null, game.ownerId, "BANNED")}><button className="btn btn-danger btn-sm">Ban creator</button></form>
          : <form action={adminSetUserStatus.bind(null, game.ownerId, "ACTIVE")}><button className="btn btn-sm">Unban creator</button></form>}
        <form action={deleteGame.bind(null, game.id)}><button className="btn btn-danger btn-sm">Delete game</button></form>
      </div>
      <div className="mt-8 space-y-6">
        {game.versions.map((v) => (
          <div key={v.id} className="card grid gap-6 p-5 md:grid-cols-[18rem_1fr]">
            <div className="aspect-video overflow-hidden rounded-xl bg-raised">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {v.thumbnailKey ? <img src={mediaUrl(v.thumbnailKey)!} alt={`Screenshot of version ${v.number}`} className="h-full w-full object-contain" /> : <div className="grid h-full place-items-center text-sm text-dim">No screenshot</div>}
            </div>
            <BuildInfo version={v} />
          </div>
        ))}
      </div>
    </div>
  );
}
