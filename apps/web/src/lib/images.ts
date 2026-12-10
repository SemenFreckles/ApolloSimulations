import { randomBytes } from "node:crypto";
import { LIMITS } from "@apollo/config";
import { putObject } from "@apollo/infra";

function sniffImage(b: Buffer): { ext: string; mime: string } | null {
  if (b.length > 8 && b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return { ext: "png", mime: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (b.toString("latin1", 0, 3) === "GIF") return { ext: "gif", mime: "image/gif" };
  return null;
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
  const key = `media/${folder}/${randomBytes(12).toString("hex")}.${type.ext}`;
  await putObject(key, buf, type.mime);
  return key;
}
