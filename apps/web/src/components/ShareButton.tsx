"use client";
import { useEffect, useId, useRef, useState } from "react";
import { report } from "./PageViews";

type Via = "copy" | "native" | "x" | "reddit" | "whatsapp";

/**
 * Share menu: copy the link, the device's own share sheet where there is one, and X, Reddit
 * and WhatsApp. `path` is the page's permanent address (/s/slug or /@handle); without it the
 * current page is shared.
 */
export function ShareButton({ title, path, kind = "prompt" }: { title: string; path?: string; kind?: "prompt" | "profile" }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  const [url, setUrl] = useState(path ?? "");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    setUrl(path ? new URL(path, window.location.origin).toString() : window.location.href.split("?")[0]!);
    setNative(typeof navigator.share === "function");
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const sent = (via: Via) => report({ type: "share", via, kind });
  async function copy() {
    try { await navigator.clipboard.writeText(url); } catch { window.prompt("Copy this link", url); }
    setCopied(true); sent("copy");
    setTimeout(() => setCopied(false), 1800);
  }
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  const links: { via: Via; label: string; href: string }[] = [
    { via: "x", label: "X", href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { via: "reddit", label: "Reddit", href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { via: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
  ];
  const item = "block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10";

  return (
    <div ref={box} className="relative inline-block">
      <button type="button" className="btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>Share</button>
      {open && (
        <div id={id} role="group" aria-label="Share" className="absolute right-0 z-30 mt-2 w-48 rounded-xl border border-white/10 bg-[#14141c] p-1 shadow-xl">
          <button type="button" className={item} onClick={copy}><span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span></button>
          {native && <button type="button" className={item} onClick={() => { sent("native"); navigator.share({ title, url }).catch(() => {}); setOpen(false); }}>Share with…</button>}
          {links.map((l) => (
            <a key={l.via} className={item} href={l.href} target="_blank" rel="noopener noreferrer" onClick={() => { sent(l.via); setOpen(false); }}>{l.label}</a>
          ))}
        </div>
      )}
    </div>
  );
}
