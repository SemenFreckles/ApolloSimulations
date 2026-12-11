import Link from "next/link";
import type { PromptCardData } from "@/lib/prompts";
import { PromptCard } from "./PromptCard";

/** A titled, sideways-scrolling shelf of prompts. Renders nothing when empty. */
export function PromptRow({ title, href, prompts, ranked = false }: { title: string; href?: string; prompts: PromptCardData[]; ranked?: boolean }) {
  if (prompts.length === 0) return null;
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="section-title">{href ? <Link href={href} className="hover:text-sun">{title}</Link> : title}</h2>
        {href && <Link href={href} className="shrink-0 text-sm text-dim hover:text-ink">See all</Link>}
      </div>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:scroll-px-6 sm:px-6 [scrollbar-width:thin]">
        {prompts.map((p, i) => (
          <div key={p.id} className="relative w-[78vw] max-w-[19rem] shrink-0 snap-start sm:w-[19rem]">
            {ranked && <span className="pointer-events-none absolute right-3 top-3 z-10 grid h-7 min-w-7 place-items-center rounded-full bg-black/70 px-2 text-xs font-semibold text-sun backdrop-blur" aria-label={`Number ${i + 1}`}>{i + 1}</span>}
            <PromptCard prompt={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
