"use client";
import { useState, useTransition } from "react";
import { judgeVersus, skipVersus } from "@/app/worlds/actions";

export interface Contender { id: string; title: string; logline: string; setting: string; genre: string; cover: React.ReactNode }

/** Two worlds, one question. Covers and loglines only: creators and like counts are hidden so the choice is about the world. */
export function VersusArena({ pair }: { pair: [Contender, Contender] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const choose = (id: string) => start(async () => {
    setPicked(id); setError("");
    const r = await judgeVersus(id);
    if (r.error) setError(r.error);
    setPicked(null);
  });
  return (
    <div>
      <div className="relative grid gap-4 md:grid-cols-2 md:gap-8">
        {pair.map((c) => (
          <button
            key={c.id} type="button" disabled={pending} onClick={() => choose(c.id)} aria-label={`I would rather live in ${c.title}`}
            className={`group card flex cursor-pointer flex-col items-stretch justify-start overflow-hidden text-left transition hover:border-sun/60 focus-visible:border-sun focus-visible:outline-none disabled:cursor-wait ${picked === c.id ? "border-sun" : picked ? "opacity-40" : ""}`}
          >
            {c.cover}
            <div className="flex flex-1 flex-col p-5">
              <p className="text-xs uppercase tracking-[0.2em] text-dim">{c.genre}{c.setting ? ` · ${c.setting}` : ""}</p>
              <h2 className="mt-2 text-xl font-semibold text-balance group-hover:text-sun">{c.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-dim">{c.logline}</p>
              <span className="mt-auto block pt-5"><span className="btn btn-primary w-full">This one</span></span>
            </div>
          </button>
        ))}
        <span className="pointer-events-none absolute left-1/2 top-1/2 hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-void text-sm font-semibold text-sun md:grid" aria-hidden>VS</span>
      </div>
      {error && <p role="alert" className="mt-4 text-center text-sm text-danger">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm text-dim">
        <button type="button" className="cursor-pointer underline-offset-2 hover:text-ink hover:underline" disabled={pending} onClick={() => start(() => skipVersus())}>Skip this pair</button>
        {pair.map((c) => <a key={c.id} href={`/worlds/p/${c.id}`} target="_blank" className="underline-offset-2 hover:text-ink hover:underline">Read “{c.title.length > 28 ? `${c.title.slice(0, 27)}…` : c.title}”</a>)}
      </div>
    </div>
  );
}
