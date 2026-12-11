import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND, BRAND_TAGLINE } from "@apollo/config";

/** Link-preview images (Open Graph), 1200×630. All wording comes from the brand config. */
export const OG_SIZE = { width: 1200, height: 630 };

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 600; style: "normal" }[]> | null = null;
const loadFonts = () =>
  (fonts ??= Promise.all(
    ([["Geist-Regular.ttf", 400], ["Geist-SemiBold.ttf", 600]] as const).map(async ([file, weight]) => ({
      name: "Geist", weight, style: "normal" as const, data: await readFile(join(process.cwd(), "src/assets/fonts", file)),
    })),
  ));

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s);

export interface Card { kicker?: string; title: string; text?: string; footer?: string }

/** The site's generic card: used for the home page and for anything that must not be previewed. */
export const DEFAULT_CARD: Card = { title: BRAND.name, text: BRAND_TAGLINE };

export async function ogImage(card: Card, cacheSeconds = 3600): Promise<ImageResponse> {
  const title = clip(card.title, 90);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", color: "#f4f4f8", fontFamily: "Geist", backgroundColor: "#07070c", backgroundImage: "radial-gradient(900px 500px at 85% -10%, rgba(255,184,77,0.28), transparent), radial-gradient(700px 500px at 0% 110%, rgba(120,110,255,0.25), transparent)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 28 }}>
          <div style={{ display: "flex", alignItems: "center", fontWeight: 600, letterSpacing: 1 }}>
            <div style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#ffb84d", marginRight: 16 }} />
            {BRAND.name}
          </div>
          {card.kicker ? <div style={{ display: "flex", color: "#ffb84d", fontSize: 24, textTransform: "uppercase", letterSpacing: 3 }}>{clip(card.kicker, 40)}</div> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: title.length > 48 ? 60 : 78, fontWeight: 600, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
          {card.text ? <div style={{ display: "flex", marginTop: 26, fontSize: 32, lineHeight: 1.35, color: "#b9b9c9" }}>{clip(card.text, 170)}</div> : null}
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#b9b9c9" }}>{card.footer ? clip(card.footer, 80) : " "}</div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts(), headers: { "cache-control": `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` } },
  );
}
