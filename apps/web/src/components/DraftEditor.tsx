"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { SIM_GENRES, SIM_LIMITS, SIM_MODES } from "@apollo/config";
import { deleteDraft, saveDraft, setDraftCover, type DraftInput } from "@/app/worlds/actions";
import { Markdown } from "./Markdown";
import { PromptCover } from "./PromptCover";

type Status = "saved" | "dirty" | "saving" | "error";

function Count({ n, max, min }: { n: number; max: number; min?: number }) {
  const bad = n > max || (min !== undefined && n > 0 && n < min);
  return <span className={`text-xs tabular-nums ${bad ? "text-danger" : "text-dim"}`}>{n.toLocaleString("en")} / {max.toLocaleString("en")}</span>;
}

export function DraftEditor({ draftId, initial, initialCover, remixOf }: { draftId: string; initial: DraftInput; initialCover: string | null; remixOf: { id: string; title: string } | null }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [cover, setCover] = useState(initialCover);
  const [status, setStatus] = useState<Status>("saved");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, start] = useTransition();
  const latest = useRef(f);
  const saved = useRef(JSON.stringify(initial));
  const running = useRef<Promise<boolean> | null>(null);

  /** Saves whatever is newest. Calls made while a save is in flight wait, then save again if needed. */
  const flush = useCallback(async (): Promise<boolean> => {
    while (running.current) await running.current;
    const snapshot = JSON.stringify(latest.current);
    if (snapshot === saved.current) return true;
    setStatus("saving");
    const run = saveDraft(draftId, latest.current).then(
      (res) => {
        if (res.error) { setStatus("error"); setMessage(res.error); return false; }
        saved.current = snapshot;
        setMessage("");
        setStatus(JSON.stringify(latest.current) === snapshot ? "saved" : "dirty");
        return true;
      },
      () => { setStatus("error"); setMessage("Could not reach the server. Your text is still here; it will be saved when the connection returns."); return false; },
    );
    running.current = run;
    const ok = await run;
    running.current = null;
    return ok;
  }, [draftId]);

  useEffect(() => {
    latest.current = f;
    if (JSON.stringify(f) === saved.current) return;
    setStatus((s) => (s === "saving" ? s : "dirty"));
    const t = setTimeout(() => void flush(), 1200);
    return () => clearTimeout(t);
  }, [f, flush]);

  // Retry after an error, and warn before leaving with unsaved work.
  useEffect(() => {
    if (status !== "error") return;
    const t = setInterval(() => void flush(), 8000);
    return () => clearInterval(t);
  }, [status, flush]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (JSON.stringify(latest.current) !== saved.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const set = <K extends keyof DraftInput>(k: K) => (e: { target: { value: string } }) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  function uploadCover(file: File | null, remove = false) {
    const form = new FormData();
    if (remove) form.set("remove", "1");
    else if (file) form.set("cover", file);
    else return;
    start(async () => {
      const res = await setDraftCover(draftId, form);
      if (res.error) setMessage(res.error);
      else { setCover(res.coverKey ?? null); setMessage(""); }
    });
  }

  const problem =
    !f.title.trim() ? "Add a title" : !f.logline.trim() ? "Add a logline"
    : f.body.trim().length < SIM_LIMITS.minBody ? `Write at least ${SIM_LIMITS.minBody} characters of prompt` : "";

  return (
    <div className="mx-auto max-w-6xl">
      <div className="sticky top-16 z-30 -mx-4 mb-6 flex flex-wrap items-center gap-3 border-b border-line/70 bg-void/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Draft</h1>
        <span role="status" className={`text-xs ${status === "error" ? "text-danger" : "text-dim"}`}>
          {status === "saved" ? "All changes saved" : status === "saving" ? "Saving..." : status === "dirty" ? "Unsaved changes" : "Not saved"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={busy} onClick={() => { if (confirm("Delete this draft? This cannot be undone.")) start(() => deleteDraft(draftId)); }}>Delete draft</button>
          <button
            type="button" className="btn btn-primary" disabled={!!problem || busy} title={problem}
            onClick={() => start(async () => { if (await flush()) router.push(`/worlds/drafts/${draftId}/publish`); })}
          >
            Preview &amp; publish
          </button>
        </div>
        {(message || problem) && <p className={`w-full text-xs ${message ? "text-danger" : "text-dim"}`}>{message || `${problem} to publish.`}</p>}
      </div>

      {remixOf && <p className="card mb-6 p-4 text-sm text-dim">Remix of <a href={`/worlds/p/${remixOf.id}`} className="text-sun hover:underline">{remixOf.title}</a>. It starts as a copy: change it to make it yours. When you publish, your prompt will credit and link the original permanently.</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <div>
            <div className="flex items-baseline justify-between"><label className="label" htmlFor="d-title">Title</label><Count n={f.title.length} max={SIM_LIMITS.title} /></div>
            <input id="d-title" className="input text-lg font-medium" maxLength={SIM_LIMITS.title} value={f.title} onChange={set("title")} placeholder="Miami, Summer of 1985" />
          </div>
          <div>
            <div className="flex items-baseline justify-between"><label className="label" htmlFor="d-logline">Logline</label><Count n={f.logline.length} max={SIM_LIMITS.logline} /></div>
            <textarea id="d-logline" className="input resize-none" rows={2} maxLength={SIM_LIMITS.logline} value={f.logline} onChange={set("logline")} placeholder="One or two sentences that make someone want to live here." />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex gap-1" role="tablist">
                {(["write", "preview"] as const).map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} className={`chip ${tab === t ? "chip-on" : ""}`} onClick={() => setTab(t)}>{t === "write" ? "Write" : "Preview"}</button>
                ))}
              </div>
              <Count n={f.body.length} max={SIM_LIMITS.body} min={SIM_LIMITS.minBody} />
            </div>
            {tab === "write" ? (
              <textarea
                aria-label="The prompt" className="input mt-3 min-h-[60vh] resize-y font-mono text-[14px] leading-relaxed" maxLength={SIM_LIMITS.body} value={f.body} onChange={set("body")}
                placeholder={"Describe the world as a blueprint someone could build from.\n\n## The moment\nWhat year is it? What is happening right now?\n\n## The place\n...\n\nMarkdown works: # headings, **bold**, - lists."}
              />
            ) : (
              <div className="card mt-3 min-h-[60vh] p-6">{f.body.trim() ? <Markdown source={f.body} /> : <p className="text-dim">Nothing to preview yet.</p>}</div>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <div>
            <span className="label">Cover</span>
            <PromptCover title={f.title} genre={f.genre} era={f.era} place={f.place} coverKey={cover} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="btn btn-sm">
                {cover ? "Replace image" : "Upload image"}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => { uploadCover(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              </label>
              {cover && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => uploadCover(null, true)}>Use title card</button>}
            </div>
            {!cover && <p className="mt-2 text-xs text-dim">No image? This title card is made from your title, genre and setting.</p>}
          </div>
          <div>
            <label className="label" htmlFor="d-genre">Genre</label>
            <select id="d-genre" className="input" value={f.genre} onChange={set("genre")}>{SIM_GENRES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="d-era">Era / time</label><input id="d-era" className="input" maxLength={SIM_LIMITS.era} value={f.era} onChange={set("era")} placeholder="1985" /></div>
            <div><label className="label" htmlFor="d-place">Place</label><input id="d-place" className="input" maxLength={SIM_LIMITS.place} value={f.place} onChange={set("place")} placeholder="Miami" /></div>
          </div>
          <div>
            <label className="label" htmlFor="d-tags">Tags</label>
            <input id="d-tags" className="input" value={f.tags} onChange={set("tags")} placeholder="neon, nightlife, synth" />
            <p className="mt-1 text-xs text-dim">Up to {SIM_LIMITS.tags}, separated by commas.</p>
          </div>
          <fieldset>
            <legend className="label">Meant for</legend>
            <div className="space-y-1.5">
              {SIM_MODES.map((m) => (
                <label key={m.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${f.mode === m.id ? "border-sun/60 bg-sun/5" : "border-line"}`}>
                  <input type="radio" name="mode" value={m.id} checked={f.mode === m.id} onChange={set("mode")} className="mt-1 accent-(--color-sun)" />
                  <span><span className="font-medium">{m.label}</span><span className="block text-xs text-dim">{m.blurb}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="d-rating">Content rating</label>
            <select id="d-rating" className="input" value={f.rating} onChange={set("rating")}>
              <option value="EVERYONE">Everyone</option>
              <option value="TEEN">Teen</option>
              <option value="MATURE">Mature (18+, hidden from signed-out visitors)</option>
            </select>
          </div>
        </aside>
      </div>
    </div>
  );
}
