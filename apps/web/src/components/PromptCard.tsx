import Link from "next/link";
import { compact } from "@/lib/format";
import { premiereShown, type PromptCardData } from "@/lib/prompts";
import { PromptCover } from "./PromptCover";

export async function PromptCard({ prompt }: { prompt: PromptCardData }) {
  const winner = !!prompt.premiereWon && (await premiereShown());
  const creator = prompt.creator.profile;
  return (
    <article className="group relative">
      <div className="overflow-hidden rounded-2xl ring-1 ring-line transition group-hover:ring-sun/50">
        <PromptCover {...prompt} rounded="" className="aspect-[16/10] transition duration-300 group-hover:scale-[1.03]" />
      </div>
      <h3 className="mt-3 line-clamp-1 font-medium">
        <Link href={`/s/${prompt.slug}`} className="after:absolute after:inset-0">{prompt.title}</Link>
      </h3>
      <p className="mt-0.5 line-clamp-2 text-sm text-dim">{prompt.logline}</p>
      <p className="mt-1.5 flex items-center gap-2 text-xs text-dim">
        <span className="truncate">@{creator?.username}</span>
        <span aria-hidden>·</span>
        <span>{compact(prompt.likeCount)} {prompt.likeCount === 1 ? "like" : "likes"}</span>
        {prompt.rating === "MATURE" && <span className="badge text-danger">Mature</span>}
        {winner && <span className="badge text-sun" title="Monthly Premiere winner">★ Premiere Winner</span>}
        {prompt.parentId && <span className="badge">Remix</span>}
      </p>
    </article>
  );
}

export function PromptGrid({ prompts, empty }: { prompts: PromptCardData[]; empty: string }) {
  if (prompts.length === 0) return <p className="card p-12 text-center text-dim">{empty}</p>;
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {prompts.map((p) => <PromptCard key={p.id} prompt={p} />)}
    </div>
  );
}
