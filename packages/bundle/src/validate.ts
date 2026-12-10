import { BLOCKED_EXTENSIONS, extensionOf, fileTypeFor } from "./mime";

export interface BundleLimits {
  maxFiles: number;
  maxBundleBytes: number;
  maxUploadBytes: number;
}

export const DEFAULT_LIMITS: BundleLimits = {
  maxFiles: 2000,
  maxBundleBytes: 500 * 1024 * 1024,
  maxUploadBytes: 500 * 1024 * 1024,
};

export type ValidationCode =
  | "UNSUPPORTED_FORMAT"
  | "EMPTY"
  | "TOO_LARGE"
  | "TOO_MANY_FILES"
  | "UNSAFE_PATH"
  | "EXECUTABLE"
  | "NO_INDEX"
  | "MALICIOUS";

export class BundleError extends Error {
  constructor(public code: ValidationCode, message: string) {
    super(message);
    this.name = "BundleError";
  }
}

const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;

/** Checks the raw upload before any bytes are accepted. */
export function validateUpload(filename: string, size: number, limits = DEFAULT_LIMITS): "html" | "zip" {
  const ext = extensionOf(filename);
  if (ext !== "html" && ext !== "htm" && ext !== "zip") {
    throw new BundleError("UNSUPPORTED_FORMAT", "Upload a single .html file or a .zip that contains an index.html.");
  }
  if (!Number.isFinite(size) || size <= 0) throw new BundleError("EMPTY", "That file is empty.");
  if (size > limits.maxUploadBytes) {
    throw new BundleError("TOO_LARGE", `Games can be up to ${mb(limits.maxUploadBytes)}. This file is ${mb(size)}.`);
  }
  return ext === "zip" ? "zip" : "html";
}

export interface RawEntry {
  /** Path exactly as stored in the archive. */
  path: string;
  /** Uncompressed size in bytes. */
  size: number;
}

export interface PlannedFile {
  /** Path inside the archive. */
  source: string;
  /** Path the file is served at, relative to the bundle root. */
  path: string;
  size: number;
}

export interface BundlePlan {
  /** Folder inside the archive that holds index.html ("" when it is at the root). */
  root: string;
  /** Served path of the entry point. */
  entry: string;
  files: PlannedFile[];
  stripped: { path: string; reason: string }[];
  totalBytes: number;
}

const JUNK = /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i;

function normalize(raw: string): string {
  const p = raw.replace(/\\/g, "/");
  if (p.startsWith("/") || /^[a-zA-Z]:/.test(p) || p.includes("\0")) {
    throw new BundleError("UNSAFE_PATH", `The archive contains an unsafe file path ("${raw}").`);
  }
  if (p.split("/").some((seg) => seg === "..")) {
    throw new BundleError("UNSAFE_PATH", `The archive contains a path that escapes the bundle ("${raw}").`);
  }
  return p.replace(/^(\.\/)+/, "");
}

/**
 * Decides, from an archive listing alone, what a bundle will contain: where index.html lives,
 * which files are kept, which are stripped, and whether the upload must be rejected.
 */
export function planBundle(entries: RawEntry[], limits = DEFAULT_LIMITS): BundlePlan {
  const stripped: BundlePlan["stripped"] = [];
  const candidates: { source: string; path: string; size: number }[] = [];

  for (const e of entries) {
    const path = normalize(e.path);
    if (!path || path.endsWith("/")) continue; // directory entry
    if (JUNK.test(path)) {
      stripped.push({ path, reason: "system file" });
      continue;
    }
    const ext = extensionOf(path);
    if (BLOCKED_EXTENSIONS.has(ext)) {
      throw new BundleError(
        "EXECUTABLE",
        `"${path}" is an executable or server-side file. APOLLO only hosts web builds - export your game for HTML5/WebGL and upload that instead.`,
      );
    }
    candidates.push({ source: e.path, path, size: e.size });
  }

  if (candidates.length === 0) throw new BundleError("EMPTY", "That archive doesn't contain any files.");

  // index.html at the root, or exactly one folder deep.
  const isIndex = (p: string) => /^index\.html?$/i.test(p);
  let root = "";
  if (!candidates.some((c) => isIndex(c.path))) {
    const nested = candidates.filter((c) => {
      const parts = c.path.split("/");
      return parts.length === 2 && isIndex(parts[1]!);
    });
    if (nested.length === 0) {
      throw new BundleError(
        "NO_INDEX",
        "We couldn't find an index.html in your upload. Make sure index.html is at the top level of the zip (or inside a single folder) and try again.",
      );
    }
    if (nested.length > 1) {
      throw new BundleError(
        "NO_INDEX",
        "Your zip has more than one folder with an index.html, so we can't tell which one is the game. Zip just the game's folder and try again.",
      );
    }
    root = nested[0]!.path.split("/")[0]! + "/";
  }

  const files: PlannedFile[] = [];
  let entry = "index.html";
  let totalBytes = 0;
  for (const c of candidates) {
    if (root && !c.path.startsWith(root)) {
      stripped.push({ path: c.path, reason: "outside the game folder" });
      continue;
    }
    const path = c.path.slice(root.length);
    if (path.split("/").some((seg) => seg.startsWith("."))) {
      stripped.push({ path: c.path, reason: "hidden file" });
      continue;
    }
    if (!fileTypeFor(path)) {
      stripped.push({ path: c.path, reason: "file type not allowed" });
      continue;
    }
    if (isIndex(path)) entry = path;
    files.push({ source: c.source, path, size: c.size });
    totalBytes += c.size;
  }

  if (files.length > limits.maxFiles) {
    throw new BundleError("TOO_MANY_FILES", `Bundles can contain up to ${limits.maxFiles} files. This one has ${files.length}.`);
  }
  if (totalBytes > limits.maxBundleBytes) {
    throw new BundleError("TOO_LARGE", `Unzipped, this game is ${mb(totalBytes)}. The limit is ${mb(limits.maxBundleBytes)}.`);
  }
  return { root, entry, files, stripped, totalBytes };
}
