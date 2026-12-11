import Link from "next/link";
import { prisma } from "@apollo/db";
import { adminSetFeedbackDone } from "@/app/feedback-actions";
import { SubmitButton } from "@/components/SubmitButton";
import { timeAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Feedback inbox" };

export default async function FeedbackInbox({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await requireAdmin();
  const showDone = (await searchParams).done === "1";
  const [items, open, done] = await Promise.all([
    prisma.feedback.findMany({ where: { doneAt: showDone ? { not: null } : null }, orderBy: { createdAt: "desc" }, take: 200, include: { user: { select: { email: true, profile: { select: { username: true } } } } } }),
    prisma.feedback.count({ where: { doneAt: null } }), prisma.feedback.count({ where: { doneAt: { not: null } } }),
  ]);
  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Admin</Link> / Feedback</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Feedback inbox</h1>
      <p className="mt-2 text-sm text-dim">Messages from the &quot;Send feedback&quot; button at the bottom of every page.</p>
      <nav aria-label="Filter" className="mt-6 flex gap-2 text-sm">
        <Link href="/admin/feedback" aria-current={showDone ? undefined : "page"} className={`btn btn-sm ${showDone ? "" : "border-sun/60 text-sun"}`}>Open ({open})</Link>
        <Link href="/admin/feedback?done=1" aria-current={showDone ? "page" : undefined} className={`btn btn-sm ${showDone ? "border-sun/60 text-sun" : ""}`}>Done ({done})</Link>
      </nav>
      {items.length === 0 ? <p className="card mt-6 p-10 text-center text-dim">{showDone ? "Nothing marked done yet." : "No open feedback."}</p> : (
        <ul className="card mt-6 divide-y divide-line">
          {items.map((f) => (
            <li key={f.id} className="p-5 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dim">
                <span className="text-ink">{f.user?.profile ? <Link href={`/@${f.user.profile.username}`} className="hover:underline">@{f.user.profile.username}</Link> : "Signed-out visitor"}</span>
                {(f.user?.email || f.email) && <a href={`mailto:${f.user?.email ?? f.email}`} className="hover:text-ink">{f.user?.email ?? f.email}</a>}
                {f.path && <span>on <Link href={f.path} className="hover:text-ink">{f.path}</Link></span>}
                <span className="ml-auto">{timeAgo(f.createdAt)}</span>
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words">{f.message}</p>
              <form action={adminSetFeedbackDone.bind(null, f.id, !showDone)} className="mt-3"><SubmitButton className="btn btn-sm" pendingText="Saving...">{showDone ? "Reopen" : "Mark done"}</SubmitButton></form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
