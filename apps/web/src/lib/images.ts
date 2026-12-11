import { randomBytes } from "node:crypto";
import { LIMITS } from "@apollo/config";
import { putObject } from "@apollo/infra";
import sharp from "sharp";

function sniffImage(b: Buffer): { ext: string; mime: string } | null {
  if (b.length > 8 && b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return { ext: "png", mime: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (b.toString("latin1", 0, 3) === "GIF") return { ext: "gif", mime: "image/gif" };
  return null;
}

/** The largest size each kind of image is ever shown at (with room for sharp screens). */
const MAX_SIZE: [prefix: string, width: number, height: number][] = [["avatars", 512, 512], ["banners", 2400, 1200], ["prompt-covers", 1920, 1440], ["covers", 1920, 1440]];

/**
 * Makes an upload fit for the web: turned the right way up, shrunk to the largest size it is
 * shown at, saved as WebP, and with everything else in the file (camera, date, location) left
 * behind. If the image cannot be processed it is refused, never stored as it came.
 */
export async function optimiseImage(buf: Buffer, folder: string, animated = false): Promise<Buffer> {
  const [, width, height] = MAX_SIZE.find(([p]) => folder.startsWith(p)) ?? ["", 1920, 1440];
  return sharp(buf, { animated, limitInputPixels: 50_000_000 }).rotate().resize({ width, height, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
}

/**
 * Stores a user-supplied image (cover, avatar, banner). The type is taken from the file's
 * magic bytes, never from its name or declared MIME type, so SVG/HTML can't be smuggled in.
 */
export async function storeImage(file: FormDataEntryValue | null, folder: string): Promise<string | null | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > LIMITS.maxImageBytes) return { error: "Images can be up to 5 MB." };
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniffImage(buf);
  if (!type) return { error: "Use a PNG, JPEG, WebP or GIF image." };
  let out: Buffer;
  try { out = await optimiseImage(buf, folder, type.ext === "gif" || type.ext === "webp"); } catch { return { error: "That image could not be read. Try saving it again as a PNG or JPEG." }; }
  const key = `media/${folder}/${randomBytes(12).toString("hex")}.webp`;
  await putObject(key, out, "image/webp");
  return key;
}
