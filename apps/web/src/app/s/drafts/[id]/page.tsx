import { notFound } from "next/navigation";
import { readSections } from "@apollo/config";
import { prisma } from "@apollo/db";
import { DraftEditor } from "@/components/DraftEditor";
import { isAdult } from "@/lib/prompts";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Draft" };

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const draft = await prisma.simPromptDraft.findUnique({ where: { id: (await params).id } });
  if (!draft || draft.ownerId !== viewer.id) notFound();
  const remixOf = draft.remixOfId ? await prisma.simPrompt.findFirst({ where: { id: draft.remixOfId, status: "LIVE" }, select: { id: true, title: true } }) : null;
  const { title, logline, body, genre, era, place, mode, rating } = draft;
  return <DraftEditor draftId={draft.id} initial={{ title, logline, body, genre, era, place, mode, rating, tags: draft.tags.join(", "), sections: readSections(draft.sections) }} initialCover={draft.coverKey} remixOf={remixOf} adult={isAdult(viewer)} />;
}
