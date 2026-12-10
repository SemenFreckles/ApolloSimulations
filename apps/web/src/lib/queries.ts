import { prisma, type Prisma } from "@apollo/db";
import type { Viewer } from "./session";

export const cardSelect = {
  id: true, slug: true, title: true, coverKey: true, genre: true, playCount: true, likeCount: true,
  totalPlaySeconds: true, madeWithAi: true, rating: true, publishedAt: true, orientation: true,
  currentVersion: { select: { thumbnailKey: true } },
  owner: { select: { profile: { select: { username: true, displayName: true, avatarKey: true } } } },
} satisfies Prisma.GameSelect;

export type GameCardData = Prisma.GameGetPayload<{ select: typeof cardSelect }>;

/** Games anyone may discover. Mature games are only listed for signed-in users. */
export function listedWhere(viewer: Viewer | null): Prisma.GameWhereInput {
  return {
    status: "LIVE",
    visibility: "PUBLIC",
    owner: { status: "ACTIVE" },
    ...(viewer ? {} : { rating: { not: "MATURE" } }),
  };
}

export function listGames(viewer: Viewer | null, where: Prisma.GameWhereInput, orderBy: Prisma.GameOrderByWithRelationInput[], take = 12) {
  return prisma.game.findMany({ where: { AND: [listedWhere(viewer), where] }, orderBy, take, select: cardSelect });
}

/** Search by title/description (full-text + prefix), tag, genre and creator. */
export async function searchGames(viewer: Viewer | null, q: string): Promise<GameCardData[]> {
  const term = q.trim().slice(0, 80);
  if (!term) return [];
  const like = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT g.id
    FROM "Game" g
    JOIN "Profile" p ON p."userId" = g."ownerId"
    WHERE to_tsvector('english', g."title" || ' ' || g."description") @@ websearch_to_tsquery('english', ${term})
       OR g."title" ILIKE ${like}
       OR g."genre" ILIKE ${term}
       OR p."username" ILIKE ${like}
       OR p."displayName" ILIKE ${like}
       OR EXISTS (SELECT 1 FROM "GameTag" gt JOIN "Tag" t ON t.id = gt."tagId" WHERE gt."gameId" = g.id AND t."slug" ILIKE ${like})
    ORDER BY ts_rank(to_tsvector('english', g."title" || ' ' || g."description"), websearch_to_tsquery('english', ${term})) DESC, g."playCount" DESC
    LIMIT 60`;
  if (rows.length === 0) return [];
  const games = await listGames(viewer, { id: { in: rows.map((r) => r.id) } }, [], 60);
  const order = new Map(rows.map((r, i) => [r.id, i]));
  return games.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}
