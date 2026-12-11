import Link from "next/link";
import { env } from "@apollo/config";
import { prisma } from "@apollo/db";
import { adminRemoveWaitlistEntry, adminSendInvite } from "@/app/beta-actions";
import { CopyButton } from "@/components/InviteForm";
import { SubmitButton } from "@/components/SubmitButton";
import { timeAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Waitlist" };

export default async function WaitlistPage() {
  await requireAdmin();
  const base = env().APP_URL.replace(/\/$/, "");
  const mailOn = !!process.env.EMAIL_SERVER;
  const entries = await prisma.waitlistEntry.findMany({ orderBy: [{ invitedAt: { sort: "desc", nulls: "first" } }, { createdAt: "asc" }], take: 500, include: { inviteCode: { select: { code: true, uses: true } } } });
  const waiting = entries.filter((e) => !e.invitedAt).length, joined = entries.filter((e) => (e.inviteCode?.uses ?? 0) > 0).length;
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Moderation</Link> / Waitlist</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Waitlist</h1>
        <p className="mt-2 text-sm text-dim">{waiting} waiting · {entries.length - waiting} invited · {joined} joined. &quot;Send invite&quot; makes that person their own single-use code and emails it to them.</p>
        {!mailOn && <p className="card mt-4 border-sun/40 p-4 text-sm text-sun">Email is not set up on this server (<code>EMAIL_SERVER</code> is empty), so invites are not emailed. &quot;Send invite&quot; still creates the code: copy the link and send it yourself.</p>}
      </div>
      {entries.length === 0 ? <p className="card p-10 text-center text-dim">Nobody has joined the waitlist yet.</p> : (
        <ul className="card divide-y divide-line">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{e.email}</p>
                {e.note && <p className="mt-0.5 text-dim">&quot;{e.note}&quot;</p>}
                <p className="mt-0.5 text-xs text-dim">Joined the list {timeAgo(e.createdAt)}{e.invitedAt ? ` · invited ${timeAgo(e.invitedAt)}` : ""}</p>
                {e.inviteCode && e.inviteCode.uses === 0 && (e.emailedAt
                  ? <p className="mt-0.5 text-xs text-ok">Invite emailed {timeAgo(e.emailedAt)}.</p>
                  : <p className="mt-0.5 text-xs text-danger">The invite email was not sent{mailOn ? " (the mail server did not accept it)" : ""}. Copy the link and send it yourself.</p>)}
              </div>
              {e.inviteCode ? (
                <>
                  <span className={`badge ${e.inviteCode.uses > 0 ? "text-ok" : "text-sun"}`}>{e.inviteCode.uses > 0 ? "Joined" : "Invited"}</span>
                  {e.inviteCode.uses === 0 && <CopyButton text={`${base}/invite/${e.inviteCode.code}`} label="Copy invite link" />}
                  {e.inviteCode.uses === 0 && mailOn && <form action={adminSendInvite.bind(null, e.id)}><SubmitButton className="btn btn-ghost btn-sm" pendingText="Sending...">{e.emailedAt ? "Send again" : "Try email again"}</SubmitButton></form>}
                </>
              ) : (
                <>
                  <form action={adminSendInvite.bind(null, e.id)}><SubmitButton className="btn btn-primary btn-sm" pendingText="Sending...">Send invite</SubmitButton></form>
                  <form action={adminRemoveWaitlistEntry.bind(null, e.id)}><SubmitButton className="btn btn-ghost btn-sm">Remove</SubmitButton></form>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
