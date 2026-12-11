/** Shown on every published prompt. Hover, focus or tap to see the SHA-256 of its content. */
export function OriginalBadge({ publishedAt, hash }: { publishedAt: Date; hash: string }) {
  const date = publishedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <span tabIndex={0} className="group relative inline-flex cursor-help items-center gap-1.5 rounded-full border border-ok/40 bg-ok/10 px-3 py-1 text-xs font-medium text-ok outline-none focus-visible:ring-2 focus-visible:ring-ok/60" aria-describedby="content-hash">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2.2 2.2L15.2 10" /></svg>
      Original, unedited · published {date}
      <span id="content-hash" role="tooltip" className="card pointer-events-none absolute left-0 top-full z-20 mt-2 hidden w-[min(86vw,22rem)] p-3 text-left font-normal text-dim shadow-2xl shadow-black/60 group-hover:block group-focus:block">
        <span className="block text-[11px] uppercase tracking-wider">SHA-256 of this prompt at publication</span>
        <code className="mt-1 block break-all text-xs text-ink">{hash}</code>
        <span className="mt-2 block text-xs">Published prompts cannot be edited by anyone. This fingerprint was taken from the title, logline, prompt, genre, tags, setting, rating and creator when it was published.</span>
      </span>
    </span>
  );
}
