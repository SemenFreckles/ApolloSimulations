"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CONDUCT, FAMILIES, ORIGINS, STATUSES, TRADES, TUNICS, WEALTH, implausible, type CharacterChoice } from "@apollo/content/src/client";
import { DEFAULTS, saveSettings, type Settings } from "@/lib/settings";

const field = "mt-1 w-full rounded border border-edge bg-night px-3 py-2 outline-none focus:border-ochre";
const BLANK: CharacterChoice = { name: "", origin: "italian", status: "citizen", trade: "porter", wealth: "poor", family: "alone", tunic: "undyed" };

export default function Aeterna() {
  const router = useRouter();
  const [c, setC] = useState<CharacterChoice>(BLANK);
  const [language, setLanguage] = useState<Settings["language"]>("english");
  const [intensity, setIntensity] = useState<Settings["intensity"]>("standard");
  const [adult, setAdult] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [has, setHas] = useState(false);
  const set = <K extends keyof CharacterChoice>(k: K, v: CharacterChoice[K]) => setC((old) => ({ ...old, [k]: v }));
  const problem = implausible(c);

  useEffect(() => {
    setHas(localStorage.getItem("worlds.hasCharacter") === "1");
    try {
      const last = JSON.parse(localStorage.getItem("worlds.character") ?? "null") as CharacterChoice | null;
      if (last) setC({ ...BLANK, ...last });
    } catch {}
  }, []);

  const enter = (fresh: boolean) => {
    const character = { ...c, name: c.name.trim() || "Viator" };
    localStorage.setItem("worlds.character", JSON.stringify(character));
    saveSettings({ ...DEFAULTS, world: "public", name: character.name, language, intensity, character, adult, agreed, fresh });
    router.push("/world");
  };

  const consent = (
    <div className="space-y-3 rounded border border-edge p-4">
      <p className="font-serif text-lg">Before you go in</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-dim">{CONDUCT.map((line) => <li key={line}>{line}</li>)}</ul>
      <label className="flex items-start gap-3">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-ochre)]" />
        <span className="text-sm">I am 18 or older. <span className="text-dim">This city shows slavery, violence and death as facts of Roman life.</span></span>
      </label>
      <label className="flex items-start gap-3">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-ochre)]" />
        <span className="text-sm">I accept these rules of conduct.</span>
      </label>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <p className="text-sm tracking-[0.3em] text-ochre">APOLLO WORLDS</p>
      <h1 className="mt-2 font-serif text-5xl">Roma Aeterna</h1>
      <p className="mt-3 text-dim">
        The shared city. Its calendar runs on by itself, for everyone, through the year 2 BC and beyond: nobody can pause it or
        change what history records. Some of the people you meet are real; their names are shown in white.
      </p>
      <Link href="/" className="mt-2 text-sm text-ochre hover:underline">← Roma Mea, your own private Rome</Link>

      {has && (
        <div className="mt-6 space-y-4 rounded-lg border border-ochre/60 bg-panel p-4">
          <p className="font-serif text-lg">You already live here</p>
          <p className="text-sm text-dim">Your character, purse and place in the city were kept when you left.</p>
          {consent}
          <button disabled={!adult || !agreed} onClick={() => enter(false)} className="rounded bg-ochre px-4 py-2 font-semibold text-night hover:brightness-110 disabled:opacity-40">Return to the city</button>
        </div>
      )}

      <form className="mt-6 space-y-6 rounded-lg border border-edge bg-panel p-6" onSubmit={(e) => { e.preventDefault(); if (!problem && adult && agreed) enter(true); }}>
        <p className="font-serif italic text-dim">
          {has ? "Or begin again as someone new. Your present character will be replaced." : "Everyone begins as one of the ordinary free people who were nearly all of Rome. Rank is earned in the city, never chosen or sold."}
        </p>

        <label className="block">
          <span className="text-sm text-dim">Name</span>
          <input value={c.name} onChange={(e) => set("name", e.target.value)} maxLength={24} placeholder="Viator" className={field} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-dim">Origin</span>
            <select value={c.origin} onChange={(e) => set("origin", e.target.value)} className={field}>
              {ORIGINS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Trade</span>
            <select value={c.trade} onChange={(e) => set("trade", e.target.value)} className={field}>
              {TRADES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm text-dim">Legal status</legend>
          <div className="mt-2 space-y-2">
            {STATUSES.map((st) => (
              <label key={st.id} className={`block cursor-pointer rounded border px-3 py-2 ${c.status === st.id ? "border-ochre bg-night" : "border-edge"}`}>
                <input type="radio" name="status" className="sr-only" checked={c.status === st.id} onChange={() => set("status", st.id)} />
                <span className="font-medium">{st.label}</span>
                <span className="block text-sm text-dim">{st.blurb}</span>
              </label>
            ))}
          </div>
          {problem && <p className="mt-2 rounded border border-amber-700/60 bg-amber-950/80 px-3 py-2 text-sm text-amber-200">{problem}</p>}
          <p className="mt-2 text-xs text-dim">No player character is enslaved, and no player can own or sell another. Enslaved people in the city are simulated, and are written as people.</p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-dim">Means</span>
            <select value={c.wealth} onChange={(e) => set("wealth", e.target.value)} className={field}>
              {WEALTH.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <span className="mt-1 block text-xs text-dim">{WEALTH.find((w) => w.id === c.wealth)?.blurb}</span>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Family</span>
            <select value={c.family} onChange={(e) => set("family", e.target.value)} className={field}>
              {FAMILIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm text-dim">Tunic</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {TUNICS.map((t) => (
              <label key={t.id} className={`flex cursor-pointer items-center gap-2 rounded border px-3 py-1.5 text-sm ${c.tunic === t.id ? "border-ochre bg-night" : "border-edge"}`}>
                <input type="radio" name="tunic" className="sr-only" checked={c.tunic === t.id} onChange={() => set("tunic", t.id)} />
                <span className="h-4 w-4 rounded-full border border-black/40" style={{ background: t.color }} />
                {t.label}
              </label>
            ))}
          </div>
          <span className="mt-1 block text-xs text-dim">Undyed wool and the cheap dyes: what working people wore. Purple is not for sale to you.</span>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-dim">How simulated people speak</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as Settings["language"])} className={field}>
              <option value="english">English</option>
              <option value="original">Latin or Greek, with English beneath</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Content intensity</span>
            <select value={intensity} onChange={(e) => setIntensity(e.target.value as Settings["intensity"])} className={field}>
              <option value="standard">Standard: hard subjects spoken of plainly</option>
              <option value="gentle">Gentle: hard subjects mentioned briefly</option>
            </select>
          </label>
        </div>

        {!has && consent}

        <button disabled={!!problem || !adult || !agreed} className="w-full rounded bg-ochre px-4 py-3 font-semibold text-night hover:brightness-110 disabled:opacity-40">
          {has ? "Begin again as this person" : "Step off the boat"}
        </button>
        <p className="-mt-3 text-center text-xs text-dim">You land at the Tiber docks. You can leave at any moment with the Exit button.</p>
      </form>
    </main>
  );
}
