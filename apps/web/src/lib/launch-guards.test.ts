import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Launch guards that read the source itself, so a new endpoint cannot quietly skip them:
 *  - every server action and every route handler that writes is rate limited;
 *  - every admin page and admin action demands the admin role and two-step sign-in;
 *  - no secret is written into the code.
 */
const APP = join(__dirname, ".."), ROOT = join(APP, "..", "..", "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === ".git" || name === "dist") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(APP).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
const rel = (f: string) => relative(APP, f);

/** Splits a "use server" file into its exported functions. */
function exportedFunctions(src: string): { name: string; body: string }[] {
  const starts = [...src.matchAll(/^export async function (\w+)/gm)];
  return starts.map((m, i) => ({ name: m[1]!, body: src.slice(m.index!, starts[i + 1]?.index ?? src.length) }));
}

const LIMITED = /\b(rateLimit|writeLimit|requireWriter|requireAdminWrite)\(/;
// Signing out changes nothing but the visitor's own cookie.
const EXEMPT_ACTIONS = new Set(["signOutAction"]);

describe("rate limits", () => {
  const actionFiles = files.filter((f) => /^\s*"use server";/.test(readFileSync(f, "utf8")));
  it("finds the server action files", () => { expect(actionFiles.length).toBeGreaterThanOrEqual(7); });

  it("every server action is rate limited", () => {
    const missing: string[] = [];
    for (const f of actionFiles) for (const fn of exportedFunctions(readFileSync(f, "utf8"))) {
      if (!EXEMPT_ACTIONS.has(fn.name) && !LIMITED.test(fn.body)) missing.push(`${rel(f)}: ${fn.name}`);
    }
    expect(missing).toEqual([]);
  });

  it("every route handler that writes is rate limited", () => {
    const missing: string[] = [];
    for (const f of files.filter((f) => /route\.tsx?$/.test(f))) {
      const src = readFileSync(f, "utf8");
      // Auth.js owns its own endpoint, with its own CSRF token and limits on our sign-in form.
      if (rel(f).startsWith("app/api/auth/")) continue;
      if (/export (async )?function (POST|PUT|PATCH|DELETE)\b/.test(src) && !LIMITED.test(src)) missing.push(rel(f));
    }
    expect(missing).toEqual([]);
  });

  it("inline server actions are limited too", () => {
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      if (/^\s*"use server";/.test(src)) continue;
      for (const m of src.matchAll(/\{\s*"use server";([\s\S]*?)\}\}/g)) {
        // The sign-in buttons only hand over to the sign-in provider.
        if (!LIMITED.test(m[1]!) && !/^\s*await signIn\(/.test(m[1]!)) missing.push(rel(f));
      }
      for (const m of src.matchAll(/async function \w+\([^)]*\) \{\s*"use server";([\s\S]*?)\n  \}/g)) if (!LIMITED.test(m[1]!)) missing.push(rel(f));
    }
    expect(missing).toEqual([]);
  });
});

describe("admin area", () => {
  it("every admin page requires the admin role and two-step sign-in", () => {
    const pages = files.filter((f) => /^app\/admin\/.*(page|route)\.tsx?$/.test(rel(f)));
    expect(pages.length).toBeGreaterThanOrEqual(9);
    const open = pages.filter((f) => rel(f) !== "app/admin/2fa/page.tsx" && !/\bawait requireAdmin\(\)/.test(readFileSync(f, "utf8")));
    expect(open.map(rel)).toEqual([]);
  });

  it("requireAdmin checks both, and the skip switch is ignored in production", () => {
    const session = readFileSync(join(APP, "lib/session.ts"), "utf8"), twofa = readFileSync(join(APP, "lib/admin2fa.ts"), "utf8");
    expect(session).toMatch(/requireAdmin\(\)[\s\S]*?requireAdminRole\(\)[\s\S]*?admin2faPassed\(viewer\)[\s\S]*?redirect\("\/admin\/2fa"\)/);
    expect(twofa).toMatch(/admin2faSkipped = \(\) => process\.env\.NODE_ENV !== "production" &&/);
  });

  it("every admin action goes through requireAdminWrite", () => {
    const loose: string[] = [];
    for (const f of files.filter((f) => /^\s*"use server";/.test(readFileSync(f, "utf8")) && !rel(f).startsWith("app/admin/2fa/"))) {
      for (const fn of exportedFunctions(readFileSync(f, "utf8"))) if (/^admin[A-Z]/.test(fn.name) && !/\bawait requireAdminWrite\(\)/.test(fn.body)) loose.push(`${rel(f)}: ${fn.name}`);
    }
    expect(loose).toEqual([]);
  });
});

describe("secrets", () => {
  it("no key or token is written into the source", () => {
    const patterns: [string, RegExp][] = [
      ["Anthropic key", /sk-ant-[A-Za-z0-9_-]{20,}/], ["Resend key", /\bre_[A-Za-z0-9]{20,}/], ["PostHog personal key", /\bphx_[A-Za-z0-9]{20,}/],
      ["Sentry auth token", /\bsntr[ysu]_[A-Za-z0-9_=-]{20,}/], ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/], ["AWS key", /\bAKIA[0-9A-Z]{16}\b/],
      ["Turnstile secret", /\b0x4AAAAAAA[A-Za-z0-9_-]{20,}/], ["OAuth secret", /\bGOCSPX-[A-Za-z0-9_-]{20,}/],
    ];
    const all = walk(ROOT).filter((f) => /\.(tsx?|mjs|cjs|js|json|md|sh|ya?ml|sql|prisma|example|css)$/.test(f) && !/package-lock\.json$/.test(f));
    const found: string[] = [];
    for (const f of all) {
      const src = readFileSync(f, "utf8");
      for (const [name, re] of patterns) if (re.test(src) && !f.endsWith("launch-guards.test.ts")) found.push(`${relative(ROOT, f)}: ${name}`);
    }
    expect(found).toEqual([]);
  });

  it(".env is not tracked, and .env.example holds no values for secrets", () => {
    expect(readFileSync(join(ROOT, ".gitignore"), "utf8")).toMatch(/^\.env$/m);
    const example = readFileSync(join(ROOT, ".env.example"), "utf8");
    for (const name of ["ANTHROPIC_API_KEY", "RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "AUTH_GOOGLE_SECRET", "AUTH_DISCORD_SECRET", "SENTRY_AUTH_TOKEN"]) {
      const line = example.split("\n").find((l) => l.replace(/^#\s*/, "").startsWith(`${name}=`));
      if (line) expect(line.replace(/^#\s*/, "")).toBe(`${name}=`);
    }
  });
});
