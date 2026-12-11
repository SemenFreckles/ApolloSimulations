import Link from "next/link";
import { prisma } from "@apollo/db";
import { featureOn } from "@/lib/flags";
import { Avatar } from "@/components/Avatar";
import { timeAgo } from "@/lib/format";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  // Notices that belong to a hidden feature are hidden with it.
  const hidden: string[] = [
    ...(featureOn("GAME_UPLOADS", viewer) ? [] : (["COMMENT", "REPLY", "NEW_GAME", "LIKE_MILESTONE", "GAME_UNPUBLISHED"] as const)),
    ...(featureOn("PREMIERE", viewer) ? [] : (["PREMIERE_WON", "PREMIERE_RESULT"] as const)),
  ];
  const items = await prisma.notification.findMany({
    where: { userId: viewer.id, type: { notIn: hidden } },
    orderBy: { createdAt: "desc" },
    take: 60,
    include: { actor: { select: { profile: true } } },
  });
  const gameIds = [...new Set(items.map((n) => n.gameId).filter((id): id is string => !!id))];
  const games = new Map(
    (await prisma.game.findMany({ where: { id: { in: gameIds } }, select: { id: true, title: true, slug: true, owner: { select: { profile: { select: { username: true } } } } } })).map((g) => [g.id, g]),
  );
  const promptIds = [...new Set(items.map((n) => n.promptId).filter((id): id is string => !!id))];
  const prompts = new Map((await prisma.simPrompt.findMany({ where: { id: { in: promptIds } }, select: { id: true, title: true, slug: true } })).map((p) => [p.id, p]));
  // Opening the page marks everything as read.
  await prisma.notification.updateMany({ where: { userId: viewer.id, readAt: null }, data: { readAt: new Date() } });

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Notifications</h1>
      {items.length === 0 ? (
        <p className="card p-12 text-center text-dim">You&apos;re all caught up.</p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {items.map((n) => {
            const actor = n.actor?.profile;
            const game = n.gameId ? games.get(n.gameId) : undefined;
            const gameHref = game ? `/@${game.owner.profile?.username}/${game.slug}` : null;
            const who = actor?.displayName ?? "Someone";
            const count = (n.data as { count?: number } | null)?.count;
            const prem = n.data as { month?: string; place?: number; votes?: number; entries?: number } | null;
            const world = n.promptId ? prompts.get(n.promptId) : undefined;
            const text =
              n.type === "NEW_PROMPT" ? `${who} published a new world: ${world?.title ?? "untitled"}`
              : n.type === "PROMPT_REMIXED" ? `${who} remixed your world as ${world?.title ?? "a new prompt"}`
              : n.type === "PROMPT_COMMENT" ? `${who} commented on ${world?.title ?? "your world"}`
              : n.type === "PROMPT_REPLY" ? `${who} replied to your comment on ${world?.title ?? "a world"}`
              : n.type === "PROMPT_LIKE_MILESTONE" ? `${world?.title ?? "Your world"} reached ${count} ${count === 1 ? "like" : "likes"}`
              : n.type === "PROMPT_APPROVED" ? `${world?.title ?? "Your world"} passed review and is now public`
              : n.type === "PREMIERE_WON" ? `${world?.title ?? "Your world"} won the Monthly Premiere with ${prem?.votes} ${prem?.votes === 1 ? "vote" : "votes"}`
              : n.type === "PREMIERE_RESULT" ? `Monthly Premiere results: ${world?.title ?? "your entry"} placed #${prem?.place} of ${prem?.entries}`
              : n.type === "PROMPT_REMOVED" ? `${world?.title ?? "One of your worlds"} was removed by a moderator`
              :              n.type === "NEW_FOLLOWER" ? `${who} started following you`
              : n.type === "COMMENT" ? `${who} commented on ${game?.title ?? "your game"}`
              : n.type === "REPLY" ? `${who} replied to your comment on ${game?.title ?? "a game"}`
              : n.type === "NEW_GAME" ? `${who} published ${game?.title ?? "a new game"}`
              : n.type === "LIKE_MILESTONE" ? `${game?.title ?? "Your game"} reached ${count} ${count === 1 ? "like" : "likes"}`
              : n.type === "GAME_UNPUBLISHED" ? `${game?.title ?? "One of your games"} was unpublished by a moderator`
              : "Something happened";
            const href = n.type === "NEW_FOLLOWER" && actor ? `/@${actor.username}` : n.type.startsWith("PREMIERE_") && prem?.month ? `/s/premiere?month=${prem.month}` : world ? `/s/${world.slug}` : gameHref ?? "#";
            return (
              <li key={n.id}>
                <Link href={href} className={`flex items-center gap-3.5 p-4 transition hover:bg-raised ${n.readAt ? "" : "bg-sun/5"}`}>
                  <Avatar name={actor?.displayName ?? "A"} src={actor?.avatarKey} size={36} />
                  <span className="min-w-0 flex-1 text-sm">{text}</span>
                  <span className="shrink-0 text-xs text-dim">{timeAgo(n.createdAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
