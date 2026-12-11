import { cookies } from "next/headers";
import { CHARTS, chart, prisma, type ChartId, type Prisma, type SimGenre } from "@apollo/db";
import { cache } from "react";
import { MATURE_AGE, ageOn } from "@apollo/config";
import { featureOn } from "./flags";
import { getViewer, type Viewer } from "./session";

/** Whether the account's date of birth makes its holder an adult. */
export const isAdult = (viewer: Pick<Viewer, "birthDate"> | null): boolean => !!viewer?.birthDate && ageOn(viewer.birthDate) >= MATURE_AGE;

/**
 * Mature prompts are shown only to signed-in accounts whose date of birth makes them 18 or
 * older and who have also confirmed it on this device.
 */
export async function matureOk(viewer: Viewer | null): Promise<boolean> {
  return isAdult(viewer) && (await cookies()).get("apollo_age_ok")?.value === "1";
}

/** Winner marks and the hero slot belong to the Monthly Premiere and are hidden with it. */
export const premiereShown = cache(async (): Promise<boolean> => featureOn("PREMIERE", await getViewer()));

/** What a visitor may be shown in lists: live prompts, without Mature unless they may see it. */
export function visibleWhere(mature: boolean): Prisma.SimPromptWhereInput {
  return { status: "LIVE", creator: { status: "ACTIVE" }, ...(mature ? {} : { rating: { not: "MATURE" } }) };
}

export const promptCard = {
  id: true, slug: true, title: true, logline: true, genre: true, era: true, place: true, rating: true, mode: true, coverKey: true,
  publishedAt: true, likeCount: true, commentCount: true, viewCount: true, remixCount: true, parentId: true, premiereWon: true,
  creator: { select: { profile: { select: { username: true, displayName: true, avatarKey: true } } } },
} satisfies Prisma.SimPromptSelect;

export type PromptCardData = Prisma.SimPromptGetPayload<{ select: typeof promptCard }>;

export function listPrompts(mature: boolean, where: Prisma.SimPromptWhereInput, orderBy: Prisma.SimPromptOrderByWithRelationInput[], take = 24) {
  return prisma.simPrompt.findMany({ where: { AND: [visibleWhere(mature), where] }, orderBy, take, select: promptCard });
}

/** A chart as cards, in chart order, each with the number it was ranked by. */
export async function chartPrompts(id: ChartId, mature: boolean, opts: { genre?: SimGenre; take?: number } = {}) {
  const rows = await chart(prisma, id, { mature, ...opts });
  const cards = new Map((await prisma.simPrompt.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: promptCard })).map((c) => [c.id, c]));
  return rows.flatMap((r) => (cards.has(r.id) ? [{ prompt: cards.get(r.id)!, score: r.score }] : []));
}

/** The charts this visitor may see: every chart, less those that belong to a feature that is off. */
export function visibleCharts(viewer: Viewer | null) {
  return CHARTS.filter((c) => !("flag" in c) || featureOn(c.flag, viewer));
}
