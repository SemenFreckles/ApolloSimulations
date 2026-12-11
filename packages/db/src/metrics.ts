import type { PrismaClient } from "@prisma/client";

/**
 * Key numbers for the admin dashboard. Example ("demo") accounts and their content are left
 * out everywhere, so the figures describe real people only.
 */
export interface DayRow { day: string; signups: number; publishes: number; likes: number; comments: number }
export interface Retention { cohort: number; returned: number }
export interface KeyMetrics {
  totals: { accounts: number; prompts: number; likes: number; comments: number; remixes: number; wants: number };
  last7: { signups: number; publishes: number; likes: number; comments: number; active: number };
  prev7: { signups: number; publishes: number; likes: number; comments: number; active: number };
  /** Of accounts created in the last 30 days that are old enough to measure: how many were active on day 1 / day 7 after signing up. */
  d1: Retention; d7: Retention;
  days: DayRow[];
}

const n = (v: unknown) => Number(v ?? 0);

export async function keyMetrics(db: PrismaClient, now = new Date()): Promise<KeyMetrics> {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const ago = (d: number) => new Date(today.getTime() - d * 86400_000);
  const real = { isDemo: false } as const, livePrompt = { status: "LIVE", creator: real } as const;

  const span = async (from: Date, to: Date) => {
    const range = { gte: from, lt: to };
    const [signups, publishes, likes, comments, active] = await Promise.all([
      db.user.count({ where: { ...real, createdAt: range } }),
      db.simPrompt.count({ where: { creator: real, publishedAt: range } }),
      db.simPromptLike.count({ where: { user: real, createdAt: range } }),
      db.simPromptComment.count({ where: { author: real, createdAt: range } }),
      db.userActiveDay.findMany({ where: { day: range, user: real }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
    ]);
    return { signups, publishes, likes, comments, active };
  };
  const tomorrow = ago(-1);
  const [accounts, prompts, likes, comments, remixes, wants, last7, prev7] = await Promise.all([
    db.user.count({ where: real }),
    db.simPrompt.count({ where: livePrompt }),
    db.simPromptLike.count({ where: { user: real } }),
    db.simPromptComment.count({ where: { author: real } }),
    db.simPrompt.count({ where: { ...livePrompt, OR: [{ parentId: { not: null } }, { deletedParentId: { not: null } }] } }),
    db.enterInterest.count({ where: { user: real } }),
    span(ago(6), tomorrow), span(ago(13), ago(6)),
  ]);

  const retention = async (k: number): Promise<Retention> => {
    const rows = await db.$queryRaw<{ cohort: bigint; returned: bigint }[]>`
      SELECT COUNT(*) AS cohort,
             COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "UserActiveDay" a WHERE a."userId" = u."id" AND a."day" = (u."createdAt" AT TIME ZONE 'UTC')::date + ${k}::int)) AS returned
      FROM "User" u
      WHERE u."isDemo" = false AND u."createdAt" >= ${ago(30)} AND (u."createdAt" AT TIME ZONE 'UTC')::date + ${k}::int < ${today}::date`;
    return { cohort: n(rows[0]?.cohort), returned: n(rows[0]?.returned) };
  };

  const daily = await db.$queryRaw<{ day: Date; signups: bigint; publishes: bigint; likes: bigint; comments: bigint }[]>`
    SELECT d::date AS day,
      (SELECT COUNT(*) FROM "User" u WHERE u."isDemo" = false AND (u."createdAt" AT TIME ZONE 'UTC')::date = d::date) AS signups,
      (SELECT COUNT(*) FROM "SimPrompt" p JOIN "User" u ON u."id" = p."creatorId" WHERE u."isDemo" = false AND (p."publishedAt" AT TIME ZONE 'UTC')::date = d::date) AS publishes,
      (SELECT COUNT(*) FROM "SimPromptLike" l JOIN "User" u ON u."id" = l."userId" WHERE u."isDemo" = false AND (l."createdAt" AT TIME ZONE 'UTC')::date = d::date) AS likes,
      (SELECT COUNT(*) FROM "SimPromptComment" c JOIN "User" u ON u."id" = c."authorId" WHERE u."isDemo" = false AND (c."createdAt" AT TIME ZONE 'UTC')::date = d::date) AS comments
    FROM generate_series(${ago(13)}::date, ${today}::date, interval '1 day') AS d ORDER BY d DESC`;

  return {
    totals: { accounts, prompts, likes, comments, remixes, wants }, last7, prev7,
    d1: await retention(1), d7: await retention(7),
    days: daily.map((r) => ({ day: r.day.toISOString().slice(0, 10), signups: n(r.signups), publishes: n(r.publishes), likes: n(r.likes), comments: n(r.comments) })),
  };
}
