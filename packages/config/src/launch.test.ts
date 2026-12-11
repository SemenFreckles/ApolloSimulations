import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BRAND, PRODUCT_NAME, PRODUCT_NAME_FALLBACK, RESERVED_SLUGS } from "./brand";
import { FLAGS, FLAG_KEYS, flagDefault, flagOn } from "./flags";
import { LEGAL_DOCS, LEGAL_MUST_ACCEPT, MATURE_AGE, MIN_AGE, ageOn } from "./legal";

const root = path.resolve(__dirname, "../../..");
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === "dist") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

describe("the product name", () => {
  it("is one constant with a documented fallback", () => {
    expect(PRODUCT_NAME).toBe("APOLLO Simulations");
    expect(PRODUCT_NAME_FALLBACK).toBe("APOLLO Worlds");
    expect(BRAND.name).toBe(PRODUCT_NAME);
  });

  it("is not typed anywhere in the site's source outside the brand config", () => {
    // Any capitalised "Apollo" in a string or in markup is a hardcoded product name.
    const offenders: string[] = [];
    for (const file of walk(path.join(root, "apps/web/src"))) {
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, "").replace(/^\s*\*.*$/, "").replace(/\/\*.*?\*\//g, "");
        if (/APOLLO|Apollo(?![A-Za-z])/.test(code) || /\b(APOLLO|Apollo) (Worlds|Simulations)\b/.test(line)) offenders.push(`${path.relative(root, file)}:${i + 1}: ${line.trim().slice(0, 100)}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("keeps prompt slugs clear of the section's own pages", () => {
    for (const word of ["new", "drafts", "search", "charts", "premiere", "versus", "rome"]) expect(RESERVED_SLUGS.has(word)).toBe(true);
  });
});

describe("feature flags", () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it("covers every feature hidden for launch", () => {
    expect(FLAG_KEYS.sort()).toEqual(["GAME_UPLOADS", "PREMIERE", "PUBLIC_SIGNUP", "ROME_SIM", "VERSUS"]);
  });

  it("is off unless the variable is exactly \"true\"", () => {
    for (const key of FLAG_KEYS) {
      delete process.env[FLAGS[key].env];
      expect(flagDefault(key), key).toBe(false);
      for (const v of ["1", "TRUE", "yes", "on", " true", ""]) { process.env[FLAGS[key].env] = v; expect(flagDefault(key), `${key}=${v}`).toBe(false); }
      process.env[FLAGS[key].env] = "true";
      expect(flagDefault(key), key).toBe(true);
    }
  });

  it("lets a per-account override win in both directions", () => {
    delete process.env.FEATURE_VERSUS;
    expect(flagOn("VERSUS", [])).toBe(false);
    expect(flagOn("VERSUS", [{ flag: "VERSUS", enabled: true }])).toBe(true);
    expect(flagOn("VERSUS", [{ flag: "PREMIERE", enabled: true }])).toBe(false);
    process.env.FEATURE_VERSUS = "true";
    expect(flagOn("VERSUS", [{ flag: "VERSUS", enabled: false }])).toBe(false);
    expect(flagOn("VERSUS", null)).toBe(true);
  });

  it("does not let an account override public signup", () => {
    delete process.env.FEATURE_PUBLIC_SIGNUP;
    expect(flagOn("PUBLIC_SIGNUP", [{ flag: "PUBLIC_SIGNUP", enabled: true }])).toBe(false);
  });

  it("is checked by every hidden page, action and API of the site", () => {
    const src = (p: string) => readFileSync(path.join(root, "apps/web/src", p), "utf8");
    for (const [file, flag] of [
      ["app/upload/layout.tsx", "GAME_UPLOADS"], ["app/studio/layout.tsx", "GAME_UPLOADS"], ["app/search/layout.tsx", "GAME_UPLOADS"],
      ["app/admin/games/layout.tsx", "GAME_UPLOADS"], ["app/u/[username]/[slug]/layout.tsx", "GAME_UPLOADS"],
      ["app/s/premiere/layout.tsx", "PREMIERE"], ["app/s/versus/layout.tsx", "VERSUS"],
      ["app/api/plays/route.ts", "GAME_UPLOADS"], ["app/api/uploads/route.ts", "GAME_UPLOADS"], ["app/api/games/[id]/route.ts", "GAME_UPLOADS"],
      ["app/api/uploads/[versionId]/complete/route.ts", "GAME_UPLOADS"],
    ] as const) expect(src(file), file).toMatch(new RegExp(`(requireFeature|featureOff)\\("${flag}"\\)`));
    const actions = src("app/s/actions.ts");
    for (const [fn, flag] of [["enterPremiere", "PREMIERE"], ["withdrawPremiereEntry", "PREMIERE"], ["votePremiere", "PREMIERE"], ["adminSaveContest", "PREMIERE"], ["judgeVersus", "VERSUS"], ["skipVersus", "VERSUS"]] as const) {
      const body = actions.slice(actions.indexOf(`export async function ${fn}(`)).slice(0, 400);
      expect(body, fn).toContain(`requireFeature("${flag}")`);
    }
    const games = src("app/actions.ts");
    for (const fn of ["toggleLike", "addComment", "deleteComment", "saveGameDetails", "deleteGame", "togglePin", "adminSetGameStatus"]) {
      const body = games.slice(games.indexOf(`export async function ${fn}(`)).slice(0, 400);
      expect(body, fn).toContain(`requireFeature("GAME_UPLOADS")`);
    }
  });
});

describe("legal documents and ages", () => {
  it("requires agreement to the Terms and the Privacy Policy, each with a version", () => {
    expect(LEGAL_MUST_ACCEPT.sort()).toEqual(["privacy", "terms"]);
    for (const doc of Object.values(LEGAL_DOCS)) expect(doc.version).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  it("marks every legal page as a draft in its source", () => {
    for (const page of ["terms", "privacy", "community-guidelines", "copyright", "creator-promise"]) {
      expect(readFileSync(path.join(root, "apps/web/src/app", page, "page.tsx"), "utf8"), page).toContain("DRAFT — must be reviewed by a lawyer before public launch.");
    }
  });

  it("works out an age from a date of birth, to the day", () => {
    const now = new Date(Date.UTC(2026, 11, 11));
    expect(ageOn(new Date(Date.UTC(2013, 11, 11)), now)).toBe(13);
    expect(ageOn(new Date(Date.UTC(2013, 11, 12)), now)).toBe(12);
    expect(ageOn(new Date(Date.UTC(2008, 11, 11)), now)).toBe(18);
    expect(ageOn(new Date(Date.UTC(2008, 11, 12)), now)).toBe(17);
    expect(MIN_AGE).toBe(13);
    expect(MATURE_AGE).toBe(18);
  });
});
