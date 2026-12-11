import { featureOff } from "@/lib/flags";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import { getViewer } from "@/lib/session";

const Body = z.union([
  z.object({ gameId: z.string().min(1) }),
  z.object({ playId: z.string().min(1), seconds: z.number().int().min(0).max(4 * 3600) }),
]);

/** Starts a play session, or records how long an existing one has lasted (heartbeat / page close). */
export async function POST(req: Request) {
  const off = await featureOff("GAME_UPLOADS");
  if (off) return off;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

  if ("gameId" in parsed.data) {
    if (!(await rateLimit(`play:${ip}`, 60, 60))) return NextResponse.json({ error: "Slow down" }, { status: 429 });
    const viewer = await getViewer();
    const game = await prisma.game.findUnique({ where: { id: parsed.data.gameId }, select: { id: true, status: true, currentVersionId: true } });
    if (!game || game.status !== "LIVE") return NextResponse.json({ error: "Not found" }, { status: 404 });
    const [play] = await prisma.$transaction([
      prisma.play.create({ data: { gameId: game.id, versionId: game.currentVersionId, userId: viewer?.id } }),
      prisma.game.update({ where: { id: game.id }, data: { playCount: { increment: 1 } } }),
    ]);
    return NextResponse.json({ playId: play.id });
  }

  const { playId, seconds } = parsed.data;
  const play = await prisma.play.findUnique({ where: { id: playId } });
  if (!play) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // A session can't have lasted longer than the wall-clock time since it started.
  const cap = Math.ceil((Date.now() - play.startedAt.getTime()) / 1000) + 5;
  const next = Math.min(seconds, cap);
  const delta = next - play.durationSec;
  if (delta > 0) {
    await prisma.$transaction([
      prisma.play.update({ where: { id: playId }, data: { durationSec: next, endedAt: new Date() } }),
      prisma.game.update({ where: { id: play.gameId }, data: { totalPlaySeconds: { increment: delta } } }),
    ]);
  }
  return NextResponse.json({ ok: true });
}
