import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * Versus: two prompts, "which world would you rather live in?". Each answer is one Elo match.
 * The Most Wanted chart ranks prompts by rating once they have played enough matches.
 */
export const ELO = { start: 1500, k: 24, minMatches: 10 } as const;
export class VersusError extends Error {}

export const pairKey = (a: string, b: string): string => [a, b].sort().join(":");

/** New ratings after `winner` beats `loser`. The winner gains exactly what the loser gives up. */
export function eloUpdate(winner: number, loser: number): { winner: number; loser: number; delta: number } {
  const expected = 1 / (1 + Math.pow(10, (loser - winner) / 400));
  const delta = ELO.k * (1 - expected);
  return { winner: winner + delta, loser: loser - delta, delta };
}

/**
 * Two prompts this account may judge: live, visible to them, not their own, and not a pair
 * they have already judged. Prompts with fewer matches are preferred so new ones get rated.
 */
export async function pickPair(db: PrismaClient, userId: string, mature: boolean): Promise<[string, string] | null> {
  const rows = await db.$queryRaw<{ id: string; matches: number }[]>(Prisma.sql`
    SELECT p."id", COALESCE(e."matches", 0)::int AS matches
    FROM "SimPrompt" p JOIN "User" u ON u."id" = p."creatorId" LEFT JOIN "EloRating" e ON e."promptId" = p."id"
    WHERE p."status" = 'LIVE' AND u."status" = 'ACTIVE' AND p."creatorId" <> ${userId} ${mature ? Prisma.empty : Prisma.sql`AND p."rating" <> 'MATURE'`}
    ORDER BY random() LIMIT 60`);
  if (rows.length < 2) return null;
  const judged = new Set((await db.versusMatch.findMany({ where: { userId }, select: { pairKey: true } })).map((m) => m.pairKey));
  const byNeed = [...rows].sort((a, b) => a.matches - b.matches);
  for (const a of byNeed) {
    for (const b of rows) if (b.id !== a.id && !judged.has(pairKey(a.id, b.id))) return Math.random() < 0.5 ? [a.id, b.id] : [b.id, a.id];
  }
  return null;
}

/** Records one judgement and moves both ratings. An account can judge a given pair only once. */
export async function recordMatch(db: PrismaClient, a: { userId: string; winnerId: string; loserId: string }): Promise<{ delta: number }> {
  if (a.winnerId === a.loserId) throw new VersusError("Pick between two different prompts.");
  const prompts = await db.simPrompt.findMany({ where: { id: { in: [a.winnerId, a.loserId] }, status: "LIVE" }, select: { id: true, creatorId: true } });
  if (prompts.length !== 2) throw new VersusError("One of those prompts is no longer available.");
  if (prompts.some((p) => p.creatorId === a.userId)) throw new VersusError("You can't judge a match that includes your own prompt.");
  const key = pairKey(a.winnerId, a.loserId);
  try {
    return await db.$transaction(async (tx) => {
      await tx.versusMatch.create({ data: { userId: a.userId, pairKey: key, winnerId: a.winnerId, loserId: a.loserId } });
      const w = await tx.eloRating.upsert({ where: { promptId: a.winnerId }, create: { promptId: a.winnerId }, update: {} });
      const l = await tx.eloRating.upsert({ where: { promptId: a.loserId }, create: { promptId: a.loserId }, update: {} });
      const next = eloUpdate(w.rating, l.rating);
      await tx.eloRating.update({ where: { promptId: a.winnerId }, data: { rating: next.winner, matches: { increment: 1 }, wins: { increment: 1 } } });
      await tx.eloRating.update({ where: { promptId: a.loserId }, data: { rating: next.loser, matches: { increment: 1 } } });
      return { delta: next.delta };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new VersusError("You have already judged this pair.");
    throw e;
  }
}
