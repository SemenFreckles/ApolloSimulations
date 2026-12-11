import Link from "next/link";
import { prisma } from "@apollo/db";
import { SIM_LIMITS } from "@apollo/config";
import { PromptCover } from "@/components/PromptCover";
import { timeAgo } from "@/lib/format";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Your drafts" };

export default async function DraftsPage({ searchParams }: { searchParams: Promise<{ full?: string }> }) {
  const viewer = await requireViewer();
  const drafts = await prisma.simPromptDraft.findMany({ where: { ownerId: viewer.id }, orderBy: { updatedAt: "desc" } });
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Your drafts</h1>
        <Link href="/worlds/new" className="btn btn-primary">New draft</Link>
      </div>
      {(await searchParams).full && <p className="card mb-6 border-danger/40 p-4 text-sm text-danger">You have {SIM_LIMITS.draftsPerUser} drafts, which is the most you can keep. Publish or delete one to start another.</p>}
      {drafts.length === 0 ? (
        <p className="card p-12 text-center text-dim">No drafts. Drafts are private, save as you type, and can be changed as often as you like.</p>
      ) : (
        <ul className="space-y-3">
          {drafts.map((d) => (
            <li key={d.id}>
              <Link href={`/worlds/drafts/${d.id}`} className="card flex items-center gap-4 p-3 transition hover:border-sun/50">
                <div className="w-32 shrink-0 sm:w-40"><PromptCover {...d} rounded="rounded-xl" /></div>
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.title || "Untitled world"}</p>
                  <p className="mt-0.5 line-clamp-1 text-sm text-dim">{d.logline || "No logline yet"}</p>
                  <p className="mt-1 text-xs text-dim">Edited {timeAgo(d.updatedAt)} · {d.body.length.toLocaleString("en")} characters{d.remixOfId ? " · remix" : ""}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
