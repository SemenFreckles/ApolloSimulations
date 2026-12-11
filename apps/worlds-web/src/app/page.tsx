"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatYear, MAX_YEAR, MIN_YEAR } from "@apollo/sim-core";
import { DEFAULTS, MODES, ROLES, SURPRISES, saveSettings, type Settings } from "@/lib/settings";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const YEARS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MIN_YEAR + i);
const field = "mt-1 w-full rounded border border-edge bg-night px-3 py-2 outline-none focus:border-ochre";

export default function Menu() {
  const router = useRouter();
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [hasWorld, setHasWorld] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((old) => ({ ...old, [k]: v }));

  useEffect(() => {
    setHasWorld(localStorage.getItem("worlds.hasWorld") === "1");
    try {
      // Who you were last time, so returning takes one click.
      const last = JSON.parse(localStorage.getItem("worlds.last") ?? "null") as Partial<Settings> | null;
      if (last) setS((old) => ({ ...old, ...last, resume: false }));
    } catch {}
  }, []);

  const enter = (resume: boolean) => {
    const next: Settings = { ...s, world: "private", name: s.name.trim() || "Viator", roleText: s.roleText.trim(), day: Math.min(s.day, MONTH_DAYS[s.month - 1]!), resume };
    saveSettings(next);
    localStorage.setItem("worlds.last", JSON.stringify(next));
    router.push("/world");
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <p className="text-sm tracking-[0.3em] text-ochre">APOLLO WORLDS</p>
      <h1 className="mt-2 font-serif text-5xl">Roma Mea</h1>
      <p className="mt-3 text-dim">
        Your own Rome, in the reign of Augustus: the Forum, the Subura and the Tiber docks, and the people who live and work
        there. Only you are in it. You can stop time, skip ahead, save any moment and come back to it, or change what happens.
      </p>

      <a href="/aeterna" className="mt-6 block rounded-lg border border-edge bg-panel p-4 hover:border-ochre">
        <span className="font-serif text-lg">Or: Roma Aeterna, the shared city →</span>
        <span className="mt-1 block text-sm text-dim">One Rome for everyone, running on its own calendar. Arrive at the docks with nothing, find work, and meet other real people among the simulated ones.</span>
      </a>

      {hasWorld && (
        <div className="mt-6 rounded-lg border border-ochre/60 bg-panel p-4">
          <p className="font-serif text-lg">You have a Rome already</p>
          <p className="mt-1 text-sm text-dim">Go back to where you left it, as the person described below. Every saved moment is in the Timeline once you are inside.</p>
          <button onClick={() => enter(true)} className="mt-3 rounded bg-ochre px-4 py-2 font-semibold text-night hover:brightness-110">Return to your Rome</button>
        </div>
      )}

      <form className="mt-6 space-y-6 rounded-lg border border-edge bg-panel p-6" onSubmit={(e) => { e.preventDefault(); enter(false); }}>
        <p className="font-serif italic text-dim">A scribe at the city gate wets his pen. &ldquo;For the record, then. A few questions and you may go in.&rdquo;</p>

        <label className="block">
          <span className="text-sm text-dim">&ldquo;Your name?&rdquo;</span>
          <input value={s.name} onChange={(e) => set("name", e.target.value)} maxLength={24} placeholder="Viator (traveller)" className={field} />
        </label>

        <fieldset>
          <legend className="text-sm text-dim">&ldquo;And what are you?&rdquo;</legend>
          <div className="mt-2 space-y-2">
            {ROLES.map((r) => (
              <label key={r.id} className={`block cursor-pointer rounded border px-3 py-2 ${!s.roleText && s.role === r.id ? "border-ochre bg-night" : "border-edge"}`}>
                <input type="radio" name="role" className="sr-only" checked={!s.roleText && s.role === r.id} onChange={() => setS((o) => ({ ...o, role: r.id, roleText: "" }))} />
                <span className="font-medium">{r.label}</span>
                <span className="block text-sm text-dim">{r.blurb}</span>
              </label>
            ))}
            <div className={`rounded border px-3 py-2 ${s.roleText ? "border-ochre bg-night" : "border-edge"}`}>
              <span className="font-medium">Someone else</span>
              <span className="block text-sm text-dim">Say who, as people in the street would see you. They will treat you accordingly.</span>
              <div className="mt-2 flex gap-2">
                <input
                  value={s.roleText} onChange={(e) => set("roleText", e.target.value.replace(/[^\p{L}\p{N} ,.'-]/gu, ""))} maxLength={80}
                  placeholder="a Greek physician with a case of instruments" aria-label="Describe who you are"
                  className="min-w-0 flex-1 rounded border border-edge bg-night px-3 py-1.5 text-sm outline-none focus:border-ochre"
                />
                <button type="button" onClick={() => set("roleText", SURPRISES[Math.floor(Math.random() * SURPRISES.length)]!)} className="shrink-0 rounded border border-edge px-3 py-1.5 text-sm hover:border-ochre">
                  Surprise me
                </button>
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm text-dim">&ldquo;What day shall I write?&rdquo;</legend>
          <div className="mt-1 grid grid-cols-[1fr_1.4fr_2fr] gap-2">
            <select aria-label="Day" value={Math.min(s.day, MONTH_DAYS[s.month - 1]!)} onChange={(e) => set("day", +e.target.value)} className={field}>
              {Array.from({ length: MONTH_DAYS[s.month - 1]! }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
            <select aria-label="Month" value={s.month} onChange={(e) => set("month", +e.target.value)} className={field}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select aria-label="Year" value={s.year} onChange={(e) => set("year", +e.target.value)} className={field}>
              {YEARS.map((y) => <option key={y} value={y}>{formatYear(y)}</option>)}
            </select>
          </div>
          <span className="mt-1 block text-xs text-dim">
            {s.year === -1
              ? "2 BC is the year this world is built for: the buildings and the people are as they were then."
              : "Any year from Actium to the death of Augustus. Outside 2 BC people know the right news for the date, but the buildings and the cast are still those of 2 BC, adjusted by guesswork. That is flagged in the world."}
          </span>
        </fieldset>

        <fieldset>
          <legend className="text-sm text-dim">How history behaves</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {MODES.map((m) => (
              <label key={m.id} className={`block cursor-pointer rounded border px-3 py-2 ${s.mode === m.id ? "border-ochre bg-night" : "border-edge"}`}>
                <input type="radio" name="mode" className="sr-only" checked={s.mode === m.id} onChange={() => set("mode", m.id)} />
                <span className="font-medium">{m.label}</span>
                <span className="block text-sm text-dim">{m.blurb}</span>
              </label>
            ))}
          </div>
          <span className="mt-1 block text-xs text-dim">You can change this at any time once inside.</span>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-dim">How people speak</span>
            <select value={s.language} onChange={(e) => set("language", e.target.value as Settings["language"])} className={field}>
              <option value="english">English</option>
              <option value="original">Latin or Greek, with English beneath</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Content intensity</span>
            <select value={s.intensity} onChange={(e) => set("intensity", e.target.value as Settings["intensity"])} className={field}>
              <option value="standard">Standard: hard subjects spoken of plainly</option>
              <option value="gentle">Gentle: hard subjects mentioned briefly</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Where you arrive</span>
            <select value={s.start} onChange={(e) => set("start", e.target.value)} className={field}>
              <option value="forum">The Forum Romanum</option>
              <option value="subura">The Subura</option>
              <option value="emporium">The Tiber docks</option>
            </select>
          </label>
          <label className="flex items-center gap-3 self-end rounded border border-edge px-3 py-2">
            <input type="checkbox" checked={s.guide || s.mode === "study"} disabled={s.mode === "study"} onChange={(e) => set("guide", e.target.checked)} className="h-4 w-4 accent-[var(--color-ochre)]" />
            <span className="text-sm">A guide walks with you from the start</span>
          </label>
        </div>

        <p className="text-sm text-dim">
          Rome was a slave society, and people here will speak of slavery, violence and death as facts of their lives. The
          simulation shows this honestly and does not celebrate it. You can leave at any moment with the Exit button.
        </p>

        <button className="w-full rounded bg-ochre px-4 py-3 font-semibold text-night hover:brightness-110">
          {hasWorld ? "Begin a new Rome" : "Enter Rome"}
        </button>
        {hasWorld && <p className="-mt-3 text-center text-xs text-dim">A new Rome starts with no one knowing you. Your saved moments are kept.</p>}
      </form>

      <p className="mt-6 text-xs text-dim">
        Ordinary people in this world are invented but plausible; buildings and events follow the evidence, and each carries a
        Historian&apos;s Note saying how sure we are.
      </p>
    </main>
  );
}
