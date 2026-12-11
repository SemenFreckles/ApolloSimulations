import { featureOff } from "@/lib/flags";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITS } from "@apollo/config";
import { prisma } from "@apollo/db";
import { abortMultipartUpload, completeMultipartUpload, enqueueProcessing } from "@apollo/infra";
import { getViewer } from "@/lib/session";
import { sameOrigin } from "@/lib/guard";
import { rateLimit } from "@apollo/infra";

const Body = z.object({ parts: z.array(z.object({ PartNumber: z.number().int().min(1).max(10000), ETag: z.string().min(1).max(100) })).max(200) });

/** Called once every part is in the bucket: stitches the upload together and queues processing. */
export async function POST(req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const off = await featureOff("GAME_UPLOADS");
  if (off) return off;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in to upload a game." }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!(await rateLimit(`uploaddone:${viewer.id}`, 30, 3600))) return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
  const { versionId } = await params;
  const version = await prisma.gameVersion.findUnique({ where: { id: versionId }, include: { game: true } });
  if (!version || version.game.ownerId !== viewer.id) return NextResponse.json({ error: "Upload not found." }, { status: 404 });
  if (version.status !== "UPLOADING" || !version.uploadId) return NextResponse.json({ ok: true });

  const body = Body.safeParse(await req.json().catch(() => null));
  let size: number;
  try {
    size = await completeMultipartUpload(version.uploadKey, version.uploadId, body.success ? body.data.parts : []);
  } catch {
    return NextResponse.json({ error: "The upload didn't finish. Please try again." }, { status: 400 });
  }
  if (size > LIMITS.maxUploadBytes) {
    await abortMultipartUpload(version.uploadKey, version.uploadId);
    await prisma.gameVersion.update({ where: { id: versionId }, data: { status: "FAILED", errorMessage: "That file is larger than the 500 MB limit." } });
    await prisma.game.update({ where: { id: version.gameId }, data: { status: "FAILED" } });
    return NextResponse.json({ error: "That file is larger than the 500 MB limit." }, { status: 400 });
  }
  await prisma.gameVersion.update({ where: { id: versionId }, data: { status: "VALIDATING", uploadId: null } });
  await enqueueProcessing(versionId);
  return NextResponse.json({ ok: true });
}
