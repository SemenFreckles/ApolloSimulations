import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { publishPrompt } from "./simprompt";
import { chart, trendingScore } from "./simrank";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT 1 FROM "SimPrompt" LIMIT 1`; reachable = true; } catch { console.warn("[simrank.test] No migrated PostgreSQL: chart tests SKIPPED."); }

describe("trending score", () => {
  const base = { likes: 10, commenters: 3, remixes: 1, views: 200, hoursSincePublish: 10 };
  it("matches the documented formula", () => {
    expect(trendingScore(base)).toBeCloseTo((40 + 6 + 8 + 50) / Math.pow(12, 1.5), 10);
  });
  it("decays with age and rewards remixes most, then likes, commenters, views", () => {
    expect(trendingScore({ ...base, hoursSincePublish: 100 })).toBeLessThan(trendingScore(base));
    const gain = (k: "likes" | "commenters" | "remixes" | "views") => trendingScore({ ...base, [k]: base[k] + 1 }) - trendingScore(base);
    expect(gain("remixes")).toBeGreaterThan(gain("likes"));
    expect(gain("likes")).toBeGreaterThan(gain("commenters"));
    expect(gain("commenters")).toBeGreaterThan(gain("views"));
  });
  it("a new prompt with a little attention outranks an old one with more", () => {
    expect(trendingScore({ likes: 5, commenters: 1, remixes: 0, views: 40, hoursSincePublish: 3 })).toBeGreaterThan(trendingScore({ likes: 30, commenters: 8, remixes: 1, views: 900, hoursSincePublish: 24 * 20 }));
  });
});

describe.skipIf(!reachable)("charts against the database", () => {
  const stamp = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const users: string[] = [];
  const ids: Record<string, string> = {};
  const body = "A world used only to test the charts. ".repeat(8);
  const ago = (h: number) => new Date(Date.now() - h * 3600_000);

  beforeAll(async () => {
    for (let i = 0; i < 6; i++) users.push((await db.user.create({ data: { email: `${stamp}-${i}@test.local`, emailVerified: new Date(), profile: { create: { username: `${stamp}_${i}`, displayName: `T${i}` } } } })).id);
    const make = async (key: string, hours: number, rating: "EVERYONE" | "MATURE" = "EVERYONE") => {
      ids[key] = (await publishPrompt(db, { creatorId: users[0]!, title: `${stamp} ${key}`, logline: "x", body, genre: "SPORTS", tags: [stamp], era: "", place: "", mode: "BOTH", rating, publishedAt: ago(hours) })).id;
    };
    await make("old", 24 * 40); await make("fresh", 5); await make("quiet", 5); await make("adult", 5, "MATURE");
    const like = async (key: string, n: number, hours: number) => {
      await db.simPromptLike.createMany({ data: users.slice(1, 1 + n).map((userId) => ({ userId, promptId: ids[key]!, createdAt: ago(hours) })) });
      await db.simPrompt.update({ where: { id: ids[key]! }, data: { likeCount: n } });
    };
    await like("old", 5, 24 * 35); // many likes, all long ago
    await like("fresh", 3, 2);
    await like("adult", 4, 2);
    // Two different people discuss "fresh"; the creator's own comments and repeats don't count.
    await db.simPromptComment.createMany({ data: [users[1]!, users[1]!, users[2]!, users[0]!].map((authorId) => ({ promptId: ids.fresh!, authorId, body: "c" })) });
    await db.simPromptComment.create({ data: { promptId: ids.quiet!, authorId: users[3]!, body: "hidden", hidden: true } });
  });
  afterAll(async () => {
    await db.simPrompt.deleteMany({ where: { creatorId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const mine = async (id: Parameters<typeof chart>[1], mature = false) => {
    const rows = await chart(db, id, { mature, genre: "SPORTS", take: 100 });
    const wanted = new Map(Object.entries(ids).map(([k, v]) => [v, k]));
    return rows.filter((r) => wanted.has(r.id)).map((r) => ({ key: wanted.get(r.id)!, score: r.score }));
  };

  it("trending follows the formula and puts fresh activity above old totals", async () => {
    const rows = await mine("trending");
    expect(rows.map((r) => r.key)).toEqual(["fresh", "old", "quiet"]);
    expect(rows[0]!.score).toBeCloseTo(trendingScore({ likes: 3, commenters: 2, remixes: 0, views: 0, hoursSincePublish: 5 }), 2);
  });
  it("top this week counts only likes from the last 7 days", async () => {
    expect(await mine("top-week")).toEqual([{ key: "fresh", score: 3 }]);
  });
  it("top of all time counts every like", async () => {
    expect((await mine("top-all-time")).map((r) => r.key).slice(0, 2)).toEqual(["old", "fresh"]);
  });
  it("most discussed counts distinct visible commenters other than the creator", async () => {
    expect(await mine("most-discussed")).toEqual([{ key: "fresh", score: 2 }]);
  });
  it("leaves Mature prompts out unless the viewer may see them", async () => {
    expect((await mine("top-week")).some((r) => r.key === "adult")).toBe(false);
    expect((await mine("top-week", true))[0]).toEqual({ key: "adult", score: 4 });
  });
});
