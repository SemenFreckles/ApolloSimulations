import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().default("postgresql://apollo:apollo@localhost:5432/apollo"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  S3_ENDPOINT: z.string().default("http://localhost:9000"),
  S3_PUBLIC_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("apollo"),
  S3_ACCESS_KEY_ID: z.string().default("apollo"),
  S3_SECRET_ACCESS_KEY: z.string().default("apollo-secret"),
  S3_FORCE_PATH_STYLE: z.string().default("true"),
  APP_URL: z.string().default("http://localhost:3000"),
  PLAY_PROTOCOL: z.enum(["http", "https"]).default("http"),
  PLAY_HOST_SUFFIX: z.string().default("play.localhost:4000"),
  PLAY_PORT: z.coerce.number().default(4000),
  PLAY_HOST_RESOLVER_RULES: z.string().optional(),
  ALLOW_DEV_LOGIN: z.string().default("false"),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Parsed lazily so `next build` can import modules without a full environment. */
export function env(): Env {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}

export const LIMITS = {
  maxUploadBytes: 500 * 1024 * 1024,
  maxBundleBytes: 500 * 1024 * 1024,
  maxFiles: 2000,
  partSize: 8 * 1024 * 1024,
  maxImageBytes: 5 * 1024 * 1024,
  uploadsPerHour: 10,
  commentsPerMinute: 10,
  reportsPerHour: 20,
  newAccountDays: 7,
} as const;

export const QUEUE_NAME = "apollo-process";

export const GENRES = [
  "action", "arcade", "puzzle", "platformer", "adventure", "strategy",
  "simulation", "racing", "shooter", "rpg", "sports", "other",
] as const;

export const CONTROLS = ["keyboard", "mouse", "touch", "gamepad"] as const;
export const ASPECT_RATIOS = ["16:9", "4:3", "1:1", "3:4", "9:16"] as const;
export const REPORT_REASONS = ["broken", "malicious", "offensive", "copyright", "sexual", "other"] as const;

const origin = (sub: string) => `${env().PLAY_PROTOCOL}://${sub}.${env().PLAY_HOST_SUFFIX}`;
/** Each game gets its own origin on the isolated play domain. */
export const gameOrigin = (gameId: string) => origin(`g-${gameId}`);
/** Version-pinned origin, used by the worker to boot a build before it goes live. */
export const versionOrigin = (versionId: string) => origin(`v-${versionId}`);

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "game"
  );
}

export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
/** Usernames that would collide with app routes or mislead people. */
export const RESERVED_USERNAMES = new Set(["admin", "apollo", "api", "studio", "upload", "settings", "search", "signin", "media", "u", "s", "orbit", "explore", "support", "help", "terms", "privacy", "copyright", "welcome", "worlds", "simulations", "official", "moderator", "staff"]);

// ── Prompt Premieres ────────────────────────────────────────────
export * from "./rome";
export * from "./brand";
export * from "./flags";
export * from "./legal";
export * from "./email";

export const SIM_GENRES = [
  { id: "HISTORICAL", label: "Historical", from: "#3b2a14", to: "#b7791f" },
  { id: "SCIFI", label: "Sci-Fi", from: "#0b1d3a", to: "#22d3ee" },
  { id: "FANTASY", label: "Fantasy", from: "#1f1147", to: "#a78bfa" },
  { id: "PARTY", label: "Party / Social", from: "#4a0d3a", to: "#fb7185" },
  { id: "HORROR", label: "Horror", from: "#190909", to: "#b91c1c" },
  { id: "SPORTS", label: "Sports", from: "#06281c", to: "#34d399" },
  { id: "SLICE_OF_LIFE", label: "Slice of Life", from: "#2a2412", to: "#fcd34d" },
  { id: "MYSTERY", label: "Mystery", from: "#0f172a", to: "#94a3b8" },
  { id: "OTHER", label: "Other", from: "#181823", to: "#9594a8" },
] as const;
export type SimGenreId = (typeof SIM_GENRES)[number]["id"];
export const simGenre = (id: string) => SIM_GENRES.find((g) => g.id === id) ?? SIM_GENRES[SIM_GENRES.length - 1]!;

export const SIM_MODES = [
  { id: "PUBLIC", label: "Public", blurb: "A shared world many people live in together" },
  { id: "PRIVATE", label: "Private", blurb: "A personal world for one person" },
  { id: "BOTH", label: "Both", blurb: "Works as a shared world or a personal one" },
] as const;

export const SIM_LIMITS = {
  title: 100, logline: 200, body: 20_000, minBody: 200, tags: 8, tagLength: 24, era: 40, place: 60,
  comment: 2000, commentEditMinutes: 5, expandsPerDay: 10, expandInput: 6000, draftsPerUser: 50, publishesPerDay: 10, likesPerMinute: 60,
} as const;

/** The account that publishes the platform's own prompts. The username is reserved. */
export const OFFICIAL_USERNAME = "apollo";
export * from "./sections";
