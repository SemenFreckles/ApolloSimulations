"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface Slide { id: string; slug: string; title: string; logline: string; by: string; likes: string; label?: string; cover: React.ReactNode }

/** The hero of the home page. Swipe, use the dots, or let it advance; it pauses on hover and focus and respects reduced motion. */
export function FeaturedCarousel({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const paused = useRef(false);

  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: el.clientWidth * i, behavior: "smooth" });
  };
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setAt(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (slides.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!paused.current && !document.hidden) go((at + 1) % slides.length); }, 7000);
    return () => clearInterval(t);
  }, [at, slides.length]);

  return (
    <section aria-roledescription="carousel" aria-label="Featured worlds" className="mt-8" onMouseEnter={() => (paused.current = true)} onMouseLeave={() => (paused.current = false)} onFocus={() => (paused.current = true)} onBlur={() => (paused.current = false)}>
      <div ref={track} className="flex snap-x snap-mandatory overflow-x-auto rounded-3xl border border-line bg-panel [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((s, i) => (
          <Link key={s.id} href={`/s/${s.slug}`} aria-label={`${s.title}, featured ${i + 1} of ${slides.length}`} className="group grid w-full shrink-0 snap-start md:grid-cols-[1.25fr_1fr]">
            {s.cover}
            <div className="flex flex-col justify-center p-6 sm:p-8">
              <span className="badge w-fit text-sun">{s.label ?? "Featured"}</span>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance group-hover:text-sun">{s.title}</h2>
              <p className="mt-2 line-clamp-4 text-dim">{s.logline}</p>
              <p className="mt-4 text-sm text-dim">by @{s.by} · {s.likes}</p>
              <span className="btn btn-primary mt-6 w-fit">Read the prompt</span>
            </div>
          </Link>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="mt-3 flex justify-center gap-1">
          {slides.map((s, i) => (
            <button key={s.id} type="button" aria-label={`Show featured world ${i + 1}: ${s.title}`} aria-current={i === at} onClick={() => go(i)} className="grid h-6 w-6 cursor-pointer place-items-center">
              <span className={`h-1.5 rounded-full transition-all ${i === at ? "w-5 bg-sun" : "w-1.5 bg-line"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
