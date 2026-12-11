import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { __apolloPrisma?: PrismaClient };
export const prisma: PrismaClient = (g.__apolloPrisma ??= new PrismaClient());

export * from "@prisma/client";

/**
 * Marks a game as published the first time it is both playable and public, and tells the
 * creator's followers. Safe to call repeatedly.
 */
export async function publishIfReady(gameId: string) {
  const game = await prisma.game.findUnique({ where: { id: gameId } });
  if (!game || game.publishedAt || game.status !== "LIVE" || game.visibility !== "PUBLIC") return;
  const updated = await prisma.game.updateMany({ where: { id: gameId, publishedAt: null }, data: { publishedAt: new Date() } });
  if (updated.count === 0) return;
  const followers = await prisma.follow.findMany({ where: { followingId: game.ownerId }, select: { followerId: true } });
  if (followers.length) {
    await prisma.notification.createMany({
      data: followers.map((f) => ({ userId: f.followerId, type: "NEW_GAME", actorId: game.ownerId, gameId })),
    });
  }
}
export * from "./simprompt";
export * from "./simrank";
export * from "./moderation";
export * from "./premiere";
export * from "./versus";
export * from "./beta";
export * from "./account";
export * from "./claude";
export * from "./digest";
export * from "./metrics";
