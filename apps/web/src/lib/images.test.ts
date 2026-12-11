import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { optimiseImage } from "./images";

describe("uploaded images", () => {
  it("are shrunk, saved as WebP and stripped of hidden data", async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#884422" } })
      .withExif({ IFD0: { Copyright: "secret-owner" }, IFD3: { GPSLatitudeRef: "N" } }).jpeg().toBuffer();
    expect((await sharp(big).metadata()).exif).toBeTruthy();
    const out = await optimiseImage(big, "prompt-covers");
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1920);
    expect(meta.height).toBe(1440);
    expect(meta.exif).toBeUndefined();
    expect(out.includes("secret-owner")).toBe(false);
    expect(out.length).toBeLessThan(big.length);
  });
  it("keeps avatars small and never enlarges", async () => {
    const photo = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#224488" } }).png().toBuffer();
    const meta = await sharp(await optimiseImage(photo, "avatars/abc")).metadata();
    expect([meta.width, meta.height]).toEqual([512, 384]);
    const tiny = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#fff" } }).png().toBuffer();
    expect((await sharp(await optimiseImage(tiny, "avatars/abc")).metadata()).width).toBe(64);
  });
  it("refuses a file that is not really an image", async () => {
    await expect(optimiseImage(Buffer.from("\x89PNG not an image at all"), "covers/x")).rejects.toThrow();
  });
});
