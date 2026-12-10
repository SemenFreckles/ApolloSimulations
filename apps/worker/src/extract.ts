import yauzl from "yauzl";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { BundleError, type BundlePlan, type RawEntry } from "@apollo/bundle";

function open(file: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) =>
    yauzl.open(file, { lazyEntries: true, autoClose: false }, (err, zip) =>
      err ? reject(new BundleError("UNSUPPORTED_FORMAT", "We couldn't read that zip file. It may be corrupted - try zipping it again.")) : resolve(zip),
    ),
  );
}

function asBundleError(err: Error): Error {
  if (/invalid relative path|absolute path/i.test(err.message)) {
    return new BundleError("UNSAFE_PATH", "The archive contains a file path that points outside the bundle.");
  }
  return new BundleError("UNSUPPORTED_FORMAT", "We couldn't read that zip file. It may be corrupted - try zipping it again.");
}

function walk(zip: yauzl.ZipFile, onEntry: (entry: yauzl.Entry) => Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    zip.on("error", (err) => reject(asBundleError(err)));
    zip.on("end", resolve);
    zip.on("entry", (entry: yauzl.Entry) => {
      onEntry(entry).then(() => zip.readEntry(), reject);
    });
    zip.readEntry();
  });
}

/** Lists a zip's contents without extracting anything. */
export async function listZip(file: string, maxEntries = 20_000): Promise<RawEntry[]> {
  const zip = await open(file);
  try {
    if (zip.entryCount > maxEntries) throw new BundleError("TOO_MANY_FILES", "That archive has far too many files to be a game bundle.");
    const entries: RawEntry[] = [];
    await walk(zip, async (e) => void entries.push({ path: e.fileName, size: e.uncompressedSize }));
    return entries;
  } finally {
    zip.close();
  }
}

/**
 * Extracts only the planned files. yauzl enforces each entry's declared size while inflating,
 * and planBundle has already capped the declared total, so a zip bomb cannot fill the disk.
 */
export async function extractZip(file: string, plan: BundlePlan, destDir: string): Promise<void> {
  const wanted = new Map(plan.files.map((f) => [f.source, f.path]));
  const root = path.resolve(destDir);
  const zip = await open(file);
  try {
    await walk(zip, async (entry) => {
      const rel = wanted.get(entry.fileName);
      if (!rel) return;
      const dest = path.resolve(root, rel);
      if (!dest.startsWith(root + path.sep)) throw new BundleError("UNSAFE_PATH", "The archive contains a file path that points outside the bundle.");
      await mkdir(path.dirname(dest), { recursive: true });
      const stream = await new Promise<NodeJS.ReadableStream>((resolve, reject) =>
        zip.openReadStream(entry, (err, s) => (err ? reject(asBundleError(err)) : resolve(s))),
      );
      await pipeline(stream, createWriteStream(dest)).catch((err) => {
        throw asBundleError(err);
      });
    });
  } finally {
    zip.close();
  }
}
