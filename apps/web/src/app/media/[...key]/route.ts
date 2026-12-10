import { Readable } from "node:stream";
import { getObject } from "@apollo/infra";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

/** Serves platform-generated and validated images (thumbnails, covers, avatars). Put a CDN in front in production. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const type = TYPES[key.at(-1)?.split(".").pop() ?? ""];
  if (!type || key.some((s) => s === ".." || s === "")) return new Response("Not found", { status: 404 });
  const obj = await getObject(`media/${key.join("/")}`);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(obj.body) as ReadableStream, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
