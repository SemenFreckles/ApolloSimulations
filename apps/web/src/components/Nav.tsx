import { ROUTES, BRAND } from "@apollo/config";
import Link from "next/link";
import { prisma } from "@apollo/db";
import { featureOn } from "@/lib/flags";
import { getViewer } from "@/lib/session";
import { signOutAction } from "@/app/actions";
import { Avatar } from "./Avatar";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label={`${BRAND.name} home`}>
      <span className="relative block h-5 w-5 rounded-full bg-sun shadow-[0_0_18px_2px] shadow-sun/40">
        <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-void ring-2 ring-sun" />
      </span>
      <span className="text-[15px] font-semibold tracking-[0.28em]">{BRAND.short}</span>
    </Link>
  );
}

export async function Nav() {
  const viewer = await getViewer();
  const games = featureOn("GAME_UPLOADS", viewer);
  const unread = viewer ? await prisma.notification.count({ where: { userId: viewer.id, readAt: null } }) : 0;
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-void/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        {games && <Link href={ROUTES.hub} className="hidden text-sm font-medium text-dim transition hover:text-ink sm:block">{BRAND.section}</Link>}
        <form action={games ? "/search" : ROUTES.search} className="mx-auto hidden w-full max-w-md sm:block">
          <input name="q" type="search" placeholder={games ? "Search games, tags, creators" : "Search by title, tag, era, place or creator"} aria-label="Search" className="input h-10 rounded-full py-0" />
        </form>
        <nav className="ml-auto flex items-center gap-1 sm:ml-0 sm:gap-2">
          {games && <Link href={ROUTES.hub} className="btn btn-ghost px-3 sm:hidden">{BRAND.section}</Link>}
          <Link href={games ? "/search" : ROUTES.search} className="btn btn-ghost px-2.5 sm:hidden" aria-label="Search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          {viewer ? (
            <>
              {games ? <Link href="/upload" className="btn btn-primary hidden sm:inline-flex">Upload</Link> : <Link href={ROUTES.new} className="btn btn-primary hidden sm:inline-flex">Write a prompt</Link>}
              <Link href="/notifications" className="btn btn-ghost relative px-2.5 sm:px-3" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
                {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-sun" />}
              </Link>
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center rounded-full [&::-webkit-details-marker]:hidden" aria-label="Account menu">
                  <Avatar name={viewer.profile.displayName} src={viewer.profile.avatarKey} size={36} />
                </summary>
                <div className="card absolute right-0 mt-2 w-52 overflow-hidden p-1.5 text-sm shadow-2xl shadow-black/60">
                  <p className="truncate px-3 py-2 text-dim">@{viewer.profile.username}</p>
                  <MenuLink href={`/@${viewer.profile.username}`}>Your profile</MenuLink>
                  <span className="sm:hidden">{games ? <MenuLink href="/upload">Upload a game</MenuLink> : <MenuLink href={ROUTES.new}>Write a prompt</MenuLink>}</span>
                  {games && <MenuLink href="/studio">Studio</MenuLink>}
                  <MenuLink href={ROUTES.drafts}>Your drafts</MenuLink>
                  <MenuLink href="/settings">Settings</MenuLink>
                  {viewer.role === "ADMIN" && <MenuLink href="/admin">Moderation</MenuLink>}
                  {featureOn("ROME_SIM", viewer) && <a href="/s/rome" className="block rounded-lg px-3 py-2 hover:bg-raised">Rome (internal)</a>}
                  <form action={signOutAction}>
                    <button className="w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-raised">Sign out</button>
                  </form>
                </div>
              </details>
            </>
          ) : (
            <Link href="/signin" className="btn btn-primary">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function MenuLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="block rounded-lg px-3 py-2 hover:bg-raised">{children}</Link>;
}
