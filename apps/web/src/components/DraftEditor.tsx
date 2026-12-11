"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { SECTION_MAX, SIM_GENRES, SIM_LIMITS, SIM_MODES, SIM_SECTIONS, composeSections, leftoverNotes, splitSections, type SectionId } from "@apollo/config";
import { deleteDraft, expandDraft, saveDraft, setDraftCover, type DraftInput } from "@/app/s/actions";
import { Markdown } from "./Markdown";
import { PromptCover } from "./PromptCover";

type Status = "saved" | "dirty" | "saving" | "error";

function Count({ n, max, min }: { n: number; max: number; min?: number }) {
  const bad = n > max || (min !== undefined && n > 0 && n < min);
  return <span className={`text-xs tabular-nums ${bad ? "text-danger" : "text-dim"}`}>{n.toLocaleString("en")} / {max.toLocaleString("en")}</span>;
}

/**
 * "Help me expand this": asks Claude for a fuller version of a passage and shows it as a
 * suggestion. Nothing changes in the draft until the writer chooses to use it.
 */
function Expand({ label, getPassage, onUse, onAppend, prepare, draftId, target }: {
  label: string; draftId: string; target: string; prepare: () => Promise<boolean>;
  getPassage: () => string; onUse: (text: string, passage: string) => void; onAppend: (text: string) => void;
}) {
  const [state, setState] = useState<{ status: "idle" | "working" } | { status: "error"; message: string } | { status: "done"; text: string; passage: string }>({ status: "idle" });
  async function run() {
    const passage = getPassage().trim();
    if (passage.length < 12) return setState({ status: "error", message: "Write a sentence or two first, so there is something to expand." });
    setState({ status: "working" });
    if (!(await prepare())) return setState({ status: "error", message: "Your draft could not be saved just now, so it was not sent. Try again." });
    const res = await expandDraft(draftId, target, passage).catch(() => ({ error: "Could not reach the server. Try again." } as { text?: string; error?: string }));
    setState(res.text ? { status: "done", text: res.text, passage } : { status: "error", message: res.error ?? "Something went wrong." });
  }
  return (
    <div>
      <button type="button" className="btn btn-sm" disabled={state.status === "working"} onClick={run}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-sun" aria-hidden><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2Zm7 12 .9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14Z" /></svg>
        {state.status === "working" ? "Claude is writing..." : label}
      </button>
      {state.status === "error" && <p role="alert" className="mt-2 text-xs text-danger">{state.message}</p>}
      {state.status === "done" && (
        <div className="card mt-3 border-sun/40 p-4" role="region" aria-label="Suggested expansion">
          <p className="label">Suggestion from Claude. Check it, then decide.</p>
          <div className="max-h-80 overflow-y-auto"><Markdown source={state.text} className="!text-[14px]" /></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { onUse(state.text, state.passage); setState({ status: "idle" }); }}>Replace my text</button>
            <button type="button" className="btn btn-sm" onClick={() => { onAppend(state.text); setState({ status: "idle" }); }}>Add below my text</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setState({ status: "idle" })}>Discard</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DraftEditor({ draftId, initial, initialCover, remixOf, adult }: { draftId: string; initial: DraftInput; initialCover: string | null; remixOf: { id: string; title: string } | null; adult: boolean }) {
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

  const guided = f.sections !== null;
  const body = f.sections ? composeSections(f.sections) : f.body;
  const notes = leftoverNotes(body);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const setSection = (id: SectionId, value: string) => setF((prev) => (prev.sections ? { ...prev, sections: { ...prev.sections, [id]: value.slice(0, SECTION_MAX) } } : prev));
  function switchStyle(to: "guided" | "freeform") {
    setF((prev) => (to === "guided" ? { ...prev, sections: prev.sections ?? splitSections(prev.body) } : { ...prev, body: prev.sections ? composeSections(prev.sections) : prev.body, sections: null }));
    setTab("write");
  }
  /** The selected text in the freeform box, or all of it when nothing is selected. */
  const selection = () => {
    const el = bodyRef.current;
    return el && el.selectionEnd > el.selectionStart ? f.body.slice(el.selectionStart, el.selectionEnd) : f.body;
  };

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
    : body.trim().length < SIM_LIMITS.minBody ? `Write at least ${SIM_LIMITS.minBody} characters of prompt`
    : body.length > SIM_LIMITS.body ? `Trim the prompt to ${SIM_LIMITS.body.toLocaleString("en")} characters`
    : notes.length ? `Replace the ${notes.length} bracketed ${notes.length === 1 ? "note" : "notes"} from the template` : "";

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
            onClick={() => start(async () => { if (await flush()) router.push(`/s/drafts/${draftId}/publish`); })}
          >
            Preview &amp; publish
          </button>
        </div>
        {(message || problem) && <p className={`w-full text-xs ${message ? "text-danger" : "text-dim"}`}>{message || `${problem} to publish.`}</p>}
      </div>

      {remixOf && <p className="card mb-6 p-4 text-sm text-dim">Remix of <a href={`/s/${remixOf.id}`} className="text-sun hover:underline">{remixOf.title}</a>. It starts as a copy: change it to make it yours. When you publish, your prompt will credit and link the original permanently.</p>}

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1" role="tablist">
                {(["write", "preview"] as const).map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} className={`chip ${tab === t ? "chip-on" : ""}`} onClick={() => setTab(t)}>{t === "write" ? "Write" : "Preview"}</button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <button type="button" className="text-xs text-dim underline-offset-2 hover:text-ink hover:underline" onClick={() => switchStyle(guided ? "freeform" : "guided")}>
                  {guided ? "Switch to freeform editor" : "Switch to guided builder"}
                </button>
                <Count n={body.length} max={SIM_LIMITS.body} min={SIM_LIMITS.minBody} />
              </div>
            </div>
            {tab === "preview" ? (
              <div className="card mt-3 min-h-[60vh] p-6">{body.trim() ? <Markdown source={body} /> : <p className="text-dim">Nothing to preview yet.</p>}</div>
            ) : f.sections ? (
              <div className="mt-4 space-y-6">
                <p className="text-sm text-dim">Eight questions that add up to a world. Answer the ones that matter; empty sections are left out. Markdown works in every box.</p>
                {SIM_SECTIONS.map((sec, i) => {
                  const value = f.sections![sec.id];
                  return (
                    <section key={sec.id} className="card p-4 sm:p-5">
                      <div className="flex items-baseline justify-between gap-3">
                        <label htmlFor={`s-${sec.id}`} className="font-semibold"><span className="mr-2 text-dim tabular-nums">{i + 1}</span>{sec.title}</label>
                        <Count n={value.length} max={SECTION_MAX} />
                      </div>
                      <p className="mt-1 text-sm text-ink/90">{sec.ask}</p>
                      <textarea id={`s-${sec.id}`} className="input mt-3 min-h-32 resize-y text-[14px] leading-relaxed" rows={Math.min(14, Math.max(5, value.split("\n").length + 1))} maxLength={SECTION_MAX} value={value} onChange={(e) => setSection(sec.id, e.target.value)} placeholder={sec.hint} />
                      <div className="mt-3">
                        <Expand label="Help me expand this" draftId={draftId} target={sec.id} prepare={flush} getPassage={() => value}
                          onUse={(text) => setSection(sec.id, text)} onAppend={(text) => setSection(sec.id, `${value.trim()}\n\n${text}`)} />
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <>
                <textarea
                  ref={bodyRef} aria-label="The prompt" className="input mt-3 min-h-[60vh] resize-y font-mono text-[14px] leading-relaxed" maxLength={SIM_LIMITS.body} value={f.body} onChange={set("body")}
                  placeholder={"Describe the world as a blueprint someone could build from.\n\n## The moment\nWhat year is it? What is happening right now?\n\n## The place\n...\n\nMarkdown works: # headings, **bold**, - lists."}
                />
                <div className="mt-3">
                  <Expand label="Help me expand this" draftId={draftId} target="passage" prepare={flush} getPassage={selection}
                    onUse={(text, passage) => setF((prev) => ({ ...prev, body: (prev.body.includes(passage) ? prev.body.replace(passage, () => text) : `${prev.body.trim()}\n\n${text}`).slice(0, SIM_LIMITS.body) }))}
                    onAppend={(text) => setF((prev) => ({ ...prev, body: `${prev.body.trim()}\n\n${text}`.slice(0, SIM_LIMITS.body) }))} />
                  <p className="mt-2 text-xs text-dim">Select a passage to expand just that part, or select nothing to expand the whole prompt (up to {SIM_LIMITS.expandInput.toLocaleString("en")} characters). {SIM_LIMITS.expandsPerDay} a day. You always choose whether to use the result.</p>
                </div>
              </>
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
              <option value="MATURE" disabled={!adult}>Mature (18+ only{adult ? ", hidden from signed-out visitors" : ""})</option>
            </select>
          </div>
        </aside>
      </div>
    </div>
  );
}
