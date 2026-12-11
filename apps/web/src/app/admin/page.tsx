import Link from "next/link";
import { romeEnabled } from "@apollo/config";
import { prisma } from "@apollo/db";
import { setRomeAccess } from "@/app/worlds/actions";
import { adminResolveReport, adminSetGameStatus, adminSetUserStatus } from "@/app/actions";
import { timeAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Moderation" };

async function describeTarget(type: string, id: string) {
  if (type === "GAME") {
    const g = await prisma.game.findUnique({ where: { id }, select: { id: true, title: true, status: true, ownerId: true } });
    return g ? { label: `Game: ${g.title}`, href: `/admin/games/${g.id}`, gameId: g.id, userId: g.ownerId, unpublished: g.status === "UNPUBLISHED" } : null;
  }
  if (type === "COMMENT") {
    const c = await prisma.comment.findUnique({ where: { id }, select: { body: true, authorId: true, gameId: true } });
    return c ? { label: `Comment: "${c.body.slice(0, 140)}"`, href: `/admin/games/${c.gameId}`, userId: c.authorId, commentId: id } : null;
  }
  if (type === "PROMPT") {
    const w = await prisma.simPrompt.findUnique({ where: { id }, select: { title: true, creatorId: true } });
    return w ? { label: `World prompt: ${w.title}`, href: `/worlds/p/${id}`, userId: w.creatorId } : null;
  }
  if (type === "PROMPT_COMMENT") {
    const c = await prisma.simPromptComment.findUnique({ where: { id }, select: { body: true, authorId: true, promptId: true } });
    return c ? { label: `Comment on a world: "${c.body.slice(0, 140)}"`, href: `/worlds/p/${c.promptId}`, userId: c.authorId } : null;
  }
  const p = await prisma.profile.findUnique({ where: { userId: id } });
  return p ? { label: `Profile: @${p.username}`, href: `/@${p.username}`, userId: id } : null;
}

export default async function AdminPage() {
  const admin = await requireAdmin();
  const [reports, flagged, banned] = await Promise.all([
    prisma.report.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 50, include: { reporter: { select: { profile: { select: { username: true } } } } } }),
    prisma.game.findMany({ where: { flaggedForReview: true, status: "LIVE" }, orderBy: { createdAt: "asc" }, take: 50, include: { owner: { select: { profile: { select: { username: true } }, createdAt: true } } } }),
    prisma.user.findMany({ where: { status: "BANNED" }, include: { profile: true }, take: 50 }),
  ]);
  const worldsWaiting = (await prisma.simPrompt.count({ where: { OR: [{ status: "HELD" }, { status: "LIVE", flagged: true }] } })) + (await prisma.moderationFlag.count({ where: { status: "OPEN" } }));
  const targets = await Promise.all(reports.map((r) => describeTarget(r.targetType, r.targetId)));

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Moderation</h1>
        <Link href="/admin/worlds" className="btn">Worlds queue and audit log{worldsWaiting > 0 ? ` (${worldsWaiting})` : ""}</Link>
      </div>

      <section className="card flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Rome prototype (internal)</h2>
          <p className="mt-1 text-sm text-dim">
            {romeEnabled() ? "FEATURE_ROME_SIM is on: Rome is open to everyone." : "Hidden from users. You can switch it on for your own account only, for testing."}
          </p>
        </div>
        {!romeEnabled() && (
          <form action={setRomeAccess.bind(null, !admin.romeAccess)}><button className="btn btn-sm">{admin.romeAccess ? "Turn off for me" : "Turn on for me"}</button></form>
        )}
        {(romeEnabled() || admin.romeAccess) && <a href="/worlds/rome" className="btn btn-primary btn-sm">Open Rome</a>}
      </section>

      <section>
        <h2 className="section-title mb-4">Open reports ({reports.length})</h2>
        {reports.length === 0 ? <p className="card p-8 text-center text-dim">No open reports.</p> : (
          <ul className="card divide-y divide-line">
            {reports.map((r, i) => {
              const t = targets[i];
              return (
                <li key={r.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="badge text-danger">{r.reason}</span>
                    {t ? <Link href={t.href} className="font-medium hover:underline">{t.label}</Link> : <span className="text-dim">Target was deleted</span>}
                    <span className="ml-auto text-xs text-dim">by @{r.reporter.profile?.username} · {timeAgo(r.createdAt)}</span>
                  </div>
                  {r.details && <p className="mt-2 text-sm text-dim">{r.details}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {t && "gameId" in t && t.gameId && !t.unpublished && <form action={adminSetGameStatus.bind(null, t.gameId, "unpublish")}><button className="btn btn-danger btn-sm">Unpublish game</button></form>}
                    {t?.userId && <form action={adminSetUserStatus.bind(null, t.userId, "BANNED")}><button className="btn btn-danger btn-sm">Ban user</button></form>}
                    <form action={adminResolveReport.bind(null, r.id, "RESOLVED")}><button className="btn btn-sm">Mark resolved</button></form>
                    <form action={adminResolveReport.bind(null, r.id, "DISMISSED")}><button className="btn btn-ghost btn-sm">Dismiss</button></form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-title mb-1">Uploads from new accounts ({flagged.length})</h2>
        <p className="mb-4 text-sm text-dim">Games uploaded by accounts less than a week old are flagged automatically.</p>
        {flagged.length === 0 ? <p className="card p-8 text-center text-dim">Nothing waiting for review.</p> : (
          <ul className="card divide-y divide-line">
            {flagged.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <Link href={`/admin/games/${g.id}`} className="font-medium hover:underline">{g.title}</Link>
                <span className="text-dim">@{g.owner.profile?.username} · joined {timeAgo(g.owner.createdAt)}</span>
                <span className="badge">{g.status.toLowerCase()}</span>
                <span className="ml-auto flex gap-2">
                  <form action={adminSetGameStatus.bind(null, g.id, "approve")}><button className="btn btn-sm">Approve</button></form>
                  <form action={adminSetGameStatus.bind(null, g.id, "unpublish")}><button className="btn btn-danger btn-sm">Unpublish</button></form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {banned.length > 0 && (
        <section>
          <h2 className="section-title mb-4">Banned users</h2>
          <ul className="card divide-y divide-line">
            {banned.map((u) => (
              <li key={u.id} className="flex items-center gap-3 p-4 text-sm">
                <span className="font-medium">@{u.profile?.username}</span><span className="text-dim">{u.email}</span>
                <form action={adminSetUserStatus.bind(null, u.id, "ACTIVE")} className="ml-auto"><button className="btn btn-sm">Unban</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
