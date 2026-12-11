import { simGenre } from "@apollo/config";
import { mediaUrl } from "@/lib/format";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A prompt's cover: the uploaded image, or a typographic title card drawn from its title,
 * genre and setting. The card is pure CSS, so it is identical wherever it appears.
 */
export function PromptCover({ title, genre, era, place, coverKey, className = "aspect-[16/10]", rounded = "rounded-2xl", eager = false }: {
  title: string; genre: string; era?: string; place?: string; coverKey?: string | null; className?: string; rounded?: string;
  /** For the one cover at the top of a page. Every other cover loads as it nears the screen. */
  eager?: boolean;
}) {
  const src = mediaUrl(coverKey);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className={`${className} ${rounded} w-full object-cover`} />;
  }
  const g = simGenre(genre);
  const h = hash(title || "untitled");
  const angle = 115 + (h % 90);
  const spot = { x: 15 + ((h >> 8) % 70), y: 10 + ((h >> 16) % 50) };
  const setting = [era, place].filter(Boolean).join(" · ");
  return (
    <div
      className={`${className} ${rounded} relative isolate w-full overflow-hidden`}
      style={{ containerType: "inline-size", background: `radial-gradient(circle at ${spot.x}% ${spot.y}%, ${g.to}55, transparent 55%), linear-gradient(${angle}deg, ${g.from}, #0a0a12 78%)` }}
      aria-hidden
    >
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 4px)" }} />
      <div className="absolute inset-0 flex flex-col justify-between" style={{ padding: "6cqw" }}>
        <span className="font-medium uppercase" style={{ fontSize: "clamp(8px, 2.6cqw, 14px)", letterSpacing: "0.3em", color: g.to }}>{g.label}</span>
        <div>
          <p className="line-clamp-3 font-semibold text-white" style={{ fontSize: `clamp(15px, ${title.length > 40 ? 6.4 : title.length > 22 ? 8 : 10}cqw, 76px)`, lineHeight: 1.02, letterSpacing: "-0.03em", textWrap: "balance" }}>
            {title || "Untitled world"}
          </p>
          {setting && <p className="mt-[2.5cqw] truncate text-white/60" style={{ fontSize: "clamp(9px, 3cqw, 16px)" }}>{setting}</p>}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-px" style={{ background: `linear-gradient(90deg, ${g.to}, transparent)` }} />
    </div>
  );
}
