import Link from "next/link";
import { SIM_MODES, simGenre } from "@apollo/config";
import { Markdown } from "./Markdown";
import { PromptCover } from "./PromptCover";

export interface PromptViewData {
  title: string; logline: string; body: string; genre: string; tags: string[]; era: string; place: string; mode: string; rating: string; coverKey: string | null;
}

const RATING: Record<string, string> = { EVERYONE: "Everyone", TEEN: "Teen", MATURE: "Mature" };

/** The facts of a prompt, shown identically on its page and in the preview before publishing. */
export function PromptFacts({ p, linked = false }: { p: PromptViewData; linked?: boolean }) {
  const mode = SIM_MODES.find((m) => m.id === p.mode);
  const genre = simGenre(p.genre);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {linked ? <Link href={`/worlds/search?genre=${genre.id}`} className="chip">{genre.label}</Link> : <span className="chip">{genre.label}</span>}
      {p.era && <span className="chip" title="Era / time">{p.era}</span>}
      {p.place && <span className="chip" title="Place">{p.place}</span>}
      {mode && <span className="chip" title={mode.blurb}>{mode.label === "Both" ? "Public or private" : `${mode.label} world`}</span>}
      <span className={`chip ${p.rating === "MATURE" ? "border-danger/50 text-danger" : ""}`}>{RATING[p.rating]}</span>
      {p.tags.map((t) => linked ? <Link key={t} href={`/worlds/search?q=${encodeURIComponent(t)}`} className="text-dim hover:text-ink">#{t}</Link> : <span key={t} className="text-dim">#{t}</span>)}
    </div>
  );
}

export function PromptHeader({ p, children }: { p: PromptViewData; children?: React.ReactNode }) {
  return (
    <header>
      <PromptCover {...p} className="aspect-[16/9] sm:aspect-[21/9]" rounded="rounded-3xl" />
      <h1 className="mt-7 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{p.title || "Untitled world"}</h1>
      {children}
      <p className="mt-4 text-lg leading-relaxed text-dim text-pretty">{p.logline}</p>
    </header>
  );
}

export function PromptBody({ p }: { p: PromptViewData }) {
  return <Markdown source={p.body} />;
}
