"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CompareSide, DivergeResult, SaveMeta, TimelineState } from "@/lib/live";

type Tab = "saves" | "history" | "change";

const MODE_LABEL: Record<string, string> = { witness: "Witness", live: "Live", diverge: "Diverge", study: "Study" };
const NOT_HISTORICAL = "rounded bg-rose-900/70 px-1.5 py-0.5 text-[10px] text-rose-200";

/** Saves in tree order. Depth counts the forks above a moment, so each branch of history has its own column. */
function tree(saves: SaveMeta[]): { save: SaveMeta; depth: number }[] {
  const ids = new Set(saves.map((s) => s.id));
  const out: { save: SaveMeta; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    const children = saves.filter((x) => (x.parentId && ids.has(x.parentId) ? x.parentId : null) === parent);
    for (const s of children) {
      out.push({ save: s, depth });
      // A straight run of moments stays in one column; only a fork steps in.
      walk(s.id, saves.filter((x) => x.parentId === s.id).length > 1 ? depth + 1 : depth);
    }
  };
  walk(null, 0);
  return out;
}

function Side({ s }: { s: CompareSide | null }) {
  if (!s) return <div className="text-sm text-dim">That moment is gone.</div>;
  return (
    <div className="min-w-0 space-y-3 text-sm">
      <div>
        <h3 className="font-serif text-lg leading-tight">{s.name}</h3>
        <p className="text-dim">{s.date}, {s.hour}</p>
        <p className="text-dim">{s.place} · {MODE_LABEL[s.mode] ?? s.mode}</p>
        <p className="mt-1">You were <b>{s.playerName}</b>, {s.role}.</p>
      </div>
      <div>
        <p className="text-[11px] uppercase tracking-widest text-dim">Changes to history</p>
        {s.changes.length === 0 ? <p className="text-dim">None. This is history as recorded.</p> : s.changes.map((c, i) => (
          <div key={i} className="mt-1">
            <p><span className={NOT_HISTORICAL}>Not historical</span> <b>{c.title}</b> <span className="text-dim">({c.date})</span></p>
            <p className="text-dim">{c.immediate}</p>
          </div>
        ))}
      </div>
      {(s.invented.length > 0 || s.cancelled.length > 0) && (
        <div>
          <p className="text-[11px] uppercase tracking-widest text-dim">How its future differs</p>
          {s.cancelled.map((c, i) => <p key={i} className="text-dim line-through">{c.date}: {c.title}</p>)}
          {s.invented.map((c, i) => <p key={i}>{c.date}: {c.title}</p>)}
        </div>
      )}
      <div>
        <p className="text-[11px] uppercase tracking-widest text-dim">Who remembers you</p>
        {s.people.length === 0 ? <p className="text-dim">No one yet.</p> : s.people.map((p, i) => (
          <p key={i} className="mt-1"><b>{p.name}</b> <span className="text-dim">({p.meetings} {p.meetings === 1 ? "meeting" : "meetings"})</span>{p.summary && <span className="block text-dim">{p.summary}</span>}</p>
        ))}
      </div>
    </div>
  );
}

export default function Timeline(props: {
  t: TimelineState;
  comparison: { a: CompareSide | null; b: CompareSide | null } | null;
  result: DivergeResult | null;
  working: boolean;
  onClose(): void;
  onSave(name: string): void;
  onLoad(id: string): void;
  onDelete(id: string): void;
  onCompare(a: string, b: string): void;
  onClearComparison(): void;
  onDiverge(change: { option?: string; text?: string }): void;
  onMode(mode: string): void;
}) {
  const { t } = props;
  const [tab, setTab] = useState<Tab>("saves");
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const rows = useMemo(() => tree(t.saves), [t.saves]);
  const now = useRef<HTMLLIElement>(null);
  const nowId = t.history.find((h) => h.when !== "past")?.id ?? t.history.at(-1)?.id;
  // The list runs from Actium to AD 14: open it at today.
  useEffect(() => {
    if (tab === "history") now.current?.scrollIntoView({ block: "center" });
  }, [tab]);
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));

  return (
    <aside className="absolute left-1/2 top-[7.5rem] flex max-h-[calc(100vh-8.5rem)] w-[min(46rem,calc(100vw-2rem))] -translate-x-1/2 select-text flex-col rounded-lg border border-edge bg-panel/95 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-3 border-b border-edge px-4 py-3">
        <div className="flex gap-1 text-sm">
          {([["saves", "Saved moments"], ["history", "Events"], ["change", "Change history"]] as [Tab, string][]).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`rounded px-3 py-1.5 ${tab === id ? "bg-edge text-ochre" : "text-dim hover:text-parchment"}`}>{label}</button>
          ))}
        </div>
        <button onClick={props.onClose} className="text-dim hover:text-parchment" aria-label="Close timeline">Esc ✕</button>
      </div>

      <div className="overflow-y-auto p-4">
        {tab === "saves" && props.comparison && (
          <div>
            <button onClick={props.onClearComparison} className="mb-3 text-sm text-ochre hover:underline">← Back to saved moments</button>
            <div className="grid grid-cols-2 gap-6 divide-x divide-edge">
              <Side s={props.comparison.a} />
              <div className="pl-6"><Side s={props.comparison.b} /></div>
            </div>
          </div>
        )}

        {tab === "saves" && !props.comparison && (
          <div>
            <form onSubmit={(e) => { e.preventDefault(); props.onSave(name); setName(""); }} className="flex gap-2">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name this moment (for example: before the dedication)" className="min-w-0 flex-1 rounded border border-edge bg-night px-3 py-2 text-sm outline-none focus:border-ochre" />
              <button className="shrink-0 rounded bg-ochre px-4 py-2 text-sm font-semibold text-night">Save this moment</button>
            </form>
            <p className="mt-2 text-xs text-dim">
              Returning to a moment puts the whole city back as it was: the hour, where everyone stood, what had happened, and what people remembered of you.
              Saving again from there starts a new branch. Pick two moments to compare them.
            </p>
            {picked.length === 2 && (
              <button onClick={() => props.onCompare(picked[0]!, picked[1]!)} className="mt-3 rounded border border-ochre px-3 py-1.5 text-sm text-ochre hover:bg-ochre hover:text-night">Compare the two picked moments</button>
            )}
            <ul className="mt-3 space-y-1">
              {rows.length === 0 && <li className="text-sm text-dim">Nothing saved yet. Your place is also kept automatically when you leave, skip ahead or change history.</li>}
              {rows.map(({ save: s, depth }) => (
                <li key={s.id} style={{ marginLeft: Math.min(depth, 8) * 14 }} className={`rounded border px-3 py-2 text-sm ${s.id === t.head ? "border-ochre/70 bg-night" : "border-edge"}`}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {depth > 0 && <span className="text-dim" aria-hidden>└</span>}
                    <b className={s.kind === "auto" ? "font-normal italic" : ""}>{s.name}</b>
                    {s.kind === "auto" && <span className="rounded bg-edge px-1.5 py-0.5 text-[10px] text-dim">automatic</span>}
                    {s.id === t.head && <span className="rounded bg-ochre/20 px-1.5 py-0.5 text-[10px] text-ochre">you came from here</span>}
                    {s.divergences.length > 0 && <span className={NOT_HISTORICAL} title={s.divergences.join("; ")}>{s.divergences.length} {s.divergences.length === 1 ? "change" : "changes"} to history</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-dim">{s.date}, {s.hour} · {s.place} · {MODE_LABEL[s.mode] ?? s.mode} · as {s.playerName}</div>
                  <div className="mt-1.5 flex gap-2 text-xs">
                    <button onClick={() => props.onLoad(s.id)} className="rounded border border-edge px-2 py-1 hover:border-ochre">Return to this moment</button>
                    <button onClick={() => pick(s.id)} className={`rounded border px-2 py-1 ${picked.includes(s.id) ? "border-ochre text-ochre" : "border-edge hover:border-ochre"}`}>{picked.includes(s.id) ? "Picked" : "Pick to compare"}</button>
                    <button onClick={() => { setPicked((p) => p.filter((x) => x !== s.id)); props.onDelete(s.id); }} className="rounded border border-edge px-2 py-1 text-dim hover:border-cinnabar hover:text-parchment">Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === "history" && (
          <div className="text-sm">
            {t.divergences.length > 0 && (
              <p className="mb-3 rounded border border-rose-800/60 bg-rose-950/50 px-3 py-2 text-rose-100">
                This world has left recorded history: {t.divergences.map((d) => d.title).join("; ")}. Events marked “Not historical” are projections, not facts.
              </p>
            )}
            <ul className="space-y-2">
              {t.history.map((h) => (
                <li key={h.id} ref={h.id === nowId ? now : undefined} className={h.when === "future" ? "opacity-60" : ""}>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="w-36 shrink-0 text-dim">{h.date}</span>
                    <b>{h.title}</b>
                    {h.when === "today" && <span className="rounded bg-ochre/20 px-1.5 py-0.5 text-[10px] text-ochre">today</span>}
                    {h.when === "future" && <span className="text-xs text-dim">to come</span>}
                    {!h.historical ? <span className={NOT_HISTORICAL}>Not historical</span> : h.certainty !== "attested" && <span className="rounded bg-amber-900/70 px-1.5 py-0.5 text-[10px] text-amber-200">date {h.certainty}</span>}
                  </div>
                  <p className="text-dim sm:ml-38">{h.summary}</p>
                </li>
              ))}
            </ul>
            {t.cancelled.length > 0 && (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-widest text-dim">Recorded events that do not happen in this world</p>
                {t.cancelled.map((c) => <p key={c.id} className="text-dim line-through">{c.date}: {c.title}</p>)}
              </div>
            )}
          </div>
        )}

        {tab === "change" && t.mode !== "diverge" && (
          <div className="text-sm">
            <p>In <b>{MODE_LABEL[t.mode]}</b> mode the great events hold, whatever you do.</p>
            <p className="mt-2 text-dim">Switch to Diverge to change what happens. The world is saved first, so you can always come back to history as it was and compare the two.</p>
            <button onClick={() => props.onMode("diverge")} className="mt-3 rounded bg-ochre px-4 py-2 font-semibold text-night">Switch to Diverge</button>
          </div>
        )}

        {tab === "change" && t.mode === "diverge" && (
          <div className="space-y-4 text-sm">
            <p className="text-dim">
              Choose what happens differently. The consequences are projected forward from today and people will speak of them as fact.
              Everything that follows is marked as not historical. The world as it was is saved first.
            </p>
            {props.result && (
              <div className={`rounded border px-3 py-3 ${props.result.ok ? "border-rose-800/60 bg-rose-950/40" : "border-amber-700/60 bg-amber-950/60"}`}>
                {!props.result.ok ? <p className="text-amber-100">{props.result.reason}</p> : (
                  <>
                    <p><span className={NOT_HISTORICAL}>Not historical</span> <b className="font-serif text-base">{props.result.title}</b></p>
                    <p className="mt-1">{props.result.immediate}</p>
                    {props.result.cancelled?.map((c, i) => <p key={i} className="mt-1 text-dim line-through">{c.date}: {c.title}</p>)}
                    {props.result.events?.map((e, i) => <p key={i} className="mt-1"><span className="text-dim">{e.date}:</span> <b>{e.title}.</b> <span className="text-dim">{e.summary}</span></p>)}
                    {props.result.basis && <p className="mt-2 text-xs text-dim">What this rests on: {props.result.basis}</p>}
                    <p className="mt-2 text-xs text-dim">{props.result.source === "model" ? "Projected by the language model from your description." : "A prepared scenario."} A reasoned guess, not a record.</p>
                  </>
                )}
              </div>
            )}
            {t.whatifs.length > 0 && (
              <div>
                <p className="text-[11px] uppercase tracking-widest text-dim">Prepared changes still possible from today</p>
                <div className="mt-2 space-y-2">
                  {t.whatifs.map((w) => (
                    <div key={w.id} className="rounded border border-edge px-3 py-2">
                      <b>{w.title}</b>
                      <p className="text-dim">{w.description}</p>
                      <button disabled={props.working} onClick={() => props.onDiverge({ option: w.id })} className="mt-2 rounded border border-ochre px-3 py-1 text-xs text-ochre hover:bg-ochre hover:text-night disabled:opacity-40">Make this happen</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) props.onDiverge({ text }); }}>
              <label className="text-[11px] uppercase tracking-widest text-dim" htmlFor="change-text">In your own words</label>
              <textarea
                id="change-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={2}
                placeholder="What do you do, or what happens differently? For example: I carry a warning to Julia's house tonight."
                className="mt-1 w-full rounded border border-edge bg-night px-3 py-2 outline-none focus:border-ochre"
              />
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="text-xs text-dim">{t.live ? "What follows depends on who you are. A baker cannot do what a senator can." : "Needs the language model, which is not available on this server. Prepared changes still work."}</span>
                <button disabled={props.working || !t.live || text.trim().length < 8} className="shrink-0 rounded bg-ochre px-4 py-2 font-semibold text-night disabled:opacity-40">{props.working ? "Working it out…" : "Change history"}</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}
