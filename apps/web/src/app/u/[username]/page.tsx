import { BRAND } from "@apollo/config";
import { ShareButton } from "@/components/ShareButton";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { monthLabel, prisma } from "@apollo/db";
import { toggleFollow } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { GameGrid } from "@/components/GameCard";
import { ReportButton } from "@/components/ReportButton";
import { SubmitButton } from "@/components/SubmitButton";
import { compact, mediaUrl } from "@/lib/format";
import { PromptGrid } from "@/components/PromptCard";
import { listGames } from "@/lib/queries";
import { featureOn } from "@/lib/flags";
import { listPrompts, matureOk, premiereShown } from "@/lib/prompts";
import { getViewer } from "@/lib/session";

type Params = { params: Promise<{ username: string }> };

async function load(username: string) {
  return prisma.profile.findUnique({
    where: { username: decodeURIComponent(username).toLowerCase() },
    include: { user: { select: { id: true, status: true, isDemo: true, _count: { select: { followers: true, following: true } } } } },
  });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const profile = await load((await params).username);
  if (!profile || profile.user.status !== "ACTIVE") return {};
  const title = `${profile.displayName} (@${profile.username})`, description = profile.bio || `${profile.displayName} on ${BRAND.name}.`;
  const image = { url: `/og/u/${profile.username}`, width: 1200, height: 630, alt: title };
  return {
    title, description, alternates: { canonical: `/@${profile.username}` },
    openGraph: { title, description, url: `/@${profile.username}`, type: "profile", siteName: BRAND.name, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function ProfilePage({ params }: Params) {
  const profile = await load((await params).username);
  if (!profile || profile.user.status !== "ACTIVE") notFound();
  const viewer = await getViewer();
  const isSelf = viewer?.id === profile.userId;
  const worlds = await listPrompts(await matureOk(viewer), { creatorId: profile.userId }, [{ publishedAt: "desc" }], 60);
  const games_on = featureOn("GAME_UPLOADS", viewer);
  const wins = !(await premiereShown()) ? [] : worlds.filter((w) => w.premiereWon).sort((a, b) => b.premiereWon!.localeCompare(a.premiereWon!));
  const worldLikes = worlds.reduce((sum, w) => sum + w.likeCount, 0);
  const [games, following] = await Promise.all([
    games_on ? listGames(viewer, { ownerId: profile.userId }, [{ pinnedAt: { sort: "desc", nulls: "last" } }, { publishedAt: "desc" }], 60) : [],
    viewer && !isSelf ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewer.id, followingId: profile.userId } } }) : null,
  ]);
  const banner = mediaUrl(profile.bannerKey);

  return (
    <div>
      <div className="h-36 overflow-hidden rounded-3xl bg-gradient-to-r from-[#1b1530] via-panel to-[#2a2110] sm:h-52">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {banner && <img src={banner} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="-mt-10 flex flex-col gap-5 px-2 sm:flex-row sm:items-end sm:px-6">
        <div className="rounded-full ring-4 ring-void"><Avatar name={profile.displayName} src={profile.avatarKey} size={104} /></div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{profile.displayName}{profile.user.isDemo && <span className="badge ml-3 align-middle text-xs font-normal" title="An example account created for the beta, not a real person">Demo account</span>}</h1>
          <p className="text-sm text-dim">
            @{profile.username}
            <span className="mx-2">·</span><span className="text-ink">{compact(profile.user._count.followers)}</span> followers
            <span className="mx-2">·</span><span className="text-ink">{compact(profile.user._count.following)}</span> following
            {games_on && <><span className="mx-2">·</span><span className="text-ink">{games.length}</span> {games.length === 1 ? "game" : "games"}</>}
            {worlds.length > 0 && <><span className="mx-2">·</span><span className="text-ink">{worlds.length}</span> {worlds.length === 1 ? "prompt" : "prompts"}<span className="mx-2">·</span><span className="text-ink">{compact(worldLikes)}</span> {worldLikes === 1 ? "like" : "likes"}</>}
          </p>
          {wins.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-2">
              {wins.map((w) => <Link key={w.id} href={`/s/${w.slug}`} className="badge text-sun hover:border-sun/60" title={w.title}>★ Premiere Winner · {monthLabel(w.premiereWon!)}</Link>)}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <ShareButton title={`${profile.displayName} on ${BRAND.name}`} path={`/@${profile.username}`} kind="profile" />
          {isSelf ? (
            <a href="/settings" className="btn">Edit profile</a>
          ) : viewer ? (
            <form action={toggleFollow.bind(null, profile.userId)}>
              <SubmitButton className={following ? "btn" : "btn btn-primary"}>{following ? "Following" : "Follow"}</SubmitButton>
            </form>
          ) : (
            <a href="/signin" className="btn btn-primary">Follow</a>
          )}
          {!isSelf && <ReportButton targetType="PROFILE" targetId={profile.userId} signedIn={!!viewer} />}
        </div>
      </div>
      {(profile.bio || profile.links.length > 0) && (
        <div className="mt-5 max-w-2xl px-2 sm:px-6">
          {profile.bio && <p className="whitespace-pre-line text-[15px] leading-relaxed">{profile.bio}</p>}
          {profile.links.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {profile.links.map((l) => (
                <a key={l} href={l} rel="nofollow noopener noreferrer" target="_blank" className="text-sun hover:underline">{l.replace(/^https:\/\//, "").replace(/\/$/, "")}</a>
              ))}
            </p>
          )}
        </div>
      )}
      {(worlds.length > 0 || isSelf || !games_on) && (
        <section className="mt-10" id="prompts">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="section-title">{BRAND.section}</h2>
            {isSelf && <a href="/s/drafts" className="btn btn-sm">Your drafts</a>}
          </div>
          <PromptGrid prompts={worlds} empty={isSelf ? "You haven't published a prompt yet." : "Nothing published yet."} />
        </section>
      )}
      {games_on && <section className="mt-10">
        {(worlds.length > 0 || isSelf) && <h2 className="section-title mb-4">Games</h2>}
        <GameGrid games={games} empty={isSelf ? "You haven't published a game yet." : "No games published yet."} />
      </section>}
    </div>
  );
}
