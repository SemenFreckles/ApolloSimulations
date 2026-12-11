import Link from "next/link";
import { notFound } from "next/navigation";
import { leftoverNotes } from "@apollo/config";
import { normalizeFields, prisma, publishProblem } from "@apollo/db";
import { Avatar } from "@/components/Avatar";
import { PromptBody, PromptFacts, PromptHeader } from "@/components/PromptView";
import { PublishForm } from "@/components/PublishForm";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Preview and publish" };

export default async function PublishPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const draft = await prisma.simPromptDraft.findUnique({ where: { id: (await params).id } });
  if (!draft || draft.ownerId !== viewer.id) notFound();
  // Shown exactly as it will be stored: the same tidying publish applies.
  const p = { ...normalizeFields(draft), coverKey: draft.coverKey };
  const blocked = publishProblem(p) ?? (leftoverNotes(p.body).length ? "There are still bracketed notes from the template in this prompt. Go back and replace them before publishing." : null) ?? (viewer.emailVerified ? null : "Confirm your email address before publishing.");
  const remixOf = draft.remixOfId ? await prisma.simPrompt.findFirst({ where: { id: draft.remixOfId, status: "LIVE" }, select: { id: true, title: true } }) : null;
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-6 flex items-center justify-between gap-3 text-sm text-dim">
        <span className="badge text-sun">Preview</span>
        <span>This is exactly what will be published.</span>
        <Link href={`/worlds/drafts/${draft.id}`} className="ml-auto text-sun hover:underline">Back to editing</Link>
      </p>
      <PromptHeader p={p}>
        <p className="mt-4 flex items-center gap-2.5 text-sm">
          <Avatar name={viewer.profile.displayName} src={viewer.profile.avatarKey} size={28} />
          <span className="font-medium">{viewer.profile.displayName}</span><span className="text-dim">@{viewer.profile.username}</span>
        </p>
      </PromptHeader>
      <div className="mt-5"><PromptFacts p={p} /></div>
      {remixOf && <p className="mt-5 text-sm text-dim">Remixed from <Link href={`/worlds/p/${remixOf.id}`} className="text-sun hover:underline">{remixOf.title}</Link></p>}
      <article className="mt-8 border-t border-line pt-8"><PromptBody p={p} /></article>
      <div className="mt-12"><PublishForm draftId={draft.id} blocked={blocked} /></div>
    </div>
  );
}
