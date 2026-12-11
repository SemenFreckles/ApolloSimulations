import { featureOff } from "@/lib/flags";
import { NextResponse } from "next/server";
import { prisma } from "@apollo/db";
import { getViewer } from "@/lib/session";

/** Live processing status for the uploader (polled by the upload screen and Studio). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const off = await featureOff("GAME_UPLOADS");
  if (off) return off;
  const viewer = await getViewer();
  const { id } = await params;
  const game = await prisma.game.findUnique({
    where: { id },
    include: { versions: { orderBy: { number: "desc" }, take: 1 }, owner: { select: { profile: { select: { username: true } } } } },
  });
  if (!viewer || !game || (game.ownerId !== viewer.id && viewer.role !== "ADMIN")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const v = game.versions[0];
  return NextResponse.json({
    status: game.status,
    visibility: game.visibility,
    versionStatus: v?.status ?? null,
    error: v?.errorMessage ?? null,
    url: `/@${game.owner.profile?.username}/${game.slug}`,
  });
}
