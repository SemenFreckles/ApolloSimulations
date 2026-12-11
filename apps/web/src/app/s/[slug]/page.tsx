import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { monthLabel, prisma } from "@apollo/db";
import { toggleFollow } from "@/app/actions";
import { adminApprovePrompt, adminMarkReviewed, adminRemovePrompt, adminRestorePrompt, adminSetFeatured, deletePrompt, remixPrompt, setPromptComments } from "@/app/s/actions";
import { AgeGate } from "@/components/AgeGate";
import { Avatar } from "@/components/Avatar";
import { OriginalBadge } from "@/components/OriginalBadge";
import { PromptCard } from "@/components/PromptCard";
import { PromptCommentForm, PromptComments, type CommentData } from "@/components/PromptComments";
import { EnterButton } from "@/components/EnterButton";
import { PromptLike, ViewBeacon } from "@/components/PromptLike";
import { PromptBody, PromptFacts, PromptHeader } from "@/components/PromptView";
import { ReportButton } from "@/components/ReportButton";
import { ShareButton } from "@/components/ShareButton";
import { SubmitButton } from "@/components/SubmitButton";
import { compact, timeAgo } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { BRAND, MATURE_AGE } from "@apollo/config";
import { isAdult, listPrompts, matureOk, premiereShown } from "@/lib/prompts";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ sort?: string; published?: string; held?: string }> };

const load = cache((slug: string) =>
  prisma.simPrompt.findUnique({
    where: { slug },
    include: {
      creator: { select: { status: true, isDemo: true, profile: true, _count: { select: { followers: true } } } },
      parent: { select: { id: true, slug: true, title: true, status: true, creator: { select: { status: true, profile: { select: { username: true, displayName: true } } } } } },
    },
  }));

/** Older links carried the prompt's id. They are forwarded to its readable address for good. */
async function forwardFromId(idOrSlug: string): Promise<never> {
  const byId = await prisma.simPrompt.findUnique({ where: { id: idOrSlug }, select: { slug: true } });
  if (byId) permanentRedirect(`/s/${byId.slug}`);
  notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  // Nothing about a Mature or unavailable prompt is given to crawlers or link previews.
  if (!p || p.status !== "LIVE" || p.creator.status !== "ACTIVE" || p.rating === "MATURE") return { title: "Prompt" };
  const image = { url: `/og/s/${p.slug}`, width: 1200, height: 630, alt: p.title };
  return {
    title: p.title, description: p.logline, alternates: { canonical: `/s/${p.slug}` },
    openGraph: { title: p.title, description: p.logline, url: `/s/${p.slug}`, type: "article", siteName: BRAND.name, images: [image] },
    twitter: { card: "summary_large_image", title: p.title, description: p.logline, images: [image.url] },
  };
}

export default async function PromptPage({ params, searchParams }: Props) {
  const [{ slug }, query, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const p = (await load(slug)) ?? (await forwardFromId(slug));
  if (!p.creator.profile) notFound();
  const id = p.id;
  const here = `/s/${p.slug}`;
  const isCreator = viewer?.id === p.creatorId;
  const isAdmin = viewer?.role === "ADMIN";
  // A deleted prompt is gone for everyone. A removed one is still visible to its creator and to moderators.
  if (p.status === "DELETED") notFound();
  if ((p.status === "REMOVED" || p.status === "HELD") && !isCreator && !isAdmin) notFound();
  if (p.creator.status !== "ACTIVE" && !isAdmin) notFound();

  const creator = p.creator.profile;
  if (p.rating === "MATURE" && !viewer) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="badge text-danger">Mature</p>
        <h1 className="mt-4 text-xl font-semibold">Sign in to see this world</h1>
        <p className="mt-2 text-sm text-dim">Its creator rated it Mature, so it is shown only to signed-in adults.</p>
        <Link href="/signin" className="btn btn-primary mt-6">Sign in</Link>
      </div>
    );
  }
  if (p.rating === "MATURE" && !isAdult(viewer)) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="badge text-danger">Mature</p>
        <h1 className="mt-4 text-xl font-semibold">This prompt is for adults</h1>
        <p className="mt-2 text-sm text-dim">Its creator rated it Mature. Mature prompts are shown only to people aged {MATURE_AGE} or over.</p>
      </div>
    );
  }
  const mature = await matureOk(viewer);
  if (p.rating === "MATURE" && !mature) return <AgeGate noun="prompt" />;
  const winner = !!p.premiereWon && (await premiereShown());

  const live = p.status === "LIVE";
  const sort = query.sort === "new" ? "new" : "top";
  const seeHidden = isCreator || isAdmin;
  const author = { select: { id: true, profile: { select: { username: true, displayName: true, avatarKey: true } } } } as const;
  const wanted = viewer && !isCreator ? !!(await prisma.enterInterest.findUnique({ where: { promptId_userId: { promptId: id, userId: viewer.id } } })) : false;
  const [liked, following, rows, remixes, more, similar] = await Promise.all([
    viewer ? prisma.simPromptLike.findUnique({ where: { userId_promptId: { userId: viewer.id, promptId: id } } }) : null,
    viewer && !isCreator ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewer.id, followingId: p.creatorId } } }) : null,
    prisma.simPromptComment.findMany({
      // Comments by accounts that are banned or being deleted are not shown.
      where: { promptId: id, parentId: null, author: { status: "ACTIVE" } },
      orderBy: sort === "new" ? [{ createdAt: "desc" }] : [{ likeCount: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: { author, replies: { where: { author: { status: "ACTIVE" } }, orderBy: { createdAt: "asc" }, include: { author } } },
    }),
    listPrompts(mature, { parentId: id }, [{ likeCount: "desc" }, { publishedAt: "desc" }], 8),
    listPrompts(mature, { creatorId: p.creatorId, id: { not: id } }, [{ publishedAt: "desc" }], 4),
    listPrompts(mature, { genre: p.genre, id: { not: id }, creatorId: { not: p.creatorId } }, [{ likeCount: "desc" }, { publishedAt: "desc" }], 4),
  ]);
  const allIds = rows.flatMap((c) => [c.id, ...c.replies.map((r) => r.id)]);
  const likedIds = new Set(viewer && allIds.length ? (await prisma.simPromptCommentLike.findMany({ where: { userId: viewer.id, commentId: { in: allIds } }, select: { commentId: true } })).map((l) => l.commentId) : []);

  type Row = (typeof rows)[number] | (typeof rows)[number]["replies"][number];
  const shown = (c: Row) => !c.hidden || seeHidden || c.authorId === viewer?.id;
  const toData = (c: Row, replies: CommentData[] = []): CommentData => ({
    id: c.id, body: c.body, hidden: c.hidden, likeCount: c.likeCount, liked: likedIds.has(c.id), edited: !!c.editedAt, createdAt: c.createdAt.toISOString(), ago: timeAgo(c.createdAt),
    author: { id: c.author.id, username: c.author.profile?.username ?? "unknown", displayName: c.author.profile?.displayName ?? "Unknown", avatarKey: c.author.profile?.avatarKey ?? null },
    replies,
  });
  const comments = rows.filter(shown).map((c) => toData(c, c.replies.filter(shown).map((r) => toData(r))));
  // The pinned comment leads, whatever the sort.
  comments.sort((a, b) => Number(b.id === p.pinnedCommentId) - Number(a.id === p.pinnedCommentId));
  // A parent whose creator is banned or deleting their account is hidden like any other of their prompts.
  const parentLive = p.parent?.status === "LIVE" && p.parent.creator.status === "ACTIVE";

  return (
    <div className="mx-auto max-w-3xl">
      {live && <ViewBeacon promptId={id} />}
      {query.published && isCreator && <p className="card mb-6 border-ok/40 p-4 text-sm text-ok">Published. This prompt is now permanent and public.</p>}
      {p.status === "HELD" && (
        <div className="card mb-6 border-sun/40 p-4 text-sm">
          <p className="font-medium text-sun">Waiting for review. Only you and moderators can see this page.</p>
          <p className="mt-1 text-dim">{!isCreator ? (p.statusReason || "The automatic check could not clear this prompt.")
            : p.statusReason.startsWith("Copyright review")
              ? <>This prompt is held for a copyright review, because it may be based on an existing franchise. {p.statusReason.replace(/^Copyright review: /, "").replace(/^it may/, "It may")} Prompts built on someone else&apos;s books, films, shows or games are not allowed (see the <Link href="/community-guidelines#copyrighted-worlds" className="text-sun hover:underline">Community Guidelines</Link>). A moderator will read it: if it is original or historical it will be approved exactly as it is and you will get a notification. Nothing about it can change in the meantime.</>
              : "Our automatic check could not clear this prompt, so a moderator will read it before it goes public. Nothing about it can change in the meantime. You will get a notification when it is approved."}</p>
        </div>
      )}
      {isAdmin && live && p.flagged && <p className="card mb-6 border-sun/40 p-4 text-sm text-sun">Published without the automatic check. Read it, then mark it reviewed or remove it.</p>}
      {winner && p.premiereWon && (
        <Link href={`/s/premiere?month=${p.premiereWon}`} className="card mb-6 flex items-center gap-3 border-sun/50 bg-sun/10 p-4 text-sm transition hover:border-sun">
          <span className="text-2xl text-sun" aria-hidden>★</span>
          <span><span className="block font-semibold text-sun">Premiere Winner</span><span className="text-dim">Won the Monthly Premiere for {monthLabel(p.premiereWon)}</span></span>
        </Link>
      )}
      {p.status === "REMOVED" && (
        <div className="card mb-6 border-danger/40 p-4 text-sm">
          <p className="font-medium text-danger">Removed by a moderator. Only you and moderators can see this page.</p>
          {p.statusReason && <p className="mt-1 text-dim">Reason: {p.statusReason}</p>}
        </div>
      )}

      <PromptHeader p={p}>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href={`/@${creator.username}`} className="flex min-w-0 items-center gap-2.5 text-sm">
            <Avatar name={creator.displayName} src={creator.avatarKey} size={36} />
            <span className="min-w-0"><span className="block truncate font-medium">{creator.displayName}{p.creator.isDemo && <span className="badge ml-2 align-middle" title="An example account created for the beta, not a real person">Demo account</span>}</span><span className="block text-xs text-dim">@{creator.username} · {compact(p.creator._count.followers)} followers</span></span>
          </Link>
          {!isCreator && (viewer ? (
            <form action={toggleFollow.bind(null, p.creatorId)}><SubmitButton className={`btn btn-sm ${following ? "" : "btn-primary"}`}>{following ? "Following" : "Follow"}</SubmitButton></form>
          ) : <Link href="/signin" className="btn btn-primary btn-sm">Follow</Link>)}
        </div>
      </PromptHeader>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <OriginalBadge publishedAt={p.publishedAt} hash={p.contentHash} />
        <span className="text-sm text-dim">{compact(p.viewCount)} {p.viewCount === 1 ? "view" : "views"} · {compact(p.commentCount)} {p.commentCount === 1 ? "comment" : "comments"}{p.remixCount > 0 ? ` · ${compact(p.remixCount)} ${p.remixCount === 1 ? "remix" : "remixes"}` : ""}</span>
      </div>
      {p.parent && (
        <p className="mt-4 text-sm text-dim">
          Remixed from{" "}
          {parentLive ? <><Link href={`/s/${p.parent.slug}`} className="text-sun hover:underline">{p.parent.title}</Link> by @{p.parent.creator.profile?.username}</> : <span>a prompt that is no longer available</span>}
        </p>
      )}
      {!p.parent && p.deletedParentId && <p className="mt-4 text-sm text-dim">Remixed from a prompt that was deleted.</p>}
      <div className="mt-5"><PromptFacts p={p} linked /></div>

      {live && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <PromptLike promptId={id} liked={!!liked} count={p.likeCount} signedIn={!!viewer} />
          {viewer ? <form action={remixPrompt.bind(null, id)}><SubmitButton className="btn" pendingText="Opening...">Remix</SubmitButton></form> : <Link href="/signin" className="btn">Remix</Link>}
          <ShareButton title={p.title} path={here} />
          {!isCreator && <ReportButton targetType="PROMPT" targetId={id} signedIn={!!viewer} />}
        </div>
      )}

      {live && <EnterButton promptId={id} wanted={wanted} count={p.wantCount} signedIn={!!viewer} own={isCreator} />}

      <article className="mt-8 border-t border-line pt-8"><PromptBody p={p} /></article>

      {(isCreator || isAdmin) && (
        <section className="card mt-12 p-5">
          <h2 className="font-semibold">{isCreator ? "Your prompt" : "Moderation"}</h2>
          {isCreator && <p className="mt-1 text-sm text-dim">Published prompts are permanent: the words, cover and settings cannot be changed. You can turn comments off, or delete the prompt.</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {isCreator && live && (
              <>
                <form action={setPromptComments.bind(null, id, !p.commentsEnabled)}><SubmitButton className="btn btn-sm">{p.commentsEnabled ? "Turn comments off" : "Turn comments on"}</SubmitButton></form>
                <details className="relative">
                  <summary className="btn btn-danger btn-sm list-none [&::-webkit-details-marker]:hidden">Delete prompt</summary>
                  <form action={deletePrompt.bind(null, id)} className="card absolute left-0 z-10 mt-2 w-72 p-4 text-sm shadow-2xl shadow-black/60">
                    <p>Delete this prompt? It will disappear for everyone, along with its likes and comments. This cannot be undone.</p>
                    <SubmitButton className="btn btn-danger btn-sm mt-3" pendingText="Deleting...">Yes, delete it</SubmitButton>
                  </form>
                </details>
              </>
            )}
            {isAdmin && live && <form action={adminSetFeatured.bind(null, id, !p.featured)}><SubmitButton className="btn btn-sm">{p.featured ? "Remove from featured" : "Feature on the home page"}</SubmitButton></form>}
            {isAdmin && (live || p.status === "HELD") && (
              <form action={adminRemovePrompt.bind(null, id)} className="flex flex-wrap items-center gap-2">
                <input name="reason" required maxLength={300} placeholder="Reason for removal" aria-label="Reason for removal" className="input h-8 w-56 py-0 text-xs" />
                <SubmitButton className="btn btn-danger btn-sm">Remove for policy</SubmitButton>
              </form>
            )}
            {isAdmin && p.status === "HELD" && <form action={adminApprovePrompt.bind(null, id)}><SubmitButton className="btn btn-primary btn-sm" pendingText="Approving...">Approve and publish</SubmitButton></form>}
            {isAdmin && live && p.flagged && <form action={adminMarkReviewed.bind(null, id)}><SubmitButton className="btn btn-sm">Mark reviewed</SubmitButton></form>}
            {isAdmin && p.status === "REMOVED" && <form action={adminRestorePrompt.bind(null, id)}><SubmitButton className="btn btn-sm">Restore</SubmitButton></form>}
          </div>
          {isAdmin && <p className="mt-3 text-xs text-dim">Moderators can hide a prompt or bring it back. Nobody can change what it says.</p>}
        </section>
      )}

      {remixes.length > 0 && (
        <section className="mt-12">
          <h2 className="section-title mb-4">Remixes ({p.remixCount})</h2>
          <div className="grid gap-5 sm:grid-cols-2">{remixes.map((r) => <PromptCard key={r.id} prompt={r} />)}</div>
        </section>
      )}

      {live && (
        <section className="mt-12" id="comments">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <h2 className="section-title">Comments ({p.commentCount})</h2>
            <div className="ml-auto flex gap-1">
              <Link href={`${here}#comments`} scroll={false} className={`chip ${sort === "top" ? "chip-on" : ""}`}>Top</Link>
              <Link href={`${here}?sort=new#comments`} scroll={false} className={`chip ${sort === "new" ? "chip-on" : ""}`}>New</Link>
            </div>
          </div>
          {!p.commentsEnabled ? <p className="card mb-6 p-4 text-sm text-dim">The creator has turned comments off.</p>
            : viewer ? <div className="mb-8"><PromptCommentForm promptId={id} /></div>
            : <p className="card mb-8 p-4 text-sm text-dim"><Link href="/signin" className="text-sun hover:underline">Sign in</Link> to comment.</p>}
          <PromptComments comments={comments} promptId={id} viewerId={viewer?.id ?? null} isCreator={isCreator} isAdmin={!!isAdmin} pinnedId={p.pinnedCommentId} open={p.commentsEnabled} />
        </section>
      )}

      {more.length > 0 && (
        <section className="mt-14">
          <h2 className="section-title mb-4">More from {creator.displayName}</h2>
          <div className="grid gap-5 sm:grid-cols-2">{more.map((r) => <PromptCard key={r.id} prompt={r} />)}</div>
        </section>
      )}
      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="section-title mb-4">Similar worlds</h2>
          <div className="grid gap-5 sm:grid-cols-2">{similar.map((r) => <PromptCard key={r.id} prompt={r} />)}</div>
        </section>
      )}
    </div>
  );
}
