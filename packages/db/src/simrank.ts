import { Prisma, type PrismaClient, type SimGenre } from "@prisma/client";
import { ELO } from "./versus";

/**
 * Charts for Prompt Premieres. Every formula here is documented in docs/ranking.md; change
 * the two together. All charts read only live prompts by active accounts.
 */
export const CHARTS = [
  { id: "trending", label: "Trending", blurb: "What people are responding to right now. Recent activity counts most." },
  { id: "top-week", label: "Top This Week", blurb: "Most likes in the last 7 days." },
  { id: "top-month", label: "Top This Month", blurb: "Most likes in the last 30 days." },
  { id: "top-all-time", label: "Top of All Time", blurb: "Most likes ever." },
  { id: "most-discussed", label: "Most Discussed", blurb: "Most different people commenting in the last 7 days." },
  { id: "most-wanted", label: "Most Wanted", blurb: "The worlds the most people have asked to enter." },
  // Shown only while the Versus feature is on (the app filters on `flag`).
  { id: "versus-ranking", label: "Versus Ranking", blurb: "The worlds people pick most often in head-to-head Versus matches.", flag: "VERSUS" },
] as const;
export type ChartId = (typeof CHARTS)[number]["id"];

export const TRENDING = { like: 4, commenter: 2, remix: 8, view: 0.25, offsetHours: 2, gravity: 1.5 } as const;

/** The Trending score of one prompt. The SQL below computes exactly this. */
export function trendingScore(p: { likes: number; commenters: number; remixes: number; views: number; hoursSincePublish: number }): number {
  const points = TRENDING.like * p.likes + TRENDING.commenter * p.commenters + TRENDING.remix * p.remixes + TRENDING.view * p.views;
  return points / Math.pow(Math.max(0, p.hoursSincePublish) + TRENDING.offsetHours, TRENDING.gravity);
}

export interface ChartRow { id: string; score: number }

export async function chart(db: PrismaClient, id: ChartId, opts: { mature: boolean; genre?: SimGenre; take?: number }): Promise<ChartRow[]> {
  const take = Math.min(Math.max(opts.take ?? 50, 1), 100);
  const mature = opts.mature ? Prisma.empty : Prisma.sql`AND p."rating" <> 'MATURE'`;
  const genre = opts.genre ? Prisma.sql`AND p."genre" = ${opts.genre}::"SimGenre"` : Prisma.empty;
  if (id === "versus-ranking") {
    // Elo rating from Versus, for prompts that have played enough matches to mean something.
    const rows = await db.$queryRaw<{ id: string; score: number }[]>(Prisma.sql`
      SELECT p."id" AS id, e."rating"::float8 AS score
      FROM "EloRating" e JOIN "SimPrompt" p ON p."id" = e."promptId" JOIN "User" u ON u."id" = p."creatorId"
      WHERE e."matches" >= ${ELO.minMatches} AND p."status" = 'LIVE' AND u."status" = 'ACTIVE' ${mature} ${genre}
      ORDER BY e."rating" DESC, e."matches" DESC, p."publishedAt" ASC LIMIT ${take}`);
    return rows.map((r) => ({ id: r.id, score: Number(r.score) }));
  }
  const days = id === "top-week" || id === "most-discussed" ? 7 : id === "top-month" ? 30 : null;
  const since = days ? Prisma.sql`AND x."createdAt" > now() - (${days}::int * interval '1 day')` : Prisma.empty;
  // People other than the creator who have a visible comment on the prompt.
  const commenters = (windowed: boolean) => Prisma.sql`(
    SELECT count(DISTINCT x."authorId") FROM "SimPromptComment" x
    WHERE x."promptId" = p."id" AND x."authorId" <> p."creatorId" AND NOT x."hidden" ${windowed ? since : Prisma.empty})`;
  const likesInWindow = Prisma.sql`(SELECT count(*) FROM "SimPromptLike" x WHERE x."promptId" = p."id" ${since})`;

  const score =
    id === "trending"
      ? Prisma.sql`(${TRENDING.like} * p."likeCount" + ${TRENDING.commenter} * ${commenters(false)} + ${TRENDING.remix} * p."remixCount" + ${TRENDING.view}::float8 * p."viewCount")
          / power(greatest(extract(epoch FROM now() - p."publishedAt") / 3600.0, 0) + ${TRENDING.offsetHours}, ${TRENDING.gravity}::float8)`
      : id === "top-all-time" ? Prisma.sql`p."likeCount"`
      : id === "most-wanted" ? Prisma.sql`p."wantCount"`
      : id === "most-discussed" ? commenters(true)
      : likesInWindow;
  const tiebreak = id === "trending" ? Prisma.sql`p."publishedAt" DESC` : id === "most-wanted" ? Prisma.sql`p."likeCount" DESC, p."publishedAt" ASC` : Prisma.sql`${commenters(false)} DESC, p."publishedAt" ASC`;
  // Window charts list only prompts that earned something in the window.
  const floor = id === "trending" || id === "top-all-time" ? Prisma.empty : Prisma.sql`WHERE r.score > 0`;

  const rows = await db.$queryRaw<{ id: string; score: number }[]>(Prisma.sql`
    SELECT r.id, r.score FROM (
      SELECT p."id" AS id, (${score})::float8 AS score, row_number() OVER (ORDER BY (${score}) DESC, ${tiebreak}) AS n
      FROM "SimPrompt" p JOIN "User" u ON u."id" = p."creatorId"
      WHERE p."status" = 'LIVE' AND u."status" = 'ACTIVE' ${mature} ${genre}
    ) r ${floor} ORDER BY r.n LIMIT ${take}`);
  return rows.map((r) => ({ id: r.id, score: Number(r.score) }));
}
