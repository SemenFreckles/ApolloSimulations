import type { Metadata } from "next";
import Link from "next/link";
import { matureOk } from "@/lib/prompts";
import { notFound, redirect } from "next/navigation";
import { BRAND, gameOrigin } from "@apollo/config";
import { prisma } from "@apollo/db";
import { deleteComment, toggleFollow, toggleLike } from "@/app/actions";
import { AgeGate } from "@/components/AgeGate";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Avatar } from "@/components/Avatar";
import { CommentForm } from "@/components/CommentForm";
import { Player } from "@/components/Player";
import { ReportButton } from "@/components/ReportButton";
import { ShareButton } from "@/components/ShareButton";
import { SubmitButton } from "@/components/SubmitButton";
import { avgPlayTime, bytes, compact, mediaUrl, timeAgo } from "@/lib/format";
import { getViewer, type Viewer } from "@/lib/session";

type Params = { params: Promise<{ username: string; slug: string }>; searchParams: Promise<{ coi?: string }> };

async function load(username: string, slug: string) {
  const profile = await prisma.profile.findUnique({ where: { username: decodeURIComponent(username).toLowerCase() }, include: { user: { select: { status: true } } } });
  if (!profile) return null;
  const game = await prisma.game.findUnique({
    where: { ownerId_slug: { ownerId: profile.userId, slug } },
    include: { currentVersion: true, tags: { include: { tag: true } }, versions: { orderBy: { number: "desc" }, take: 1 } },
  });
  return game ? { game, profile } : null;
}

/** Public and unlisted games are open to anyone with the link; everything else is owner/admin only. */
function canSee(game: { ownerId: string; status: string; visibility: string }, ownerStatus: string, viewer: Viewer | null) {
  if (viewer && (viewer.id === game.ownerId || viewer.role === "ADMIN")) return true;
  return ownerStatus === "ACTIVE" && game.status === "LIVE" && (game.visibility === "PUBLIC" || game.visibility === "UNLISTED");
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username, slug } = await params;
  const data = await load(username, slug);
  // Only public games get a rich preview card; nothing leaks for private or unlisted ones.
  if (!data || data.game.status !== "LIVE" || data.game.visibility !== "PUBLIC" || data.profile.user.status !== "ACTIVE") return { robots: { index: false } };
  const { game, profile } = data;
  const image = mediaUrl(game.coverKey ?? game.currentVersion?.thumbnailKey);
  const description = game.description.slice(0, 200) || `Play ${game.title} by ${profile.displayName} instantly on ${BRAND.name}.`;
  return {
    title: `${game.title} by ${profile.displayName}`,
    description,
    openGraph: { title: game.title, description, type: "website", url: `/@${profile.username}/${game.slug}`, siteName: BRAND.name, images: image ? [{ url: image }] : [] },
    twitter: { card: "summary_large_image", title: game.title, description, images: image ? [image] : [] },
  };
}

export default async function GamePage({ params, searchParams }: Params) {
  const { username, slug } = await params;
  const data = await load(username, slug);
  const viewer = await getViewer();
  if (!data || !canSee(data.game, data.profile.user.status, viewer)) notFound();
  const { game, profile } = data;
  const version = game.currentVersion;
  const isOwner = viewer?.id === game.ownerId;
  const canModerate = isOwner || viewer?.role === "ADMIN";
  const path = `/@${profile.username}/${game.slug}`;

  // Threaded builds need the player page itself to be cross-origin isolated (see middleware).
  if (version?.needsCrossOriginIsolation && (await searchParams).coi !== "1") redirect(`${path}?coi=1`);

  const [liked, following, comments, followerCount] = await Promise.all([
    viewer ? prisma.like.findUnique({ where: { userId_gameId: { userId: viewer.id, gameId: game.id } } }) : null,
    viewer && !isOwner ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewer.id, followingId: game.ownerId } } }) : null,
    prisma.comment.findMany({
      where: { gameId: game.id, parentId: null, hidden: false },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        author: { select: { profile: true } },
        replies: { where: { hidden: false }, orderBy: { createdAt: "asc" }, include: { author: { select: { profile: true } } } },
      },
    }),
    prisma.follow.count({ where: { followingId: game.ownerId } }),
  ]);

  const playable = game.status === "LIVE" && !!version;
  const needsSignIn = game.rating === "MATURE" && !viewer;
  const needsAgeGate = game.rating === "MATURE" && !!viewer && !(await matureOk(viewer));
  const avg = avgPlayTime(game.totalPlaySeconds, game.playCount);
  const latest = game.versions[0];

  return (
    <div className="mx-auto max-w-5xl">
      {!playable ? (
        <div className="card p-10 text-center">
          {game.status === "PROCESSING" && <AutoRefresh />}
          <h2 className="text-xl font-semibold">
            {game.status === "PROCESSING" ? "This game is still processing" : game.status === "UNPUBLISHED" ? "This game was unpublished by a moderator" : "This build failed processing"}
          </h2>
          <p className="mt-2 text-sm text-dim">{latest?.errorMessage ?? (game.status === "PROCESSING" ? `Status: ${latest?.status.toLowerCase() ?? "uploading"}. This page updates automatically.` : "Only you can see this page.")}</p>
        </div>
      ) : needsSignIn ? (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <p className="badge text-danger">Mature</p>
          <h2 className="mt-4 text-xl font-semibold">Sign in to play this game</h2>
          <p className="mt-2 text-sm text-dim">Mature-rated games are only available to signed-in adults.</p>
          <Link href="/signin" className="btn btn-primary mt-6">Sign in</Link>
        </div>
      ) : needsAgeGate ? (
        <AgeGate />
      ) : (
        <Player
          gameId={game.id}
          origin={gameOrigin(game.id)}
          title={game.title}
          cover={mediaUrl(game.coverKey ?? version.thumbnailKey)}
          aspectRatio={game.aspectRatio}
          desktopOnly={game.controls.length > 0 && !game.controls.includes("touch")}
          needsIsolation={version.needsCrossOriginIsolation}
        />
      )}

      {isOwner && game.visibility !== "PUBLIC" && (
        <p className="card mt-4 flex items-center justify-between gap-4 px-4 py-3 text-sm">
          <span>This game is <span className="font-medium lowercase text-sun">{game.visibility}</span>{game.visibility === "UNLISTED" ? " - only people with the link can play it." : " - only you can see it."}</span>
          <Link href={`/studio/${game.id}`} className="btn btn-sm">Edit</Link>
        </p>
      )}

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{game.title}</h1>
          <p className="mt-1.5 text-sm text-dim">
            {compact(game.playCount)} {game.playCount === 1 ? "play" : "plays"}
            {avg && <><span className="mx-2">·</span>{avg} avg play time</>}
            {game.publishedAt && <><span className="mx-2">·</span>{timeAgo(game.publishedAt)}</>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {viewer ? (
            <form action={toggleLike.bind(null, game.id)}>
              <SubmitButton className={liked ? "btn border-sun/60 text-sun" : "btn"}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 21s-8-5-9.5-9.5C1 7.5 3.5 4.5 7 4.5c2 0 3.5 1 5 3 1.5-2 3-3 5-3 3.5 0 6 3 4.5 7C20 16 12 21 12 21Z" /></svg>
                {compact(game.likeCount)}
              </SubmitButton>
            </form>
          ) : (
            <Link href="/signin" className="btn">♡ {compact(game.likeCount)}</Link>
          )}
          <ShareButton title={game.title} />
          {isOwner ? <Link href={`/studio/${game.id}`} className="btn">Edit</Link> : <ReportButton targetType="GAME" targetId={game.id} signedIn={!!viewer} />}
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3.5">
        <Link href={`/@${profile.username}`} aria-label={`${profile.displayName}'s profile`}><Avatar name={profile.displayName} src={profile.avatarKey} size={44} /></Link>
        <div className="min-w-0 flex-1">
          <Link href={`/@${profile.username}`} className="block truncate font-medium">{profile.displayName}</Link>
          <p className="text-sm text-dim">{compact(followerCount)} {followerCount === 1 ? "follower" : "followers"}</p>
        </div>
        {!isOwner && (viewer ? (
          <form action={toggleFollow.bind(null, game.ownerId)}>
            <SubmitButton className={following ? "btn" : "btn btn-primary"}>{following ? "Following" : "Follow"}</SubmitButton>
          </form>
        ) : (
          <Link href="/signin" className="btn btn-primary">Follow</Link>
        ))}
      </div>

      <div className="card mt-6 p-5">
        {game.description ? <p className="whitespace-pre-line text-[15px] leading-relaxed">{game.description}</p> : <p className="text-sm text-dim">No description.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link href={`/?genre=${game.genre}`} className="badge capitalize hover:text-ink">{game.genre}</Link>
          {game.tags.map(({ tag }) => <Link key={tag.id} href={`/search?q=${encodeURIComponent(tag.slug)}`} className="badge normal-case hover:text-ink">#{tag.slug}</Link>)}
          {game.madeWithAi && <span className="badge text-sun">Made with AI</span>}
          {game.rating !== "EVERYONE" && <span className="badge">{game.rating === "MATURE" ? "Mature 18+" : "Teen"}</span>}
        </div>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-4 text-sm text-dim">
          {game.controls.length > 0 && <div><dt className="inline">Controls: </dt><dd className="inline capitalize text-ink">{game.controls.join(", ")}</dd></div>}
          {version?.engine && <div><dt className="inline">Engine: </dt><dd className="inline text-ink">{version.engine}</dd></div>}
          {version && <div><dt className="inline">Size: </dt><dd className="inline text-ink">{bytes(Number(version.sizeBytes))}</dd></div>}
          {version && <div><dt className="inline">Version: </dt><dd className="inline text-ink">{version.number}</dd></div>}
        </dl>
      </div>

      <section className="mt-10" id="comments">
        <h2 className="section-title mb-5">{game.commentCount} {game.commentCount === 1 ? "comment" : "comments"}</h2>
        {viewer ? (playable && <CommentForm gameId={game.id} />) : <p className="card p-4 text-sm text-dim"><Link href="/signin" className="text-sun hover:underline">Sign in</Link> to join the conversation.</p>}
        <ul className="mt-8 space-y-7">
          {comments.map((c) => (
            <li key={c.id}>
              <CommentRow comment={c} viewer={viewer} canModerate={!!canModerate} />
              <div className="ml-12 mt-3 space-y-4 border-l border-line pl-4">
                {c.replies.map((r) => <CommentRow key={r.id} comment={r} viewer={viewer} canModerate={!!canModerate} small />)}
                {viewer && playable && (
                  <details>
                    <summary className="cursor-pointer list-none text-xs font-medium text-dim hover:text-ink [&::-webkit-details-marker]:hidden">Reply</summary>
                    <div className="mt-2"><CommentForm gameId={game.id} parentId={c.id} placeholder={`Reply to ${c.author.profile?.displayName ?? "comment"}`} /></div>
                  </details>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface CommentData {
  id: string; body: string; createdAt: Date; authorId: string;
  author: { profile: { username: string; displayName: string; avatarKey: string | null } | null };
}

function CommentRow({ comment, viewer, canModerate, small }: { comment: CommentData; viewer: Viewer | null; canModerate: boolean; small?: boolean }) {
  const p = comment.author.profile;
  const name = p?.displayName ?? "Unknown";
  return (
    <div className="flex gap-3">
      <Avatar name={name} src={p?.avatarKey} size={small ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {p ? <Link href={`/@${p.username}`} className="font-medium">{name}</Link> : <span className="font-medium">{name}</span>}
          <span className="ml-2 text-xs text-dim">{timeAgo(comment.createdAt)}</span>
        </p>
        <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed">{comment.body}</p>
        <div className="mt-1 flex gap-3 text-xs text-dim">
          {(canModerate || viewer?.id === comment.authorId) && (
            <form action={deleteComment.bind(null, comment.id)}><button className="cursor-pointer hover:text-danger">Delete</button></form>
          )}
          {viewer && viewer.id !== comment.authorId && (
            <ReportButton targetType="COMMENT" targetId={comment.id} signedIn label="Report" className="cursor-pointer hover:text-ink" />
          )}
        </div>
      </div>
    </div>
  );
}
