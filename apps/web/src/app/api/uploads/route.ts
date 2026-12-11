import { featureOff } from "@/lib/flags";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LIMITS, slugify } from "@apollo/config";
import { prisma } from "@apollo/db";
import { BundleError, validateUpload } from "@apollo/bundle";
import { createMultipartUpload, presignPart, rateLimit } from "@apollo/infra";
import { getViewer } from "@/lib/session";
import { sameOrigin } from "@/lib/guard";

const Body = z.object({ filename: z.string().min(1).max(200), size: z.number().int().positive() });

/**
 * Starts an upload: creates the draft game + version and returns presigned URLs so the browser
 * sends the file straight to object storage in parts. The file never touches this server.
 */
export async function POST(req: Request) {
  const off = await featureOff("GAME_UPLOADS");
  if (off) return off;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Sign in to upload a game." }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!viewer.emailVerified) return NextResponse.json({ error: "Verify your email address before uploading." }, { status: 403 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  const { filename, size } = parsed.data;

  try {
    validateUpload(filename, size, { ...LIMITS });
  } catch (err) {
    if (err instanceof BundleError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
  if (!(await rateLimit(`upload:${viewer.id}`, LIMITS.uploadsPerHour, 3600))) {
    return NextResponse.json({ error: "You've uploaded a lot in the last hour. Take a short break and try again." }, { status: 429 });
  }

  const title = filename.replace(/\.(html?|zip)$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 80) || "Untitled game";
  const base = slugify(title);
  let slug = base;
  for (let i = 2; await prisma.game.findUnique({ where: { ownerId_slug: { ownerId: viewer.id, slug } } }); i++) slug = `${base}-${i}`;

  // Uploads from new accounts are queued for a moderator to look at.
  const isNew = Date.now() - viewer.createdAt.getTime() < LIMITS.newAccountDays * 86400_000;
  const game = await prisma.game.create({ data: { ownerId: viewer.id, slug, title, flaggedForReview: isNew } });
  const safeName = filename.replace(/[^\w.-]+/g, "_").slice(-80);
  const version = await prisma.gameVersion.create({
    data: { gameId: game.id, number: 1, sourceName: safeName, uploadKey: "", changelog: "Initial release" },
  });
  const uploadKey = `uploads/${game.id}/${version.id}/${safeName}`;
  const uploadId = await createMultipartUpload(uploadKey, "application/octet-stream");
  await prisma.gameVersion.update({ where: { id: version.id }, data: { uploadKey, uploadId } });

  const partCount = Math.ceil(size / LIMITS.partSize);
  const urls = await Promise.all(Array.from({ length: partCount }, (_, i) => presignPart(uploadKey, uploadId, i + 1)));
  return NextResponse.json({ gameId: game.id, versionId: version.id, title, partSize: LIMITS.partSize, urls });
}
