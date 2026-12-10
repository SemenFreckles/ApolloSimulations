import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@apollo/db";
import { deleteGame } from "@/app/actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { BuildInfo } from "@/components/BuildInfo";
import { GameForm } from "@/components/GameForm";
import { requireViewer } from "@/lib/session";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Edit game" };

export default async function EditGamePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const game = await prisma.game.findUnique({
    where: { id: (await params).id },
    include: { tags: { include: { tag: true } }, versions: { orderBy: { number: "desc" }, take: 1 } },
  });
  if (!game || game.ownerId !== viewer.id) notFound();
  const v = game.versions[0];
  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_20rem]">
      {game.status === "PROCESSING" && <AutoRefresh />}
      <div>
        <Link href="/studio" className="text-sm text-dim hover:text-ink">← Studio</Link>
        <h1 className="mb-8 mt-2 flex items-center gap-3 text-3xl font-semibold tracking-tight">
          <span className="truncate">{game.title}</span>
          <StatusBadge status={game.status} visibility={game.visibility} versionStatus={v?.status} />
        </h1>
        <GameForm
          gameId={game.id}
          submitLabel="Save changes"
          initial={{
            title: game.title, description: game.description, genre: game.genre, tags: game.tags.map((t) => t.tag.slug).join(", "),
            controls: game.controls, orientation: game.orientation, aspectRatio: game.aspectRatio, rating: game.rating,
            visibility: game.visibility, madeWithAi: game.madeWithAi,
          }}
        />
      </div>
      <aside className="space-y-5">
        {game.status === "LIVE" && <Link href={`/@${viewer.profile.username}/${game.slug}`} className="btn w-full">View game page</Link>}
        {v && <div className="card p-5"><h2 className="mb-4 font-medium">Current build</h2><BuildInfo version={v} /></div>}
        <div className="card p-5">
          <h2 className="font-medium">Delete game</h2>
          <p className="mt-1 text-sm text-dim">Removes the game, its files, plays, likes and comments. This can&apos;t be undone.</p>
          <details className="mt-4">
            <summary className="btn btn-danger btn-sm list-none [&::-webkit-details-marker]:hidden">Delete...</summary>
            <form action={deleteGame.bind(null, game.id)} className="mt-3">
              <button className="btn btn-danger w-full">Yes, permanently delete</button>
            </form>
          </details>
        </div>
      </aside>
    </div>
  );
}
