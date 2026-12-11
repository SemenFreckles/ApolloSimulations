import { prisma } from "@apollo/db";
import { BRAND } from "@apollo/config";
import { DEFAULT_CARD, ogImage } from "@/lib/og";

/** Link-preview image for a profile. Accounts that are banned or being deleted get the generic image. */
export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const profile = await prisma.profile.findUnique({
    where: { username: (await params).username.toLowerCase() },
    select: { displayName: true, username: true, bio: true, userId: true, user: { select: { status: true } } },
  });
  if (!profile || profile.user.status !== "ACTIVE") return ogImage(DEFAULT_CARD, 300);
  const prompts = await prisma.simPrompt.count({ where: { creatorId: profile.userId, status: "LIVE", rating: { not: "MATURE" } } });
  return ogImage({
    kicker: "Creator", title: profile.displayName, text: profile.bio || `${profile.displayName} on ${BRAND.name}.`,
    footer: `@${profile.username}${prompts ? ` · ${prompts} ${prompts === 1 ? BRAND.item : BRAND.items}` : ""}`,
  }, 900);
}
