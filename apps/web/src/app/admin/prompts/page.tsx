import { BRAND, COPYRIGHT_STRIKES } from "@apollo/config";
import Link from "next/link";
import { contestPhase, finalizeDue, monthKey, monthLabel, nextMonth, prisma } from "@apollo/db";
import { adminSetUserStatus } from "@/app/actions";
import { adminResolveDmca } from "@/app/legal-actions";
import { adminApprovePrompt, adminMarkReviewed, adminRemovePrompt, adminResolveFlag } from "@/app/s/actions";
import { ContestForm } from "@/components/ContestForm";
import { SubmitButton } from "@/components/SubmitButton";
import { worldsNow } from "@/lib/clock";
import { timeAgo } from "@/lib/format";
import { featureOn } from "@/lib/flags";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Prompt moderation" };

const ACTIONS: Record<string, string> = {
  publish_blocked: "Automatic check blocked a publish", publish_held: "Automatic check held a prompt for review", publish_unchecked: "Published without the automatic check",
  prompt_removed: "Removed a prompt", prompt_restored: "Restored a prompt", prompt_approved: "Approved a held prompt", prompt_reviewed: "Marked a prompt reviewed",
  prompt_featured: "Featured a prompt", prompt_unfeatured: "Unfeatured a prompt", comment_hidden: "Hid a comment", comment_unhidden: "Unhid a comment", comment_deleted: "Deleted a comment",
  flag_resolved: "Resolved a flag", flag_dismissed: "Dismissed a flag", user_banned: "Banned a user", user_unbanned: "Unbanned a user",
  dmca_received: "Copyright notice received", dmca_upheld: "Copyright notice upheld", dmca_rejected: "Copyright notice rejected", flag_override: "Changed a feature flag for an account",
  premiere_created: "Announced a Premiere theme", premiere_theme_changed: "Changed a Premiere theme", premiere_finalized: "Premiere results published",
};
const FLAGS: Record<string, string> = { new_account_likes: "Likes from new accounts", new_account_votes: "Votes from new accounts", shared_device_votes: "Votes from one device", claude_spend_50: "Claude spend 50%", claude_spend_80: "Claude spend 80%", claude_spend_100: "Claude cap reached", rapid_likes: "Liking very fast" };

const COPYRIGHT = "Copyright review";

function RemoveForm({ id, reason }: { id: string; reason?: string }) {
  return (
    <form action={adminRemovePrompt.bind(null, id)} className="flex flex-wrap items-center gap-2">
      <input name="reason" required maxLength={300} defaultValue={reason} placeholder="Reason for removal" aria-label="Reason for removal" className="input h-8 w-48 py-0 text-xs" />
      <SubmitButton className="btn btn-danger btn-sm">Remove</SubmitButton>
    </form>
  );
}

export default async function PromptsAdmin() {
  const admin = await requireAdmin();
  const now = worldsNow();
  await finalizeDue(prisma, now);
  const months = [monthKey(now), nextMonth(monthKey(now))];
  const creator = { select: { id: true, status: true, profile: { select: { username: true } } } } as const;
  const pick = { id: true, title: true, logline: true, rating: true, statusReason: true, publishedAt: true, creator } as const;
  const [copyright, dmca, held, unchecked, flags, contests, log] = await Promise.all([
    prisma.simPrompt.findMany({ where: { status: "HELD", statusReason: { startsWith: COPYRIGHT } }, orderBy: { publishedAt: "asc" }, take: 50, select: pick }),
    prisma.dmcaRequest.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 40 }),
    prisma.simPrompt.findMany({ where: { status: "HELD", NOT: { statusReason: { startsWith: COPYRIGHT } } }, orderBy: { publishedAt: "asc" }, take: 50, select: pick }),
    prisma.simPrompt.findMany({ where: { status: "LIVE", flagged: true }, orderBy: { publishedAt: "asc" }, take: 50, select: pick }),
    prisma.moderationFlag.findMany({ where: { status: "OPEN", kind: { not: "franchise" } }, orderBy: { createdAt: "asc" }, take: 50 }),
    prisma.contest.findMany({ where: { month: { in: months } }, include: { _count: { select: { entries: true } } } }),
    prisma.moderationAction.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
  ]);
  // How many of each creator's prompts have already been removed on copyright grounds.
  const strikeRows = await prisma.simPrompt.groupBy({ by: ["creatorId"], where: { creatorId: { in: copyright.map((p) => p.creator.id) }, status: "REMOVED", statusReason: { startsWith: "Copyright" } }, _count: true });
  const strikes = new Map(strikeRows.map((r) => [r.creatorId, r._count]));
  const openDmca = dmca.filter((d) => d.status === "OPEN").length;
  const showPremiere = featureOn("PREMIERE", admin);
  const ids = (type: string) => [...new Set([...flags.filter((f) => f.targetType === type).map((f) => f.targetId), ...log.filter((a) => a.targetType === type).map((a) => a.targetId)])];
  const [prompts, profiles, actors] = await Promise.all([
    prisma.simPrompt.findMany({ where: { id: { in: ids("PROMPT") } }, select: { id: true, title: true, creatorId: true } }),
    prisma.profile.findMany({ where: { userId: { in: ids("PROFILE") } }, select: { userId: true, username: true } }),
    prisma.profile.findMany({ where: { userId: { in: log.map((a) => a.actorId).filter((x): x is string => !!x) } }, select: { userId: true, username: true } }),
  ]);
  const target = (type: string, id: string) => {
    if (type === "PROMPT") { const p = prompts.find((x) => x.id === id); return p ? { label: p.title, href: `/s/${id}`, userId: p.creatorId } : null; }
    if (type === "PROFILE") { const p = profiles.find((x) => x.userId === id); return p ? { label: `@${p.username}`, href: `/@${p.username}`, userId: id } : null; }
    return null;
  };

  const queue = (rows: typeof held, isHeld: boolean, copyrightQueue = false) => (
    <ul className="card divide-y divide-line">
      {rows.map((p) => (
        <li key={p.id} className="p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/s/${p.id}`} className="font-medium hover:underline">{p.title}</Link>
            <span className="badge">{p.rating.toLowerCase()}</span>
            <span className="ml-auto text-xs text-dim">@{p.creator.profile?.username} · {timeAgo(p.publishedAt)}</span>
          </div>
          <p className="mt-1 text-dim">{p.logline}</p>
          {p.statusReason && <p className="mt-1 text-xs text-sun">Check: {p.statusReason}</p>}
          {copyrightQueue && (strikes.get(p.creator.id) ?? 0) > 0 && <p className="mt-1 text-xs text-danger">This creator already has {strikes.get(p.creator.id)} copyright {strikes.get(p.creator.id) === 1 ? "removal" : "removals"}. The repeat-infringer policy ends an account at {COPYRIGHT_STRIKES}.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link href={`/s/${p.id}`} className="btn btn-sm">Read it</Link>
            {isHeld
              ? <form action={adminApprovePrompt.bind(null, p.id)}><SubmitButton className="btn btn-primary btn-sm" pendingText="Approving...">Approve and publish</SubmitButton></form>
              : <form action={adminMarkReviewed.bind(null, p.id)}><SubmitButton className="btn btn-sm">Mark reviewed</SubmitButton></form>}
            <RemoveForm id={p.id} reason={copyrightQueue ? "Copyright: based on an existing franchise" : undefined} />
            {p.creator.id !== admin.id && p.creator.status === "ACTIVE" && <form action={adminSetUserStatus.bind(null, p.creator.id, "BANNED")}><SubmitButton className="btn btn-danger btn-sm">Ban creator</SubmitButton></form>}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <div>
        <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Admin</Link> / Prompts</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Prompt moderation</h1>
        <p className="mt-2 text-sm text-dim">You can hide a prompt, bring it back, or ban its creator. Nobody, including you, can change what a published prompt says. Reports from readers are on the <Link href="/admin" className="text-sun hover:underline">main moderation page</Link>.</p>
      </div>

      <section id="copyright">
        <h2 className="section-title mb-1">Copyright flags ({copyright.length})</h2>
        <p className="mb-4 text-sm text-dim">The automatic check thinks these are based on an existing franchise. They are not public. Approve the ones that are original or historical; remove the rest.</p>
        {copyright.length === 0 ? <p className="card p-8 text-center text-dim">No prompts are waiting on a copyright decision.</p> : queue(copyright, true, true)}
      </section>

      <section id="dmca">
        <h2 className="section-title mb-1">Copyright notices ({openDmca} open)</h2>
        <p className="mb-4 text-sm text-dim">Takedown notices sent through the form on the <Link href="/copyright" className="text-sun hover:underline">copyright page</Link>. To act on one, open the prompt it names and remove it with a reason starting with &quot;Copyright&quot;, then record the outcome here.</p>
        {dmca.length === 0 ? <p className="card p-8 text-center text-dim">No notices have been received.</p> : (
          <ul className="card divide-y divide-line">
            {dmca.map((d) => (
              <li key={d.id} className="p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${d.status === "OPEN" ? "text-sun" : ""}`}>{d.status === "OPEN" ? "Open" : d.status === "RESOLVED" ? "Upheld" : "Rejected"}</span>
                  <span className="font-medium">{d.name}</span>{d.organization && <span className="text-dim">{d.organization}</span>}
                  <a href={`mailto:${d.email}`} className="text-sun hover:underline">{d.email}</a>
                  <span className="ml-auto text-xs text-dim">{timeAgo(d.createdAt)}</span>
                </div>
                <p className="mt-2"><span className="text-dim">Their work:</span> {d.work}</p>
                <p className="mt-1 whitespace-pre-wrap break-words"><span className="text-dim">Where it appears here:</span> {d.urls}</p>
                <p className="mt-1 text-xs text-dim">Signed: {d.signature}</p>
                {d.status === "OPEN" ? (
                  <form action={adminResolveDmca.bind(null, d.id)} className="mt-3 flex flex-wrap items-center gap-2">
                    <input name="resolution" required maxLength={500} placeholder="What was done" aria-label="What was done" className="input h-8 w-64 py-0 text-xs" />
                    <button name="outcome" value="upheld" className="btn btn-primary btn-sm">Record as upheld</button>
                    <button name="outcome" value="rejected" className="btn btn-sm">Record as rejected</button>
                  </form>
                ) : d.resolution && <p className="mt-2 text-xs text-dim">Outcome: {d.resolution}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-title mb-1">Held for review ({held.length})</h2>
        <p className="mb-4 text-sm text-dim">The automatic check could not clear these, so they are not public yet.</p>
        {held.length === 0 ? <p className="card p-8 text-center text-dim">Nothing is held.</p> : queue(held, true)}
      </section>

      <section>
        <h2 className="section-title mb-1">Published without the automatic check ({unchecked.length})</h2>
        <p className="mb-4 text-sm text-dim">These went live while the check was unavailable. They are public now.</p>
        {unchecked.length === 0 ? <p className="card p-8 text-center text-dim">Nothing waiting.</p> : queue(unchecked, false)}
      </section>

      <section>
        <h2 className="section-title mb-1">Alerts and suspicious activity ({flags.length})</h2>
        <p className="mb-4 text-sm text-dim">Patterns that look like someone gaming likes or votes, and Claude spend alerts. Nothing is removed automatically.</p>
        {flags.length === 0 ? <p className="card p-8 text-center text-dim">No open flags.</p> : (
          <ul className="card divide-y divide-line">
            {flags.map((f) => {
              const t = target(f.targetType, f.targetId);
              return (
                <li key={f.id} className="p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge text-sun">{FLAGS[f.kind] ?? f.kind}</span>
                    {f.targetType === "SYSTEM" ? <Link href="/admin#claude" className="font-medium hover:underline">Claude API spend, {f.targetId}</Link> : t ? <Link href={t.href} className="font-medium hover:underline">{t.label}</Link> : <span className="text-dim">Target was deleted</span>}
                    <span className="ml-auto text-xs text-dim">{timeAgo(f.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-dim">{f.summary}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {t && f.targetType === "PROMPT" && <RemoveForm id={f.targetId} />}
                    {t && t.userId !== admin.id && <form action={adminSetUserStatus.bind(null, t.userId, "BANNED")}><SubmitButton className="btn btn-danger btn-sm">{f.targetType === "PROMPT" ? "Ban creator" : "Ban user"}</SubmitButton></form>}
                    <form action={adminResolveFlag.bind(null, f.id, "RESOLVED")}><SubmitButton className="btn btn-sm">Mark resolved</SubmitButton></form>
                    <form action={adminResolveFlag.bind(null, f.id, "DISMISSED")}><SubmitButton className="btn btn-ghost btn-sm">Dismiss</SubmitButton></form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {showPremiere && <section>
        <h2 className="section-title mb-1">Monthly Premiere themes</h2>
        <p className="mb-4 text-sm text-dim">A month needs a theme before anyone can enter. Once someone has entered, the theme is fixed.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {months.map((m) => {
            const c = contests.find((x) => x.month === m);
            const phase = contestPhase(m, now);
            const locked = phase === "voting" || phase === "closed" ? "Entries have closed for this month." : c && c._count.entries > 0 ? `${c._count.entries} ${c._count.entries === 1 ? "person has" : "people have"} entered, so the theme is fixed.` : null;
            return <ContestForm key={m} month={m} label={monthLabel(m)} theme={c?.theme ?? ""} description={c?.description ?? ""} locked={locked} />;
          })}
        </div>
      </section>}

      <section>
        <h2 className="section-title mb-1">Audit log</h2>
        <p className="mb-4 text-sm text-dim">The last {log.length} moderation actions, newest first. Entries are never edited or deleted.</p>
        {log.length === 0 ? <p className="card p-8 text-center text-dim">Nothing has been logged yet.</p> : (
          <ul className="card divide-y divide-line text-sm">
            {log.map((a) => {
              const t = target(a.targetType, a.targetId);
              const actor = actors.find((x) => x.userId === a.actorId);
              return (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 p-3">
                  <span className="font-medium">{ACTIONS[a.action] ?? a.action}</span>
                  {t && <Link href={t.href} className="text-sun hover:underline">{t.label}</Link>}
                  {a.reason && <span className="min-w-0 text-dim">· {a.reason}</span>}
                  <span className="ml-auto shrink-0 text-xs text-dim">{actor ? `@${actor.username}` : "system"} · {timeAgo(a.createdAt)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
