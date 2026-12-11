import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { checkLikePattern, checkVotePattern } from "./moderation";
import { PremiereError, castVote, contestPhase, contestWindow, enterContest, finalizeContest, finalizeDue, heroWinner, monthKey, nextMonth, withdrawEntry } from "./premiere";
import { publishPrompt } from "./simprompt";
import { chart } from "./simrank";
import { ELO, VersusError, eloUpdate, pairKey, pickPair, recordMatch } from "./versus";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT 1 FROM "Contest" LIMIT 1`; reachable = true; } catch { console.warn("[competition.test] No migrated PostgreSQL: Premiere and Versus tests SKIPPED."); }

describe("Premiere calendar", () => {
  it("opens entries on the 1st, voting for the final 7 days, and closes at month end (UTC)", () => {
    const w = contestWindow("2031-02");
    expect([w.start.toISOString(), w.votingStart.toISOString(), w.end.toISOString()]).toEqual(["2031-02-01T00:00:00.000Z", "2031-02-22T00:00:00.000Z", "2031-03-01T00:00:00.000Z"]);
    expect(contestPhase("2031-02", new Date("2031-01-31T23:59:59Z"))).toBe("upcoming");
    expect(contestPhase("2031-02", new Date("2031-02-21T23:59:59Z"))).toBe("entries");
    expect(contestPhase("2031-02", new Date("2031-02-22T00:00:00Z"))).toBe("voting");
    expect(contestPhase("2031-02", new Date("2031-03-01T00:00:00Z"))).toBe("closed");
    expect(monthKey(new Date("2031-12-31T23:59:59Z"))).toBe("2031-12");
    expect(nextMonth("2031-12")).toBe("2032-01");
  });
});

describe("Elo", () => {
  it("is zero-sum, gives 12 points between equals, and little for beating a much weaker prompt", () => {
    expect(eloUpdate(1500, 1500)).toMatchObject({ winner: 1512, loser: 1488, delta: 12 });
    const upset = eloUpdate(1400, 1600), expected = eloUpdate(1600, 1400);
    expect(upset.delta).toBeGreaterThan(18);
    expect(expected.delta).toBeLessThan(6);
    expect(upset.winner + upset.loser).toBeCloseTo(3000, 9);
  });
  it("treats a pair the same in either order", () => expect(pairKey("b", "a")).toBe(pairKey("a", "b")));
});

describe.skipIf(!reachable)("Premiere and Versus against the database", () => {
  const stamp = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const MONTH = "2031-02";
  const at = (iso: string) => new Date(iso);
  const u: string[] = [];
  const p: Record<string, string> = {};
  let contestId = "";
  const body = "A world used only to test the competition. ".repeat(8);

  beforeAll(async () => {
    for (let i = 0; i < 8; i++) u.push((await db.user.create({ data: { email: `${stamp}-${i}@test.local`, emailVerified: new Date(), createdAt: at("2020-01-01T00:00:00Z"), profile: { create: { username: `${stamp}_${i}`, displayName: `C${i}` } } } })).id);
    const make = async (key: string, creator: number, publishedAt: string) => {
      p[key] = (await publishPrompt(db, { creatorId: u[creator]!, title: `${stamp} ${key}`, logline: "x", body, genre: "OTHER", tags: [], era: "", place: "", mode: "BOTH", rating: "EVERYONE", publishedAt: at(publishedAt) })).id;
    };
    await make("a", 0, "2031-02-03T10:00:00Z"); await make("a2", 0, "2031-02-04T10:00:00Z"); await make("b", 1, "2031-02-05T10:00:00Z");
    await make("c", 2, "2031-02-02T10:00:00Z"); await make("old", 3, "2031-01-20T10:00:00Z");
    contestId = (await db.contest.create({ data: { month: MONTH, theme: "Test theme" } })).id;
  });
  afterAll(async () => {
    await db.contest.deleteMany({ where: { id: contestId } });
    // Finalising writes to the audit log; these tests only ever use months in 2031.
    await db.moderationAction.deleteMany({ where: { action: "premiere_finalized", reason: { contains: " 2031: " } } });
    await db.moderationFlag.deleteMany({ where: { targetId: { in: Object.values(p) } } });
    await db.notification.deleteMany({ where: { userId: { in: u } } });
    await db.simPrompt.deleteMany({ where: { creatorId: { in: u } } });
    await db.user.deleteMany({ where: { id: { in: u } } });
    await db.$disconnect();
  });

  const during = at("2031-02-10T12:00:00Z"), voting = at("2031-02-25T12:00:00Z"), after = at("2031-03-01T00:00:01Z");

  it("accepts one entry per creator: their own live prompt, published that month, during entries", async () => {
    await expect(enterContest(db, { contestId, userId: u[1]!, promptId: p.a!, now: during })).rejects.toThrow(/of your own/);
    await expect(enterContest(db, { contestId, userId: u[3]!, promptId: p.old!, now: during })).rejects.toThrow(/published in February 2031/);
    await expect(enterContest(db, { contestId, userId: u[0]!, promptId: p.a!, now: voting })).rejects.toThrow(/Entries for this Premiere have closed/);
    await enterContest(db, { contestId, userId: u[0]!, promptId: p.a!, now: during });
    await expect(enterContest(db, { contestId, userId: u[0]!, promptId: p.a2!, now: during })).rejects.toThrow(/already have an entry/);
    await withdrawEntry(db, { contestId, userId: u[0]!, now: during });
    await enterContest(db, { contestId, userId: u[0]!, promptId: p.a2!, now: during });
    await withdrawEntry(db, { contestId, userId: u[0]!, now: during });
    await enterContest(db, { contestId, userId: u[0]!, promptId: p.a!, now: during });
    await enterContest(db, { contestId, userId: u[1]!, promptId: p.b!, now: during });
    await enterContest(db, { contestId, userId: u[2]!, promptId: p.c!, now: during });
    expect(await db.contestEntry.count({ where: { contestId } })).toBe(3);
  });

  const entryOf = async (key: string) => (await db.contestEntry.findUniqueOrThrow({ where: { promptId: p[key]! } })).id;

  it("allows one vote per account, only in the voting week, never for your own entry", async () => {
    const [ea, eb, ec] = [await entryOf("a"), await entryOf("b"), await entryOf("c")];
    await expect(castVote(db, { contestId, userId: u[4]!, entryId: ea, now: during })).rejects.toThrow(/final seven days/);
    await expect(castVote(db, { contestId, userId: u[0]!, entryId: ea, now: voting })).rejects.toThrow(/your own entry/);
    await castVote(db, { contestId, userId: u[4]!, entryId: ea, now: voting });
    await castVote(db, { contestId, userId: u[4]!, entryId: eb, now: voting }); // changing your mind moves the vote
    expect(await db.contestVote.count({ where: { contestId, userId: u[4]! } })).toBe(1);
    // The database itself refuses a second vote row for the same account.
    await expect(db.contestVote.create({ data: { contestId, userId: u[4]!, entryId: ea } })).rejects.toThrow();
    await castVote(db, { contestId, userId: u[5]!, entryId: ec, now: voting });
    await castVote(db, { contestId, userId: u[6]!, entryId: ec, now: voting });
    await castVote(db, { contestId, userId: u[7]!, entryId: eb, now: voting });
    await castVote(db, { contestId, userId: u[0]!, entryId: eb, now: voting }); // entrants may vote for someone else
    await castVote(db, { contestId, userId: u[1]!, entryId: ec, now: voting });
    await expect(castVote(db, { contestId, userId: u[3]!, entryId: ea, now: after })).rejects.toThrow(/Voting has ended/);
  });

  it("does nothing before the month is over", async () => {
    expect(await finalizeContest(db, contestId, voting)).toBeNull();
    expect(await finalizeDue(db, voting, [MONTH])).toBe(0);
  });

  it("ignores votes from banned accounts, breaks ties by earlier publication, and marks the winner for good", async () => {
    // b: 3 votes (u4, u7, u0). c: 3 votes (u5, u6, u1). Ban u7, so b has 2; c wins outright.
    await db.user.update({ where: { id: u[7]! }, data: { status: "BANNED" } });
    const result = await finalizeContest(db, contestId, after);
    expect(result).toEqual({ winnerPromptId: p.c });
    expect(await finalizeContest(db, contestId, after)).toBeNull();
    const rows = await db.contestEntry.findMany({ where: { contestId }, orderBy: { place: "asc" }, select: { promptId: true, finalVotes: true, place: true } });
    expect(rows).toEqual([{ promptId: p.c, finalVotes: 3, place: 1 }, { promptId: p.b, finalVotes: 2, place: 2 }, { promptId: p.a, finalVotes: 0, place: 3 }]);
    expect(await db.simPrompt.findUniqueOrThrow({ where: { id: p.c! } })).toMatchObject({ premiereWon: MONTH });
    // The winner holds the hero slot for the following month only.
    expect(await heroWinner(db, after)).toBe(p.c);
    expect(await heroWinner(db, voting)).not.toBe(p.c);
    expect(await db.notification.count({ where: { userId: u[2]!, type: "PREMIERE_WON", promptId: p.c! } })).toBe(1);
    expect(await db.notification.count({ where: { userId: u[1]!, type: "PREMIERE_RESULT" } })).toBe(1);
    await expect(db.simPrompt.update({ where: { id: p.c! }, data: { title: "Winner, edited" } })).rejects.toThrow(/immutable/);
  });

  it("a tie goes to the prompt published first; no votes means no winner", async () => {
    const tie = await db.contest.create({ data: { month: "2031-04", theme: "Tie" } });
    const mk = async (creator: number, iso: string) => (await publishPrompt(db, { creatorId: u[creator]!, title: `${stamp} tie ${creator}`, logline: "x", body, genre: "OTHER", tags: [], era: "", place: "", mode: "BOTH", rating: "EVERYONE", publishedAt: at(iso) })).id;
    const late = await mk(0, "2031-04-09T00:00:00Z"), early = await mk(1, "2031-04-02T00:00:00Z");
    const eLate = await enterContest(db, { contestId: tie.id, userId: u[0]!, promptId: late, now: at("2031-04-10T00:00:00Z") });
    const eEarly = await enterContest(db, { contestId: tie.id, userId: u[1]!, promptId: early, now: at("2031-04-10T00:00:00Z") });
    await castVote(db, { contestId: tie.id, userId: u[4]!, entryId: eLate.id, now: at("2031-04-26T00:00:00Z") });
    await castVote(db, { contestId: tie.id, userId: u[5]!, entryId: eEarly.id, now: at("2031-04-26T00:00:00Z") });
    expect(await finalizeContest(db, tie.id, at("2031-05-01T00:00:01Z"))).toEqual({ winnerPromptId: early });
    await db.contest.delete({ where: { id: tie.id } });

    const empty = await db.contest.create({ data: { month: "2031-06", theme: "Quiet" } });
    expect(await finalizeDue(db, at("2031-07-02T00:00:00Z"), ["2031-06"])).toBe(1);
    expect((await db.contest.findUniqueOrThrow({ where: { id: empty.id } })).winnerId).toBeNull();
    await db.contest.delete({ where: { id: empty.id } });
  });

  it("flags entries voted for by several accounts on one device, once", async () => {
    const c = await db.contest.create({ data: { month: "2031-08", theme: "Devices" } });
    const promptId = (await publishPrompt(db, { creatorId: u[0]!, title: `${stamp} dev`, logline: "x", body, genre: "OTHER", tags: [], era: "", place: "", mode: "BOTH", rating: "EVERYONE", publishedAt: at("2031-08-02T00:00:00Z") })).id;
    const e = await enterContest(db, { contestId: c.id, userId: u[0]!, promptId, now: at("2031-08-03T00:00:00Z") });
    for (const i of [4, 5]) await castVote(db, { contestId: c.id, userId: u[i]!, entryId: e.id, deviceKey: "same-device", now: at("2031-08-27T00:00:00Z") });
    expect(await checkVotePattern(db, e.id)).toBe(false);
    await castVote(db, { contestId: c.id, userId: u[6]!, entryId: e.id, deviceKey: "same-device", now: at("2031-08-27T00:00:00Z") });
    expect(await checkVotePattern(db, e.id)).toBe(true);
    expect(await checkVotePattern(db, e.id)).toBe(false); // already in the queue
    expect(await db.moderationFlag.count({ where: { targetId: promptId, kind: "shared_device_votes", status: "OPEN" } })).toBe(1);
    await db.moderationFlag.deleteMany({ where: { targetId: promptId } });
    await db.contest.delete({ where: { id: c.id } });
  });

  it("flags a burst of likes from brand-new accounts", async () => {
    const fresh: string[] = [];
    for (let i = 0; i < 5; i++) fresh.push((await db.user.create({ data: { email: `${stamp}-new${i}@test.local`, emailVerified: new Date(), profile: { create: { username: `${stamp}_n${i}`, displayName: "New" } } } })).id);
    u.push(...fresh);
    await db.simPromptLike.createMany({ data: fresh.slice(0, 4).map((userId) => ({ userId, promptId: p.a! })) });
    await db.simPromptLike.createMany({ data: [4, 5, 6].map((i) => ({ userId: u[i]!, promptId: p.a! })) }); // old accounts don't count
    expect(await checkLikePattern(db, p.a!)).toBe(false);
    await db.simPromptLike.create({ data: { userId: fresh[4]!, promptId: p.a! } });
    expect(await checkLikePattern(db, p.a!)).toBe(true);
    expect((await db.moderationFlag.findFirstOrThrow({ where: { targetId: p.a!, kind: "new_account_likes" } })).summary).toMatch(/5 likes/);
  });

  it("Versus: never your own prompt, each pair once per account, ratings move by the Elo rule", async () => {
    await expect(recordMatch(db, { userId: u[0]!, winnerId: p.a!, loserId: p.b! })).rejects.toBeInstanceOf(VersusError);
    await expect(recordMatch(db, { userId: u[4]!, winnerId: p.a!, loserId: p.a! })).rejects.toBeInstanceOf(VersusError);
    const { delta } = await recordMatch(db, { userId: u[4]!, winnerId: p.a!, loserId: p.b! });
    expect(delta).toBe(12);
    await expect(recordMatch(db, { userId: u[4]!, winnerId: p.b!, loserId: p.a! })).rejects.toThrow(/already judged/);
    const [ra, rb] = await Promise.all([db.eloRating.findUniqueOrThrow({ where: { promptId: p.a! } }), db.eloRating.findUniqueOrThrow({ where: { promptId: p.b! } })]);
    expect(ra).toMatchObject({ rating: 1512, matches: 1, wins: 1 });
    expect(rb).toMatchObject({ rating: 1488, matches: 1, wins: 0 });
    await db.simPrompt.update({ where: { id: p.b! }, data: { status: "REMOVED" } });
    await expect(recordMatch(db, { userId: u[5]!, winnerId: p.a!, loserId: p.b! })).rejects.toThrow(/no longer available/);
    await db.simPrompt.update({ where: { id: p.b! }, data: { status: "LIVE" } });
  });

  it("Versus: offers only pairs the account may judge and has not judged", async () => {
    for (let i = 0; i < 25; i++) {
      const pair = await pickPair(db, u[0]!, false);
      expect(pair).not.toBeNull();
      const creators = await db.simPrompt.findMany({ where: { id: { in: pair! } }, select: { creatorId: true, status: true, rating: true } });
      expect(creators).toHaveLength(2);
      for (const c of creators) expect(c.creatorId !== u[0] && c.status === "LIVE" && c.rating !== "MATURE").toBe(true);
    }
    const judged = new Set((await db.versusMatch.findMany({ where: { userId: u[4]! } })).map((m) => m.pairKey));
    for (let i = 0; i < 25; i++) expect(judged.has(pairKey(...(await pickPair(db, u[4]!, false))!))).toBe(false);
  });

  it("Most Wanted lists a prompt only after 10 matches, best rating first", async () => {
    const onChart = async () => (await chart(db, "versus-ranking", { mature: false, take: 100 })).filter((r) => [p.a, p.c].includes(r.id));
    expect(await onChart()).toEqual([]);
    // Nine more judges prefer a over c: a reaches 10 matches, c only 9.
    const judges = u.slice(3);
    for (const userId of judges.slice(0, 9)) await recordMatch(db, { userId, winnerId: p.a!, loserId: p.c! });
    const rows = await onChart();
    expect(rows.map((r) => r.id)).toEqual([p.a]);
    expect(rows[0]!.score).toBeGreaterThan(ELO.start + 60);
  });
});
