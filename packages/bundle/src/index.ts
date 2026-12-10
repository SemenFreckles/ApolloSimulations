export * from "./mime";
export * from "./validate";
export * from "./scan";
export * from "./engine";
export * from "./shim";

/** Describes a processed bundle. Written by the worker, read by the play server. */
export interface BundleManifest {
  entry: string;
  files: Record<string, { size: number; type: string; enc: ("br" | "gz")[]; builtin?: "br" | "gzip" }>;
}

export const manifestKey = (prefix: string) => `${prefix}/manifest.json`;
export const fileKey = (prefix: string, path: string, enc?: "br" | "gz") => `${prefix}/${enc ?? "files"}/${path}`;
