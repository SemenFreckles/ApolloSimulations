import { prisma } from "@apollo/db";
import { simGenre } from "@apollo/config";
import { DEFAULT_CARD, ogImage } from "@/lib/og";

/**
 * Link-preview image for a prompt. A prompt's words never change once published, so the image
 * can be cached for a long time. Mature, held, removed or deleted prompts, and prompts whose
 * creator is not active, get the generic image: nothing about them is put in a preview.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const p = await prisma.simPrompt.findUnique({
    where: { slug: (await params).slug },
    select: { title: true, logline: true, genre: true, status: true, rating: true, creator: { select: { status: true, profile: { select: { displayName: true, username: true } } } } },
  });
  if (!p || p.status !== "LIVE" || p.rating === "MATURE" || p.creator.status !== "ACTIVE" || !p.creator.profile) return ogImage(DEFAULT_CARD, 300);
  return ogImage({ kicker: simGenre(p.genre).label, title: p.title, text: p.logline, footer: `by ${p.creator.profile.displayName} · @${p.creator.profile.username}` });
}
