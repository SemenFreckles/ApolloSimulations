import Link from "next/link";
import { FLAGS, FLAG_KEYS, flagDefault } from "@apollo/config";
import { claudeDailyBudgetUsd, claudeHistory, keyMetrics, prisma } from "@apollo/db";
import { mailConfigured } from "@apollo/infra";
import { featureOn } from "@/lib/flags";
import { turnstileSiteKey } from "@/lib/guard";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const usd = (v: number) => `$${v.toFixed(2)}`;
const pct = (r: { cohort: number; returned: number }) => (r.cohort ? `${Math.round((r.returned / r.cohort) * 100)}%` : "–");

function Queue({ href, label, count, hint }: { href: string; label: string; count: number; hint: string }) {
  return (
    <Link href={href} className={`card block p-5 transition hover:border-dim/60 ${count > 0 ? "border-sun/50" : ""}`}>
      <p className="text-3xl font-semibold tabular-nums">{count}</p>
      <p className="mt-1 font-medium">{label}</p>
      <p className="mt-1 text-xs text-dim">{hint}</p>
    </Link>
  );
}

function Stat({ label, value, was, hint }: { label: string; value: number | string; was?: number; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-dim">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      {(was !== undefined || hint) && <p className="mt-1 text-xs text-dim">{was !== undefined ? `${was} the week before` : hint}</p>}
    </div>
  );
}

/** One page for everything an admin needs to look at: what is waiting, how the product is doing, what Claude is costing, and what is switched on. */
export default async function AdminDashboard() {
  const admin = await requireAdmin();
  const [reports, held, flags, copyright, dmca, feedback, waitlist, invites, m, spend, admins] = await Promise.all([
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.simPrompt.count({ where: { OR: [{ status: "HELD" }, { status: "LIVE", flagged: true }] } }),
    prisma.moderationFlag.count({ where: { status: "OPEN", kind: { not: "franchise" }, targetType: { not: "SYSTEM" } } }),
    prisma.moderationFlag.count({ where: { status: "OPEN", kind: "franchise" } }),
    prisma.dmcaRequest.count({ where: { status: "OPEN" } }),
    prisma.feedback.count({ where: { doneAt: null } }),
    prisma.waitlistEntry.count({ where: { invitedAt: null } }),
    prisma.inviteCode.findMany({ where: { disabledAt: null }, select: { uses: true, maxUses: true, expiresAt: true } }),
    keyMetrics(prisma), claudeHistory(prisma, 14),
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { totpEnabledAt: true } }),
  ]);
  const usable = invites.filter((i) => i.uses < i.maxUses && (!i.expiresAt || i.expiresAt > new Date()));
  const budget = claudeDailyBudgetUsd(), today = spend[0]!, share = budget > 0 ? Math.min(100, Math.round((today.costUsd / budget) * 100)) : 100;
  const month = spend.reduce((a, d) => a + d.costUsd, 0);
  const services: [string, boolean, string][] = [
    ["Email (Resend or SMTP)", mailConfigured(), "RESEND_API_KEY or EMAIL_SERVER"],
    ["Bot protection (Turnstile)", !!turnstileSiteKey(), "TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY"],
    ["Error monitoring (Sentry)", !!process.env.NEXT_PUBLIC_SENTRY_DSN, "NEXT_PUBLIC_SENTRY_DSN"],
    ["Analytics (PostHog)", !!process.env.POSTHOG_KEY, "POSTHOG_KEY"],
    ["Claude API", !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN), "ANTHROPIC_API_KEY"],
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-14">
      <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>

      <section aria-labelledby="waiting">
        <h2 id="waiting" className="section-title mb-4">Waiting for you</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Queue href="/admin/moderation" label="Reports" count={reports} hint="Things people reported" />
          <Queue href="/admin/prompts" label="Prompt queue" count={held + flags} hint="Held prompts and automatic flags" />
          <Queue href="/admin/prompts#copyright" label="Copyright flags" count={copyright} hint="Prompts that may be franchise-based" />
          <Queue href="/admin/prompts#dmca" label="DMCA requests" count={dmca} hint="Takedown notices" />
          <Queue href="/admin/feedback" label="Feedback" count={feedback} hint="From the feedback button" />
          <Queue href="/admin/waitlist" label="Waitlist" count={waitlist} hint="People waiting for an invite" />
        </div>
      </section>

      <section aria-labelledby="metrics">
        <h2 id="metrics" className="section-title mb-1">Key metrics</h2>
        <p className="mb-4 text-sm text-dim">Last 7 days, real accounts only (demo accounts are left out). Days are UTC.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Signups" value={m.last7.signups} was={m.prev7.signups} />
          <Stat label="Publishes" value={m.last7.publishes} was={m.prev7.publishes} />
          <Stat label="Likes" value={m.last7.likes} was={m.prev7.likes} />
          <Stat label="Comments" value={m.last7.comments} was={m.prev7.comments} />
          <Stat label="Active accounts" value={m.last7.active} was={m.prev7.active} />
          <Stat label="Day-1 retention" value={pct(m.d1)} hint={`${m.d1.returned} of ${m.d1.cohort} came back the day after signing up`} />
          <Stat label="Day-7 retention" value={pct(m.d7)} hint={`${m.d7.returned} of ${m.d7.cohort} were active on their 7th day`} />
          <Stat label="Notify-me requests" value={m.totals.wants} hint="All time" />
        </div>
        <p className="mt-3 text-xs text-dim">All time: {m.totals.accounts} accounts · {m.totals.prompts} live prompts · {m.totals.remixes} remixes · {m.totals.likes} likes · {m.totals.comments} comments. Retention counts accounts created in the last 30 days.</p>
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="sr-only">Daily figures for the last 14 days</caption>
            <thead className="text-xs uppercase tracking-wider text-dim"><tr><th scope="col" className="p-3 font-medium">Day</th><th scope="col" className="p-3 font-medium">Signups</th><th scope="col" className="p-3 font-medium">Publishes</th><th scope="col" className="p-3 font-medium">Likes</th><th scope="col" className="p-3 font-medium">Comments</th></tr></thead>
            <tbody className="divide-y divide-line">{m.days.map((d) => <tr key={d.day}><th scope="row" className="p-3 font-normal text-dim">{d.day}</th><td className="p-3">{d.signups}</td><td className="p-3">{d.publishes}</td><td className="p-3">{d.likes}</td><td className="p-3">{d.comments}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="claude">
        <h2 id="claude" className="section-title mb-1">Claude API spend</h2>
        <p className="mb-4 text-sm text-dim">Estimated from the tokens each call reports. The cap is <code>CLAUDE_DAILY_BUDGET_USD</code>; at the cap, &quot;Help me expand&quot; switches off and new prompts are held for review until midnight UTC.</p>
        <div className="card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p><span className="text-3xl font-semibold tabular-nums">{usd(today.costUsd)}</span> <span className="text-dim">of {usd(budget)} today</span></p>
            <p className={`text-sm ${share >= 100 ? "text-danger" : share >= 80 ? "text-sun" : "text-dim"}`}>{share >= 100 ? "Cap reached" : `${share}% used`} · {today.calls} calls · {today.refused} refused</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Share of today's Claude budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}>
            <div className={`h-full ${share >= 100 ? "bg-danger" : "bg-sun"}`} style={{ width: `${share}%` }} />
          </div>
          <p className="mt-3 text-xs text-dim">Last 14 days: {usd(month)}. Alerts go to every admin by email, and to the prompt queue, at 50%, 80% and 100%.</p>
        </div>
        <div className="card mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="sr-only">Claude API use by day</caption>
            <thead className="text-xs uppercase tracking-wider text-dim"><tr><th scope="col" className="p-3 font-medium">Day</th><th scope="col" className="p-3 font-medium">Cost</th><th scope="col" className="p-3 font-medium">Publish checks</th><th scope="col" className="p-3 font-medium">Expansions</th><th scope="col" className="p-3 font-medium">Refused at cap</th></tr></thead>
            <tbody className="divide-y divide-line">{spend.filter((d, i) => i === 0 || d.calls || d.refused).map((d) => <tr key={d.day}><th scope="row" className="p-3 font-normal text-dim">{d.day}</th><td className="p-3">{usd(d.costUsd)}</td><td className="p-3">{d.byFeature.moderation?.calls ?? 0}</td><td className="p-3">{d.byFeature.expand?.calls ?? 0}</td><td className="p-3">{d.refused}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="switches">
        <h2 id="switches" className="section-title mb-4">What is switched on</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-5 text-sm">
            <h3 className="font-medium">Feature flags</h3>
            <ul className="mt-3 space-y-1.5">{FLAG_KEYS.map((k) => <li key={k} className="flex justify-between gap-3"><span>{FLAGS[k].label}</span><span className={flagDefault(k) ? "text-ok" : "text-dim"}>{flagDefault(k) ? "On" : "Off"}</span></li>)}</ul>
            <Link href="/admin/flags" className="mt-4 inline-block text-sun hover:underline">Flags and per-account overrides</Link>
          </div>
          <div className="card p-5 text-sm">
            <h3 className="font-medium">Services</h3>
            <ul className="mt-3 space-y-1.5">{services.map(([name, on, env]) => <li key={name} className="flex justify-between gap-3"><span>{name}</span><span className={on ? "text-ok" : "text-sun"} title={env}>{on ? "Connected" : "No key"}</span></li>)}</ul>
            <p className="mt-4 text-xs text-dim">Each works without its key in development; set the keys before launch (docs/launch.md).</p>
          </div>
          <div className="card p-5 text-sm">
            <h3 className="font-medium">Private beta</h3>
            <p className="mt-3 text-dim">{flagDefault("PUBLIC_SIGNUP") ? "Signup is open to everyone." : "Signup is by invite code only."} {usable.length} usable {usable.length === 1 ? "code" : "codes"} with {usable.reduce((a, i) => a + i.maxUses - i.uses, 0)} places left.</p>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 [&>a]:inline-flex [&>a]:min-h-6 [&>a]:items-center"><Link href="/admin/invites" className="text-sun hover:underline">Invite codes</Link><Link href="/admin/waitlist" className="text-sun hover:underline">Waitlist</Link><Link href="/admin/demand" className="text-sun hover:underline">Demand</Link></p>
          </div>
          <div className="card p-5 text-sm">
            <h3 className="font-medium">Admin accounts</h3>
            <p className="mt-3 text-dim">{admins.length} {admins.length === 1 ? "admin" : "admins"}; {admins.filter((a) => a.totpEnabledAt).length} with two-step sign-in set up. Admin pages cannot be opened without it.</p>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 [&>a]:inline-flex [&>a]:min-h-6 [&>a]:items-center"><Link href="/admin/2fa" className="text-sun hover:underline">Two-step sign-in</Link>{featureOn("ROME_SIM", admin) && <a href="/s/rome" className="text-sun hover:underline">Open Rome (internal)</a>}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
