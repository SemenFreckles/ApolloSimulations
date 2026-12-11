import Link from "next/link";
import { env, flagDefault } from "@apollo/config";
import { inviteProblem, prisma } from "@apollo/db";
import { adminSetInvitesDisabled } from "@/app/beta-actions";
import { CopyButton, InviteForm } from "@/components/InviteForm";
import { SubmitButton } from "@/components/SubmitButton";
import { timeAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Invite codes" };

const STATE = { unknown: "", disabled: "Off", expired: "Expired", used_up: "Used up" } as const;

export default async function InvitesPage() {
  await requireAdmin();
  const base = env().APP_URL.replace(/\/$/, "");
  const codes = await prisma.inviteCode.findMany({ orderBy: [{ createdAt: "desc" }, { code: "asc" }], take: 2000, include: { users: { select: { profile: { select: { username: true } } }, take: 5 } } });
  const batches = [...new Set(codes.map((c) => c.batch))].map((b) => codes.filter((c) => c.batch === b));
  const invited = await prisma.user.count({ where: { inviteCodeId: { not: null } } });
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Moderation</Link> / Invite codes</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Invite codes</h1>
        <p className="mt-2 text-sm text-dim">
          {flagDefault("PUBLIC_SIGNUP")
            ? <>Signup is <strong className="text-ink">open to everyone</strong> (<code>FEATURE_PUBLIC_SIGNUP=true</code>), so codes are not needed right now.</>
            : <>Signup is <strong className="text-ink">by invite only</strong>. A new account must enter a code before it can do anything. {invited} {invited === 1 ? "account has" : "accounts have"} joined with a code.</>}
          {" "}People on the <Link href="/admin/waitlist" className="text-sun hover:underline">waitlist</Link> get their own code from that page.
        </p>
      </div>

      <section>
        <h2 className="section-title mb-4">Create a batch</h2>
        <InviteForm base={base} />
      </section>

      <section>
        <h2 className="section-title mb-4">Batches ({batches.length})</h2>
        {batches.length === 0 ? <p className="card p-8 text-center text-dim">No codes have been created yet.</p> : (
          <div className="space-y-4">
            {batches.map((rows) => {
              const first = rows[0]!, used = rows.reduce((n, c) => n + c.uses, 0), total = rows.reduce((n, c) => n + c.maxUses, 0), allOff = rows.every((c) => c.disabledAt);
              return (
                <details key={first.batch} className="card">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 p-4 text-sm">
                    <span className="font-medium">{first.label || "No label"}</span>
                    <span className="text-dim">{rows.length} {rows.length === 1 ? "code" : "codes"} · {first.maxUses} {first.maxUses === 1 ? "use" : "uses"} each</span>
                    <span className="badge">{used} of {total} used</span>
                    {allOff && <span className="badge text-danger">Off</span>}
                    {first.expiresAt && <span className="text-xs text-dim">{first.expiresAt > new Date() ? `expires ${first.expiresAt.toISOString().slice(0, 10)}` : "expired"}</span>}
                    <span className="ml-auto text-xs text-dim">{timeAgo(first.createdAt)}</span>
                  </summary>
                  <div className="border-t border-line p-4">
                    <div className="mb-3 flex flex-wrap gap-2">
                      <CopyButton text={rows.filter((c) => !inviteProblem(c)).map((c) => c.code).join("\n")} label="Copy unused codes" />
                      <CopyButton text={rows.filter((c) => !inviteProblem(c)).map((c) => `${base}/invite/${c.code}`).join("\n")} label="Copy unused links" />
                      <form action={adminSetInvitesDisabled.bind(null, { batch: first.batch }, !allOff)}><SubmitButton className={`btn btn-sm ${allOff ? "" : "btn-danger"}`}>{allOff ? "Switch batch back on" : "Switch whole batch off"}</SubmitButton></form>
                    </div>
                    <ul className="divide-y divide-line text-sm">
                      {rows.map((c) => {
                        const problem = inviteProblem(c);
                        return (
                          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                            <code className="font-mono">{c.code}</code>
                            <span className="text-dim">{c.uses}/{c.maxUses}</span>
                            {problem && <span className="badge">{STATE[problem]}</span>}
                            {c.users.length > 0 && <span className="text-xs text-dim">{c.users.map((u) => `@${u.profile?.username}`).join(", ")}{c.uses > c.users.length ? ` and ${c.uses - c.users.length} more` : ""}</span>}
                            <span className="ml-auto flex gap-2">
                              {!problem && <CopyButton text={`${base}/invite/${c.code}`} label="Copy link" className="btn btn-ghost btn-sm" />}
                              <form action={adminSetInvitesDisabled.bind(null, { id: c.id }, !c.disabledAt)}><SubmitButton className="btn btn-ghost btn-sm">{c.disabledAt ? "Switch on" : "Switch off"}</SubmitButton></form>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
