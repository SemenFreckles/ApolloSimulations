"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Props {
  gameId: string;
  /** Origin on the isolated play domain, e.g. https://g-abc.apollo-play.net */
  origin: string;
  title: string;
  cover: string | null;
  aspectRatio: string;
  desktopOnly: boolean;
  /** Threaded build: the game can only use SharedArrayBuffer if this page is cross-origin isolated. */
  needsIsolation?: boolean;
}

type Phase = "idle" | "loading" | "playing";

export function Player({ gameId, origin, title, cover, aspectRatio, desktopOnly, needsIsolation }: Props) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [run, setRun] = useState(0);
  const [muted, setMuted] = useState(false);
  const [full, setFull] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const session = useRef<{ playId: string | null; startedAt: number }>({ playId: null, startedAt: 0 });

  const report = useCallback((useBeacon = false) => {
    const s = session.current;
    if (!s.playId) return;
    const body = JSON.stringify({ playId: s.playId, seconds: Math.round((Date.now() - s.startedAt) / 1000) });
    if (useBeacon) navigator.sendBeacon("/api/plays", new Blob([body], { type: "application/json" }));
    else fetch("/api/plays", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, []);

  // Isolation headers only apply to full page loads, so after an in-app navigation reload once.
  useEffect(() => {
    if (!needsIsolation || window.crossOriginIsolated) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("coi") === "1" && sessionStorage.getItem("apollo_coi") === url.pathname) return setUnsupported(true);
    sessionStorage.setItem("apollo_coi", url.pathname);
    url.searchParams.set("coi", "1");
    window.location.replace(url);
  }, [needsIsolation]);

  // The only channel between a game and the platform: postMessage, checked against the game's origin.
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      if (e.data && typeof e.data === "object" && e.data.apollo === "ready") setPhase("playing");
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin]);

  useEffect(() => {
    if (phase === "idle") return;
    const beat = setInterval(() => report(), 15_000);
    const onHide = () => report(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", onHide);
      report(true);
    };
  }, [phase, report]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function start() {
    setPhase("loading");
    session.current = { playId: null, startedAt: Date.now() };
    try {
      const res = await fetch("/api/plays", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameId }) });
      if (res.ok) session.current.playId = (await res.json()).playId;
    } catch {
      /* analytics must never block play */
    }
  }

  function restart() {
    setPhase("loading");
    setRun((n) => n + 1);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    frame.current?.contentWindow?.postMessage({ apollo: "mute", muted: next }, origin);
  }

  function onFrameLoad() {
    setPhase("playing");
    if (muted) frame.current?.contentWindow?.postMessage({ apollo: "mute", muted: true }, origin);
    frame.current?.focus();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.current?.requestFullscreen?.().catch(() => {});
  }

  const [w, h] = aspectRatio.split(":").map(Number) as [number, number];
  return (
    <div ref={wrap} className={`flex flex-col bg-black ${full ? "h-full w-full" : "mx-auto overflow-hidden rounded-2xl ring-1 ring-line"}`} style={full ? undefined : { maxWidth: `calc(78vh * ${w / h})` }}>
      <div className="relative w-full flex-1" style={full ? undefined : { aspectRatio: `${w} / ${h}` }}>
        {phase !== "idle" && (
          <iframe
            key={run}
            ref={frame}
            src={`${origin}/`}
            title={title}
            onLoad={onFrameLoad}
            // allow-same-origin is safe ONLY because `origin` is the isolated per-game play domain.
            sandbox="allow-scripts allow-pointer-lock allow-same-origin"
            allow="fullscreen; gamepad; autoplay; cross-origin-isolated"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full border-0"
          />
        )}
        {phase === "idle" && (
          <button type="button" onClick={start} className="group absolute inset-0 cursor-pointer" aria-label={`Play ${title}`}>
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" className="h-full w-full object-cover opacity-60 transition duration-500 group-hover:opacity-75" />
            )}
            <span className="absolute inset-0 grid place-items-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-sun text-black shadow-[0_0_60px_8px] shadow-sun/30 transition duration-300 group-hover:scale-110">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.14v13.72a1 1 0 0 0 1.52.86l11.14-6.86a1 1 0 0 0 0-1.72L9.52 4.28A1 1 0 0 0 8 5.14Z" /></svg>
              </span>
            </span>
            <span className="absolute bottom-3 left-3 flex gap-2">
              {desktopOnly && <span className="badge bg-black/70 backdrop-blur">Best on desktop</span>}
              {unsupported && <span className="badge bg-black/70 text-sun backdrop-blur">May not run in this browser</span>}
            </span>
          </button>
        )}
        {phase === "loading" && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 overflow-hidden bg-white/10" role="progressbar" aria-label="Loading game">
            <div className="loading-bar h-full w-1/3 rounded-full bg-sun" />
          </div>
        )}
      </div>
      <div className="flex h-12 shrink-0 items-center gap-1 border-t border-line bg-panel px-2">
        <span className="line-clamp-1 px-2 text-sm text-dim">{phase === "idle" ? "Press play to start" : phase === "loading" ? "Loading..." : title}</span>
        <span className="ml-auto" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={restart} disabled={phase === "idle"}>Restart</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={toggleMute} aria-pressed={muted}>{muted ? "Unmute" : "Mute"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={toggleFullscreen}>{full ? "Exit fullscreen" : "Fullscreen"}</button>
      </div>
    </div>
  );
}
