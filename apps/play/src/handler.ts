import type { IncomingMessage, ServerResponse } from "node:http";
import type { Readable } from "node:stream";
import { type BundleManifest, SHIM_PATH, fileKey, shimSource } from "@apollo/bundle";
import { securityHeaders } from "./headers";

export interface ResolvedBundle {
  prefix: string;
  crossOriginIsolated: boolean;
}

export interface PlayDeps {
  /** e.g. "play.localhost:4000" - requests for any other host are refused. */
  hostSuffix: string;
  appOrigin: string;
  /** Maps g-<gameId> / v-<versionId> to a stored bundle, or null when nothing is playable there. */
  resolve(kind: "g" | "v", id: string): Promise<ResolvedBundle | null>;
  getManifest(prefix: string): Promise<BundleManifest | null>;
  getObject(key: string, range?: string): Promise<{ body: Readable; contentLength?: number; contentRange?: string } | null>;
}

function parseHost(host: string | undefined, suffix: string): { kind: "g" | "v"; id: string } | null {
  if (!host) return null;
  const h = host.toLowerCase();
  const tail = "." + suffix.toLowerCase();
  if (!h.endsWith(tail)) return null;
  const m = /^(g|v)-([a-z0-9]{8,40})$/.exec(h.slice(0, -tail.length));
  return m ? { kind: m[1] as "g" | "v", id: m[2]! } : null;
}

function pickEncoding(accept: string, available: ("br" | "gz")[]): "br" | "gz" | null {
  const a = accept.toLowerCase();
  if (available.includes("br") && /\bbr\b/.test(a)) return "br";
  if (available.includes("gz") && /\bgzip\b/.test(a)) return "gz";
  return null;
}

export function createPlayHandler(deps: PlayDeps) {
  return async function handle(req: IncomingMessage, res: ServerResponse) {
    let headers = securityHeaders({ appOrigin: deps.appOrigin, crossOriginIsolated: false });
    const send = (status: number, body: string, extra: Record<string, string> = {}) => {
      res.writeHead(status, { ...headers, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...extra });
      res.end(req.method === "HEAD" ? undefined : body);
    };

    try {
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, "Method not allowed", { Allow: "GET, HEAD" });

      const target = parseHost(req.headers.host, deps.hostSuffix);
      if (!target) return send(404, "Not found");

      let path: string;
      try {
        path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
      } catch {
        return send(400, "Bad request");
      }
      if (path.includes("\0") || path.split("/").includes("..")) return send(400, "Bad request");

      const bundle = await deps.resolve(target.kind, target.id);
      if (!bundle) return send(404, "This game isn't available.");
      headers = securityHeaders({ appOrigin: deps.appOrigin, crossOriginIsolated: bundle.crossOriginIsolated });

      if (path === SHIM_PATH) {
        res.writeHead(200, { ...headers, "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" });
        return res.end(req.method === "HEAD" ? undefined : shimSource(deps.appOrigin));
      }

      const manifest = await deps.getManifest(bundle.prefix);
      if (!manifest) return send(404, "This game isn't available.");

      let rel = path.replace(/^\/+/, "");
      if (rel === "") rel = manifest.entry;
      else if (rel.endsWith("/")) rel += "index.html";
      const file = manifest.files[rel];
      if (!file) return send(404, "Not found");

      const isEntry = rel === manifest.entry;
      const range = typeof req.headers.range === "string" ? req.headers.range : undefined;
      const enc = range ? null : pickEncoding(String(req.headers["accept-encoding"] ?? ""), file.enc);
      const obj = await deps.getObject(fileKey(bundle.prefix, rel, enc ?? undefined), enc || file.builtin ? undefined : range);
      if (!obj) return send(404, "Not found");

      const out: Record<string, string> = {
        ...headers,
        "Content-Type": file.type,
        // Version-pinned hosts never change; a game host follows the current build.
        "Cache-Control": isEntry ? "no-cache" : target.kind === "v" ? "public, max-age=31536000, immutable" : "public, max-age=300",
        Vary: "Accept-Encoding",
      };
      const contentEncoding = enc === "br" ? "br" : enc === "gz" ? "gzip" : file.builtin;
      if (contentEncoding) out["Content-Encoding"] = contentEncoding;
      else out["Accept-Ranges"] = "bytes";
      if (obj.contentLength != null) out["Content-Length"] = String(obj.contentLength);
      if (obj.contentRange) out["Content-Range"] = obj.contentRange;

      res.writeHead(obj.contentRange ? 206 : 200, out);
      if (req.method === "HEAD") {
        obj.body.destroy();
        return res.end();
      }
      obj.body.on("error", () => res.destroy());
      obj.body.pipe(res);
    } catch (err) {
      console.error("[play]", err);
      if (!res.headersSent) send(500, "Something went wrong.");
      else res.destroy();
    }
  };
}
