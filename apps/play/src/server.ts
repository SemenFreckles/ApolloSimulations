import "./sentry";
import { createServer } from "node:http";
import { env, flagDefault } from "@apollo/config";
import { prisma } from "@apollo/db";
import { getObject, getObjectBuffer } from "@apollo/infra";
import { type BundleManifest, manifestKey } from "@apollo/bundle";
import { createPlayHandler, type ResolvedBundle } from "./handler";

/** Tiny TTL cache so a game's many asset requests don't each hit the database. */
function cached<T>(ttlMs: number, max: number, load: (key: string) => Promise<T>) {
  const store = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string) => {
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    if (store.size >= max) store.delete(store.keys().next().value!);
    const value = load(key).catch((err) => {
      store.delete(key);
      throw err;
    });
    store.set(key, { at: Date.now(), value });
    return value;
  };
}

/**
 * Game uploads are hidden for launch (FEATURE_GAME_UPLOADS). With the flag off, bundles are
 * served only while some account holds a per-user override, so an admin can still test.
 */
const gamesServed = cached<boolean>(30_000, 1, async () =>
  flagDefault("GAME_UPLOADS") || (await prisma.userFlag.count({ where: { flag: "GAME_UPLOADS", enabled: true } })) > 0);

const resolveBundle = cached<ResolvedBundle | null>(5_000, 5_000, async (key) => {
  if (!(await gamesServed("all"))) return null;
  const [kind, id] = key.split(":") as ["g" | "v", string];
  if (kind === "g") {
    const game = await prisma.game.findUnique({ where: { id }, include: { currentVersion: true, owner: { select: { status: true } } } });
    const v = game?.currentVersion;
    if (!game || game.status !== "LIVE" || game.owner.status !== "ACTIVE" || !v?.bundlePrefix) return null;
    return { prefix: v.bundlePrefix, crossOriginIsolated: v.needsCrossOriginIsolation };
  }
  const v = await prisma.gameVersion.findUnique({ where: { id }, include: { game: { select: { status: true } } } });
  if (!v?.bundlePrefix || v.status === "FAILED" || v.game.status === "UNPUBLISHED") return null;
  return { prefix: v.bundlePrefix, crossOriginIsolated: v.needsCrossOriginIsolation };
});

const loadManifest = cached<BundleManifest | null>(60_000, 500, async (prefix) => {
  const buf = await getObjectBuffer(manifestKey(prefix));
  return buf ? (JSON.parse(buf.toString("utf8")) as BundleManifest) : null;
});

const handler = createPlayHandler({
  hostSuffix: env().PLAY_HOST_SUFFIX,
  appOrigin: new URL(env().APP_URL).origin,
  resolve: (kind, id) => resolveBundle(`${kind}:${id}`),
  getManifest: loadManifest,
  getObject,
});

createServer(handler).listen(env().PLAY_PORT, () => {
  console.log(`[play] serving games on ${env().PLAY_PROTOCOL}://g-<gameId>.${env().PLAY_HOST_SUFFIX}`);
});
