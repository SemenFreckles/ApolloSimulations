import { pickPair, prisma } from "@apollo/db";
import { redis } from "@apollo/infra";

export const versusKey = (userId: string) => `versus:pair:${userId}`;

/**
 * The pair this account is currently being asked about. The server issues it and remembers
 * it, so nobody can choose their own match-ups; a judgement is accepted only for this pair.
 */
export async function currentVersusPair(userId: string, mature: boolean): Promise<[string, string] | null> {
  const held = (await redis().get(versusKey(userId)))?.split(":");
  if (held?.length === 2) {
    const [live, judged] = await Promise.all([
      prisma.simPrompt.count({ where: { id: { in: held }, status: "LIVE", creator: { status: "ACTIVE" }, creatorId: { not: userId }, ...(mature ? {} : { rating: { not: "MATURE" } }) } }),
      prisma.versusMatch.findUnique({ where: { userId_pairKey: { userId, pairKey: [...held].sort().join(":") } } }),
    ]);
    if (live === 2 && !judged) return held as [string, string];
  }
  const pair = await pickPair(prisma, userId, mature);
  if (pair) await redis().set(versusKey(userId), pair.join(":"), "EX", 3600);
  else await redis().del(versusKey(userId));
  return pair;
}
