"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROLES, saveSettings, type Settings } from "@/lib/settings";

export default function Menu() {
  const router = useRouter();
  const [s, setS] = useState<Settings>({ name: "", role: "peregrinus", language: "english", intensity: "standard" });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((old) => ({ ...old, [k]: v }));

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <p className="text-sm tracking-[0.3em] text-ochre">APOLLO WORLDS</p>
      <h1 className="mt-2 font-serif text-5xl">Rome, 2 BC</h1>
      <p className="mt-3 text-dim">
        The thirteenth consulship of Augustus. Walk the Forum on a spring morning and talk to the people who work there.
        This is the private world, <span className="font-serif italic">Roma Mea</span>: only you are in it.
      </p>

      <form
        className="mt-8 space-y-6 rounded-lg border border-edge bg-panel p-6"
        onSubmit={(e) => {
          e.preventDefault();
          saveSettings({ ...s, name: s.name.trim() || "Viator" });
          router.push("/world");
        }}
      >
        <label className="block">
          <span className="text-sm text-dim">Your name</span>
          <input
            value={s.name} onChange={(e) => set("name", e.target.value)} maxLength={24} placeholder="Viator (traveller)"
            className="mt-1 w-full rounded border border-edge bg-night px-3 py-2 outline-none focus:border-ochre"
          />
        </label>

        <fieldset>
          <legend className="text-sm text-dim">Who you are</legend>
          <div className="mt-2 space-y-2">
            {ROLES.map((r) => (
              <label key={r.id} className={`block cursor-pointer rounded border px-3 py-2 ${s.role === r.id ? "border-ochre bg-night" : "border-edge"}`}>
                <input type="radio" name="role" className="sr-only" checked={s.role === r.id} onChange={() => set("role", r.id)} />
                <span className="font-medium">{r.label}</span>
                <span className="block text-sm text-dim">{r.blurb}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-dim">How people speak</span>
            <select value={s.language} onChange={(e) => set("language", e.target.value as Settings["language"])} className="mt-1 w-full rounded border border-edge bg-night px-3 py-2">
              <option value="english">English</option>
              <option value="original">Latin or Greek, with English beneath</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-dim">Content intensity</span>
            <select value={s.intensity} onChange={(e) => set("intensity", e.target.value as Settings["intensity"])} className="mt-1 w-full rounded border border-edge bg-night px-3 py-2">
              <option value="standard">Standard: hard subjects spoken of plainly</option>
              <option value="gentle">Gentle: hard subjects mentioned briefly</option>
            </select>
          </label>
        </div>

        <p className="text-sm text-dim">
          Rome was a slave society, and people here will speak of slavery, violence and death as facts of their lives. The
          simulation shows this honestly and does not celebrate it. You can leave at any moment with the Exit button.
        </p>

        <button className="w-full rounded bg-ochre px-4 py-3 font-semibold text-night hover:brightness-110">Enter the Forum</button>
      </form>

      <p className="mt-6 text-xs text-dim">
        Ordinary people in this world are invented but plausible; buildings and events follow the evidence, and each carries a
        Historian&apos;s Note saying how sure we are.
      </p>
    </main>
  );
}
