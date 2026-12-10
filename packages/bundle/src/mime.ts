export interface FileType {
  mime: string;
  /** Worth pre-compressing with Brotli/gzip. */
  compressible: boolean;
}

const t = (mime: string, compressible = false): FileType => ({ mime, compressible });

/** Allowlist of file types a game bundle may contain. Anything else is stripped. */
export const ALLOWED_TYPES: Record<string, FileType> = {
  html: t("text/html; charset=utf-8", true),
  htm: t("text/html; charset=utf-8", true),
  js: t("text/javascript; charset=utf-8", true),
  mjs: t("text/javascript; charset=utf-8", true),
  css: t("text/css; charset=utf-8", true),
  json: t("application/json; charset=utf-8", true),
  map: t("application/json; charset=utf-8", true),
  txt: t("text/plain; charset=utf-8", true),
  xml: t("application/xml; charset=utf-8", true),
  csv: t("text/csv; charset=utf-8", true),
  wasm: t("application/wasm", true),
  // images
  png: t("image/png"),
  jpg: t("image/jpeg"),
  jpeg: t("image/jpeg"),
  webp: t("image/webp"),
  gif: t("image/gif"),
  avif: t("image/avif"),
  svg: t("image/svg+xml", true),
  ico: t("image/x-icon", true),
  ktx2: t("image/ktx2"),
  basis: t("application/octet-stream"),
  // audio / video
  mp3: t("audio/mpeg"),
  ogg: t("audio/ogg"),
  wav: t("audio/wav", true),
  m4a: t("audio/mp4"),
  opus: t("audio/ogg"),
  flac: t("audio/flac"),
  mp4: t("video/mp4"),
  webm: t("video/webm"),
  // 3D / fonts
  glb: t("model/gltf-binary", true),
  gltf: t("model/gltf+json", true),
  obj: t("text/plain; charset=utf-8", true),
  mtl: t("text/plain; charset=utf-8", true),
  fbx: t("application/octet-stream", true),
  ttf: t("font/ttf", true),
  otf: t("font/otf", true),
  woff: t("font/woff"),
  woff2: t("font/woff2"),
  // engine payloads
  data: t("application/octet-stream", true),
  pck: t("application/octet-stream", true),
  bin: t("application/octet-stream", true),
  unityweb: t("application/octet-stream"),
  bundle: t("application/octet-stream", true),
  mem: t("application/octet-stream", true),
  symbols: t("application/octet-stream", true),
  atlas: t("text/plain; charset=utf-8", true),
  fnt: t("text/plain; charset=utf-8", true),
  tmx: t("application/xml; charset=utf-8", true),
  tsx: t("application/xml; charset=utf-8", true),
  glsl: t("text/plain; charset=utf-8", true),
  vert: t("text/plain; charset=utf-8", true),
  frag: t("text/plain; charset=utf-8", true),
  wgsl: t("text/plain; charset=utf-8", true),
  p8: t("text/plain; charset=utf-8", true),
  webmanifest: t("application/manifest+json", true),
};

/** Executable or server-side file types. Their presence rejects the whole upload. */
export const BLOCKED_EXTENSIONS = new Set([
  "exe", "dll", "msi", "scr", "com", "pif", "bat", "cmd", "ps1", "vbs", "vbe", "wsf", "hta", "lnk",
  "sh", "bash", "zsh", "command", "app", "dmg", "pkg", "deb", "rpm", "apk", "ipa", "jar", "class",
  "so", "dylib", "elf", "php", "phtml", "asp", "aspx", "jsp", "cgi", "pl", "py", "rb",
]);

export function extensionOf(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  // Unity ships pre-compressed files such as build.wasm.br / build.data.gz
  const stripped = base.replace(/\.(br|gz)$/i, "");
  const dot = stripped.lastIndexOf(".");
  return dot <= 0 ? "" : stripped.slice(dot + 1).toLowerCase();
}

/** Content-Encoding implied by a creator-supplied pre-compressed file (Unity builds). */
export function builtinEncoding(path: string): "br" | "gzip" | null {
  if (/\.br$/i.test(path)) return "br";
  if (/\.gz$/i.test(path)) return "gzip";
  return null;
}

export function fileTypeFor(path: string): FileType | null {
  return ALLOWED_TYPES[extensionOf(path)] ?? null;
}
