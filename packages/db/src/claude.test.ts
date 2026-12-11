import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { claudeAllowed, claudeCostMicros, claudeHistory, claudeSpentMicros, recordClaudeUse } from "./claude";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT "refused" FROM "ClaudeUsage" LIMIT 1`; reachable = true; } catch { console.warn("[claude.test] No migrated PostgreSQL: cost control tests SKIPPED."); }
// A day far in the past, so the test never touches real figures.
const DAY = new Date("2001-03-04T12:00:00Z");
const DAYS = [new Date("2001-03-04"), new Date("2001-03-05")];
async function clean() {
  await db.claudeUsage.deleteMany({ where: { day: { in: DAYS } } });
  await db.moderationFlag.deleteMany({ where: { targetType: "SYSTEM", targetId: "2001-03-04" } });
}

describe.skipIf(!reachable)("Claude cost controls", () => {
  beforeEach(async () => { process.env.CLAUDE_DAILY_BUDGET_USD = "1"; await clean(); });
  afterEach(clean);
  afterAll(async () => { delete process.env.CLAUDE_DAILY_BUDGET_USD; await db.$disconnect(); });

  it("prices a call from its tokens, and prices unknown models high", () => {
    expect(claudeCostMicros("claude-opus-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBe(24_000_000);
    expect(claudeCostMicros("claude-haiku-5-5", { input_tokens: 10_000, output_tokens: 2_000 })).toBe(2_000);
    expect(claudeCostMicros("some-future-model", { input_tokens: 1_000_000 })).toBe(10_000_000);
  });

  it("alerts once each at 50, 80 and 100 percent, then refuses until the next day", async () => {
    // $1 cap. Each call below costs $0.30 on Opus 5.5 (15,000 output tokens).
    const call = () => recordClaudeUse(db, "expand", "claude-opus-5-5", { output_tokens: 15_000 }, DAY);
    expect(await claudeAllowed(db, "expand", DAY)).toBe(true);
    expect((await call()).crossed).toEqual([]); // 30%
    expect((await call()).crossed).toEqual([50]); // 60%
    expect((await call()).crossed).toEqual([80]); // 90%
    expect(await claudeAllowed(db, "expand", DAY)).toBe(true);
    expect((await call()).crossed).toEqual([100]); // 120%
    expect(await claudeSpentMicros(db, DAY)).toBe(1_200_000);
    expect(await claudeAllowed(db, "expand", DAY)).toBe(false);
    expect(await claudeAllowed(db, "moderation", DAY)).toBe(false);
    expect((await call()).crossed).toEqual([]); // no repeat alerts
    expect(await db.moderationFlag.count({ where: { targetType: "SYSTEM", targetId: "2001-03-04" } })).toBe(3);
    // The next day starts from nothing.
    expect(await claudeAllowed(db, "expand", new Date(DAY.getTime() + 86400_000))).toBe(true);
    const today = (await claudeHistory(db, 1, DAY))[0]!;
    expect(today).toMatchObject({ day: "2001-03-04", calls: 5, refused: 2 });
    expect(today.byFeature.moderation).toMatchObject({ calls: 0, refused: 1 });
  });

  it("a cap of zero switches Claude off", async () => {
    process.env.CLAUDE_DAILY_BUDGET_USD = "0";
    expect(await claudeAllowed(db, "expand", DAY)).toBe(false);
  });
});
