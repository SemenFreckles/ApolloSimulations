"use client";
import { createContext, useContext, useEffect, useRef } from "react";

/**
 * The "I am human" check (Cloudflare Turnstile). Renders nothing unless the site has a key
 * and this visitor still needs checking, so forms can include it unconditionally. The widget
 * adds its answer to the surrounding form as `cf-turnstile-response`.
 */
const Ctx = createContext<{ siteKey: string | null; needed: boolean }>({ siteKey: null, needed: false });

export function HumanProvider({ siteKey, needed, children }: { siteKey: string | null; needed: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={{ siteKey, needed }}>{children}</Ctx.Provider>;
}

export const useHumanNeeded = () => { const c = useContext(Ctx); return !!c.siteKey && c.needed; };

interface Turnstile { render(el: HTMLElement, o: { sitekey: string; theme: string; appearance: string }): string; reset(id: string): void; remove(id: string): void }
const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  return (loading ??= new Promise((resolve, reject) => {
    const w = window as unknown as { turnstile?: Turnstile };
    if (w.turnstile) return resolve(w.turnstile);
    const s = document.createElement("script");
    s.src = SRC; s.async = true;
    s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error("turnstile missing")));
    s.onerror = () => { loading = null; reject(new Error("turnstile blocked")); };
    document.head.appendChild(s);
  }));
}

/** `resetOn`: pass the form's latest result; a token works once, so the widget starts again after each attempt. */
export function HumanCheck({ resetOn, className = "" }: { resetOn?: unknown; className?: string }) {
  const { siteKey, needed } = useContext(Ctx);
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const show = !!siteKey && needed;
  useEffect(() => {
    if (!show || !box.current) return;
    let gone = false;
    load().then((t) => { if (!gone && box.current && !id.current) id.current = t.render(box.current, { sitekey: siteKey!, theme: "dark", appearance: "always" }); }).catch(() => {});
    return () => { gone = true; if (id.current) { (window as unknown as { turnstile?: Turnstile }).turnstile?.remove(id.current); id.current = null; } };
  }, [show, siteKey]);
  useEffect(() => { if (id.current) (window as unknown as { turnstile?: Turnstile }).turnstile?.reset(id.current); }, [resetOn]);
  if (!show) return null;
  return <div ref={box} className={className} aria-label="Human check" />;
}
