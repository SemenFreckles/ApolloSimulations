import { mkdtemp, mkdir, open, readFile, rm, stat, writeFile, copyFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";
import { LIMITS, versionOrigin } from "@apollo/config";
import { prisma, publishIfReady } from "@apollo/db";
import { downloadToFile, putFile, putObject } from "@apollo/infra";
import {
  BundleError,
  type BundleManifest,
  type EngineSample,
  type Finding,
  builtinEncoding,
  detectEngine,
  extensionOf,
  fileKey,
  fileTypeFor,
  injectShim,
  manifestKey,
  planBundle,
  scanText,
  sniffExecutable,
  validateUpload,
} from "@apollo/bundle";
import { extractZip, listZip } from "./extract";
import { bootAndCapture } from "./capture";

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const TEXT_SCAN_EXTS = new Set(["html", "htm", "js", "mjs", "json"]);
const MAX_SCAN_BYTES = 8 * 1024 * 1024;
const MAX_COMPRESS_BYTES = 64 * 1024 * 1024;

interface LocalFile {
  path: string;
  abs: string;
  size: number;
}

async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]!);
    }),
  );
}

/** Runs the whole pipeline for one uploaded build. Throws only on unexpected (retryable) errors. */
export async function processVersion(versionId: string): Promise<void> {
  const version = await prisma.gameVersion.findUnique({ where: { id: versionId }, include: { game: true } });
  if (!version) return;
  const game = version.game;

  const logs: { t: string; level: "info" | "warn" | "error"; msg: string }[] = [];
  const log = (msg: string, level: "info" | "warn" | "error" = "info") => {
    logs.push({ t: new Date().toISOString(), level, msg });
    console.log(`[worker] ${versionId} ${level}: ${msg}`);
  };
  const save = (data: Parameters<typeof prisma.gameVersion.update>[0]["data"] = {}) =>
    prisma.gameVersion.update({ where: { id: versionId }, data: { ...data, logs } });

  const tmp = await mkdtemp(path.join(os.tmpdir(), "apollo-"));
  try {
    // ── Validate ────────────────────────────────────────────────
    await save({ status: "VALIDATING", errorMessage: null });
    const uploadPath = path.join(tmp, "upload");
    if (!(await downloadToFile(version.uploadKey, uploadPath))) throw new BundleError("EMPTY", "The upload didn't arrive. Please try again.");
    const uploadSize = (await stat(uploadPath)).size;
    const kind = validateUpload(version.sourceName, uploadSize, { ...LIMITS });
    log(`Received ${version.sourceName} (${uploadSize} bytes)`);

    const dir = path.join(tmp, "bundle");
    await mkdir(dir);
    let files: LocalFile[];
    let entry = "index.html";
    if (kind === "html") {
      await copyFile(uploadPath, path.join(dir, "index.html"));
      files = [{ path: "index.html", abs: path.join(dir, "index.html"), size: uploadSize }];
    } else {
      const plan = planBundle(await listZip(uploadPath), { ...LIMITS });
      entry = plan.entry;
      if (plan.root) log(`Found index.html inside "${plan.root}"`);
      for (const s of plan.stripped) log(`Removed ${s.path} (${s.reason})`, "warn");
      await extractZip(uploadPath, plan, dir);
      files = plan.files.map((f) => ({ path: f.path, abs: path.join(dir, f.path), size: f.size }));
    }
    log(`Bundle has ${files.length} file${files.length === 1 ? "" : "s"}`);

    // ── Scan ────────────────────────────────────────────────────
    const findings: Finding[] = [];
    const samples: EngineSample[] = [];
    for (const f of files) {
      const ext = extensionOf(f.path);
      const fh = await open(f.abs, "r");
      const head = Buffer.alloc(4);
      await fh.read(head, 0, 4, 0);
      await fh.close();
      const exe = sniffExecutable(head);
      if (exe && !(exe === "shell script" && ["js", "mjs", "txt"].includes(ext))) {
        throw new BundleError("EXECUTABLE", `"${f.path}" is a ${exe}, not a web file. APOLLO only hosts web builds.`);
      }
      if (TEXT_SCAN_EXTS.has(ext) && !builtinEncoding(f.path) && f.size <= MAX_SCAN_BYTES) {
        const text = await readFile(f.abs, "utf8");
        findings.push(...scanText(f.path, text));
        samples.push({ path: f.path, text: text.slice(0, 2 * 1024 * 1024) });
      } else {
        samples.push({ path: f.path });
      }
    }
    for (const f of findings.filter((x) => x.severity === "warn")) log(f.message, "warn");
    const blocked = findings.filter((x) => x.severity === "block");
    if (blocked.length) {
      blocked.forEach((f) => log(f.message, "error"));
      throw new BundleError("MALICIOUS", "This upload was blocked by our safety scan. If you think that's a mistake, contact support and we'll take a look.");
    }

    // ── Process ─────────────────────────────────────────────────
    await save({ status: "PROCESSING" });
    const info = detectEngine(samples);
    log(`Engine: ${info.engine}${info.needsCrossOriginIsolation ? " (needs cross-origin isolation)" : ""}`);

    const entryFile = files.find((f) => f.path === entry)!;
    const html = injectShim(await readFile(entryFile.abs, "utf8"));
    await writeFile(entryFile.abs, html);
    entryFile.size = Buffer.byteLength(html);

    const prefix = `bundles/${game.id}/${versionId}`;
    const manifest: BundleManifest = { entry, files: {} };
    let totalBytes = 0;
    let savedBytes = 0;
    await pool(files, 6, async (f) => {
      const type = fileTypeFor(f.path)!;
      const builtin = builtinEncoding(f.path) ?? undefined;
      const enc: ("br" | "gz")[] = [];
      await putFile(fileKey(prefix, f.path), f.abs, f.size, type.mime);
      if (type.compressible && !builtin && f.size >= 1024 && f.size <= MAX_COMPRESS_BYTES) {
        const raw = await readFile(f.abs);
        const quality = f.size > 4 * 1024 * 1024 ? 5 : 9;
        const br = await brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: quality, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
        const gz = await gzip(raw, { level: 9 });
        if (br.length < raw.length * 0.95) {
          await putObject(fileKey(prefix, f.path, "br"), br, type.mime);
          enc.push("br");
          savedBytes += raw.length - br.length;
        }
        if (gz.length < raw.length * 0.95) {
          await putObject(fileKey(prefix, f.path, "gz"), gz, type.mime);
          enc.push("gz");
        }
      }
      manifest.files[f.path] = { size: f.size, type: type.mime, enc, ...(builtin ? { builtin } : {}) };
      totalBytes += f.size;
    });
    await putObject(manifestKey(prefix), JSON.stringify(manifest), "application/json");
    log(`Stored ${files.length} files (${totalBytes} bytes, Brotli saves ${savedBytes} bytes)`);

    await save({
      bundlePrefix: prefix,
      entryPath: entry,
      fileCount: files.length,
      sizeBytes: BigInt(totalBytes),
      engine: info.engine,
      needsCrossOriginIsolation: info.needsCrossOriginIsolation,
    });

    // ── Boot check + thumbnail ──────────────────────────────────
    const boot = await bootAndCapture(versionOrigin(versionId) + "/", game.orientation === "PORTRAIT");
    for (const e of boot.errors) log(e, "warn");
    if (!boot.ok) throw new BundleError("NO_INDEX", boot.failure ?? "Your game failed to start.");
    let thumbnailKey: string | undefined;
    if (boot.screenshot) {
      thumbnailKey = `media/games/${game.id}/${versionId}/thumb.jpg`;
      await putObject(thumbnailKey, boot.screenshot, "image/jpeg");
      log("Game booted in a headless browser; thumbnail captured");
    }

    // ── Ready ───────────────────────────────────────────────────
    log("Ready");
    await save({ status: "READY", thumbnailKey });
    const fresh = await prisma.game.findUnique({ where: { id: game.id }, select: { status: true } });
    await prisma.game.update({
      where: { id: game.id },
      data: { currentVersionId: versionId, ...(fresh?.status === "UNPUBLISHED" ? {} : { status: "LIVE" }) },
    });
    await publishIfReady(game.id);
  } catch (err) {
    if (!(err instanceof BundleError)) throw err;
    log(`${err.code}: ${err.message}`, "error");
    await markFailed(versionId, err.message, logs);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

export async function markFailed(versionId: string, message: string, logs?: unknown[]) {
  const v = await prisma.gameVersion.update({
    where: { id: versionId },
    data: { status: "FAILED", errorMessage: message, ...(logs ? { logs: logs as object[] } : {}) },
    include: { game: true },
  });
  // A failed re-upload must not take down a build that is already live.
  if (!v.game.currentVersionId) await prisma.game.update({ where: { id: v.gameId }, data: { status: "FAILED" } });
}
