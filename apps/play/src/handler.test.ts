import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BundleManifest } from "@apollo/bundle";
import { createPlayHandler } from "./handler";

const APP = "https://apollo.gg";
const SUFFIX = "apollo-play.net";
const GAME = "g-abc12345";
const ISOLATED = "g-threads123";

const objects: Record<string, string> = {
  "b/1/files/index.html": "<html><head></head><body>game</body></html>",
  "b/1/br/index.html": "BROTLI",
  "b/1/gz/index.html": "GZIP",
  "b/1/files/Build/game.wasm": "\0asm",
  "b/1/files/js/main.js": "console.log(1)",
};
const manifest: BundleManifest = {
  entry: "index.html",
  files: {
    "index.html": { size: 43, type: "text/html; charset=utf-8", enc: ["br", "gz"] },
    "Build/game.wasm": { size: 4, type: "application/wasm", enc: [] },
    "js/main.js": { size: 14, type: "text/javascript; charset=utf-8", enc: [] },
  },
};

let server: Server;
let port: number;

beforeAll(async () => {
  const handler = createPlayHandler({
    hostSuffix: SUFFIX,
    appOrigin: APP,
    resolve: async (kind, id) => {
      if (kind === "g" && id === "abc12345") return { prefix: "b/1", crossOriginIsolated: false };
      if (kind === "g" && id === "threads123") return { prefix: "b/1", crossOriginIsolated: true };
      if (kind === "v" && id === "ver12345") return { prefix: "b/1", crossOriginIsolated: false };
      return null;
    },
    getManifest: async (prefix) => (prefix === "b/1" ? manifest : null),
    getObject: async (key) => (key in objects ? { body: Readable.from([Buffer.from(objects[key]!)]), contentLength: objects[key]!.length } : null),
  });
  server = createServer(handler);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => server.close());

function get(sub: string | null, path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers: { Host: sub ? `${sub}.${SUFFIX}` : "apollo.gg", ...headers } }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

const csp = (h: IncomingHttpHeaders) =>
  Object.fromEntries(String(h["content-security-policy"]).split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1).join(" ")]));

describe("game domain: security headers", () => {
  it("sends a strict CSP that blocks network access to other domains", async () => {
    const res = await get(GAME, "/");
    expect(res.status).toBe(200);
    const p = csp(res.headers);
    expect(p["default-src"]).toBe("'self' data: blob:");
    expect(p["connect-src"]).toBe("'self' data: blob:");
    expect(p["form-action"]).toBe("'none'");
    expect(p["frame-src"]).toBe("'none'");
    expect(p["object-src"]).toBe("'none'");
    expect(p["base-uri"]).toBe("'self'");
    for (const [name, value] of Object.entries(p)) {
      if (name === "frame-ancestors") continue;
      expect(value, name).not.toMatch(/https?:|\*/);
    }
  });

  it("only lets the APOLLO app frame a game", async () => {
    expect(csp((await get(GAME, "/")).headers)["frame-ancestors"]).toBe(APP);
  });

  it("sandboxes the document without top-navigation, popups or forms", async () => {
    const sandbox = csp((await get(GAME, "/")).headers)["sandbox"]!;
    expect(sandbox.split(" ").sort()).toEqual(["allow-pointer-lock", "allow-same-origin", "allow-scripts"]);
  });

  it("sets nosniff, no-referrer and a restrictive permissions policy", async () => {
    const { headers } = await get(GAME, "/js/main.js");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  });

  it("is cookieless and sends no CORS grants", async () => {
    for (const path of ["/", "/js/main.js", "/missing.js"]) {
      const { headers } = await get(GAME, path, { Cookie: "session=abc", Origin: "https://evil.example" });
      expect(headers["set-cookie"]).toBeUndefined();
      expect(headers["access-control-allow-origin"]).toBeUndefined();
      expect(headers["access-control-allow-credentials"]).toBeUndefined();
    }
  });

  it("keeps the security headers on error responses", async () => {
    for (const res of [await get(GAME, "/nope.js"), await get("g-doesnotexist", "/"), await get(GAME, "/", {}, "POST")]) {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
    }
  });

  it("sends COOP/COEP only for builds that need SharedArrayBuffer", async () => {
    const plain = await get(GAME, "/");
    expect(plain.headers["cross-origin-opener-policy"]).toBeUndefined();
    expect(plain.headers["cross-origin-embedder-policy"]).toBeUndefined();
    const isolated = await get(ISOLATED, "/");
    expect(isolated.headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(isolated.headers["cross-origin-embedder-policy"]).toBe("require-corp");
  });
});

describe("game domain: serving", () => {
  it("serves wasm as application/wasm", async () => {
    expect((await get(GAME, "/Build/game.wasm")).headers["content-type"]).toBe("application/wasm");
  });

  it("negotiates pre-compressed variants", async () => {
    const br = await get(GAME, "/", { "Accept-Encoding": "gzip, deflate, br" });
    expect(br.headers["content-encoding"]).toBe("br");
    expect(br.body).toBe("BROTLI");
    const gz = await get(GAME, "/", { "Accept-Encoding": "gzip" });
    expect(gz.headers["content-encoding"]).toBe("gzip");
    const none = await get(GAME, "/");
    expect(none.headers["content-encoding"]).toBeUndefined();
    expect(none.headers["vary"]).toBe("Accept-Encoding");
  });

  it("refuses hosts outside the play domain and unknown games", async () => {
    expect((await get(null, "/")).status).toBe(404);
    expect((await get("www", "/")).status).toBe(404);
    expect((await get("g-doesnotexist", "/")).status).toBe(404);
    expect((await get("G-ABC12345", "/")).status).toBe(200); // hostnames are case-insensitive
  });

  it("rejects non-GET methods and path traversal", async () => {
    expect((await get(GAME, "/", {}, "POST")).status).toBe(405);
    expect((await get(GAME, "/", {}, "DELETE")).status).toBe(405);
    expect((await get(GAME, "/%2e%2e/%2e%2e/etc/passwd")).status).toBe(400);
    expect((await get(GAME, "/..%2f..%2fb/2/files/index.html")).status).not.toBe(200);
  });

  it("serves the player shim bound to the app origin", async () => {
    const res = await get(GAME, "/__apollo/shim.js");
    expect(res.headers["content-type"]).toContain("text/javascript");
    expect(res.body).toContain(`var APP="${APP}"`);
    expect(res.body).toContain("e.origin!==APP");
  });

  it("caches version-pinned assets immutably but never the entry document", async () => {
    expect((await get("v-ver12345", "/js/main.js")).headers["cache-control"]).toContain("immutable");
    expect((await get("v-ver12345", "/")).headers["cache-control"]).toBe("no-cache");
  });
});
