"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EMPTY_GAME, GameForm } from "@/components/GameForm";

type Stage = "idle" | "uploading" | "validating" | "processing" | "ready" | "failed";
const STEPS: [Stage, string][] = [["uploading", "Uploading"], ["validating", "Validating"], ["processing", "Processing"], ["ready", "Ready"]];
const MAX_BYTES = 500 * 1024 * 1024;

function putPart(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.getResponseHeader("ETag")) : reject(new Error(`Part failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(blob);
  });
}

export function UploadClient() {
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [game, setGame] = useState<{ id: string; title: string } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Poll processing status once the bytes are in storage.
  useEffect(() => {
    if (!game || (stage !== "validating" && stage !== "processing")) return;
    const id = setInterval(async () => {
      const res = await fetch(`/api/games/${game.id}`).catch(() => null);
      if (!res?.ok) return;
      const s = await res.json();
      setUrl(s.url);
      if (s.versionStatus === "PROCESSING") setStage("processing");
      else if (s.versionStatus === "READY") setStage("ready");
      else if (s.versionStatus === "FAILED") {
        setStage("failed");
        setError(s.error ?? "Processing failed.");
      }
    }, 1200);
    return () => clearInterval(id);
  }, [game, stage]);

  async function begin(f: File) {
    setError(null);
    if (!/\.(html?|zip)$/i.test(f.name)) return setError("Upload a single .html file or a .zip that contains an index.html.");
    if (f.size > MAX_BYTES) return setError("Games can be up to 500 MB.");
    setFile(f);
    setStage("uploading");
    setProgress(0);
    try {
      const res = await fetch("/api/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: f.name, size: f.size }) });
      const init = await res.json();
      if (!res.ok) throw new Error(init.error ?? "Could not start the upload.");
      setGame({ id: init.gameId, title: init.title });

      // Upload parts straight to object storage, three at a time, retrying each part on failure.
      const urls: string[] = init.urls;
      const loaded = new Array<number>(urls.length).fill(0);
      const etags = new Array<string | null>(urls.length).fill(null);
      let next = 0;
      const lane = async () => {
        while (next < urls.length) {
          const i = next++;
          const blob = f.slice(i * init.partSize, (i + 1) * init.partSize);
          for (let attempt = 1; ; attempt++) {
            try {
              etags[i] = await putPart(urls[i]!, blob, (n) => {
                loaded[i] = n;
                setProgress(Math.min(1, loaded.reduce((a, b) => a + b, 0) / f.size));
              });
              break;
            } catch (err) {
              if (attempt >= 4) throw err;
              await new Promise((r) => setTimeout(r, 800 * attempt));
            }
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, urls.length) }, lane));
      setProgress(1);

      const parts = etags.flatMap((ETag, i) => (ETag ? [{ PartNumber: i + 1, ETag }] : []));
      const done = await fetch(`/api/uploads/${init.versionId}/complete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parts }) });
      if (!done.ok) throw new Error((await done.json()).error ?? "The upload didn't finish.");
      setStage("validating");
    } catch (err) {
      setStage("failed");
      setError((err as Error).message);
    }
  }

  function reset() {
    setStage("idle");
    setFile(null);
    setGame(null);
    setError(null);
    setUrl(null);
  }

  if (stage === "idle") {
    return (
      <div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) begin(f); }}
          className={`card flex flex-col items-center justify-center border-dashed px-6 py-20 text-center transition ${dragging ? "border-sun bg-sun/5" : ""}`}
        >
          <div className="grid h-16 w-16 place-items-center rounded-full bg-raised text-sun">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 16V4" /><path d="m6 10 6-6 6 6" /><path d="M4 20h16" /></svg>
          </div>
          <h2 className="mt-6 text-xl font-semibold tracking-tight">Drag and drop your game</h2>
          <p className="mt-2 max-w-sm text-sm text-dim">A single <span className="text-ink">.html</span> file, or a <span className="text-ink">.zip</span> with an index.html. Up to 500 MB.</p>
          <button type="button" className="btn btn-primary mt-7" onClick={() => input.current?.click()}>Select file</button>
          <input ref={input} type="file" accept=".html,.htm,.zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) begin(f); }} />
        </div>
        {error && <p className="mt-4 text-center text-sm text-danger" role="alert">{error}</p>}
      </div>
    );
  }

  const current = STEPS.findIndex(([s]) => s === stage);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="order-2 lg:order-1">
        <h2 className="section-title mb-5">Details</h2>
        <GameForm gameId={game?.id ?? null} initial={{ ...EMPTY_GAME, title: game?.title ?? "" }} submitLabel="Save details" />
      </div>
      <aside className="order-1 lg:order-2">
        <div className="card sticky top-24 p-5">
          <p className="line-clamp-1 text-sm font-medium">{file?.name}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full transition-all ${stage === "failed" ? "bg-danger" : "bg-sun"}`} style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <ol className="mt-5 space-y-3 text-sm">
            {STEPS.map(([s, label], i) => {
              const done = stage === "ready" || (current > i && stage !== "failed");
              const active = current === i && stage !== "ready";
              return (
                <li key={s} className={`flex items-center gap-3 ${done ? "text-ink" : active ? "text-sun" : "text-dim/60"}`}>
                  <span className={`grid h-5 w-5 place-items-center rounded-full border text-[10px] ${done ? "border-ok bg-ok text-black" : active ? "border-sun" : "border-line"}`}>{done ? "✓" : ""}</span>
                  {label}
                  {active && s === "uploading" && <span className="ml-auto tabular-nums">{Math.round(progress * 100)}%</span>}
                  {active && s !== "uploading" && <span className="ml-auto h-1.5 w-1.5 animate-pulse rounded-full bg-sun" />}
                </li>
              );
            })}
          </ol>
          {stage === "ready" && url && (
            <div className="mt-6 space-y-2">
              <p className="text-sm text-dim">Your game is processed. Save its details, then take a look.</p>
              <Link href={url} className="btn btn-primary w-full">View game</Link>
            </div>
          )}
          {stage === "failed" && (
            <div className="mt-6">
              <p className="text-sm text-danger" role="alert">{error}</p>
              <button className="btn mt-4 w-full" onClick={reset}>Try another file</button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
