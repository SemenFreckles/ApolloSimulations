import { logAction } from "./moderation";
import type { Contest, PrismaClient } from "@prisma/client";

/**
 * The Monthly Premiere. Months are UTC calendar months. Entries are open from the first of
 * the month until seven days before it ends; voting runs for the final seven days; results
 * are worked out once the month is over. Every function takes `now` so it can be tested.
 */
export const VOTING_DAYS = 7;
export type Phase = "upcoming" | "entries" | "voting" | "closed";
export class PremiereError extends Error {}

export const monthKey = (d: Date): string => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
export const nextMonth = (month: string): string => {
  const [y, m] = month.split("-").map(Number);
  return monthKey(new Date(Date.UTC(y!, m!, 1)));
};

export function contestWindow(month: string): { start: Date; votingStart: Date; end: Date } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new PremiereError("Months are written YYYY-MM.");
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y!, m! - 1, 1));
  const end = new Date(Date.UTC(y!, m!, 1));
  return { start, votingStart: new Date(end.getTime() - VOTING_DAYS * 86400_000), end };
}

export function contestPhase(month: string, now: Date): Phase {
  const w = contestWindow(month);
  return now < w.start ? "upcoming" : now < w.votingStart ? "entries" : now < w.end ? "voting" : "closed";
}

async function open(db: PrismaClient, contestId: string, now: Date, need: Phase): Promise<Contest> {
  const contest = await db.contest.findUnique({ where: { id: contestId } });
  if (!contest) throw new PremiereError("That Premiere does not exist.");
  const phase = contestPhase(contest.month, now);
  if (phase !== need) {
    throw new PremiereError(
      need === "entries" ? (phase === "upcoming" ? "Entries have not opened yet." : "Entries for this Premiere have closed.")
      : phase === "closed" ? "Voting has ended." : "Voting opens for the final seven days of the month.",
    );
  }
  return contest;
}

/** Enters one of your own prompts, published this month, into this month's Premiere. One entry each. */
export async function enterContest(db: PrismaClient, a: { contestId: string; userId: string; promptId: string; now?: Date }) {
  const now = a.now ?? new Date();
  const contest = await open(db, a.contestId, now, "entries");
  const prompt = await db.simPrompt.findUnique({ where: { id: a.promptId } });
  if (!prompt || prompt.creatorId !== a.userId || prompt.status !== "LIVE") throw new PremiereError("You can only enter a live prompt of your own.");
  const w = contestWindow(contest.month);
  if (prompt.publishedAt < w.start || prompt.publishedAt >= w.end) throw new PremiereError(`Only prompts published in ${monthLabel(contest.month)} can enter this Premiere.`);
  if (await db.contestEntry.findUnique({ where: { contestId_creatorId: { contestId: contest.id, creatorId: a.userId } } })) throw new PremiereError("You already have an entry this month. Withdraw it first to enter a different prompt.");
  return db.contestEntry.create({ data: { contestId: contest.id, promptId: prompt.id, creatorId: a.userId } });
}

export async function withdrawEntry(db: PrismaClient, a: { contestId: string; userId: string; now?: Date }): Promise<void> {
  await open(db, a.contestId, a.now ?? new Date(), "entries");
  await db.contestEntry.deleteMany({ where: { contestId: a.contestId, creatorId: a.userId } });
}

/** One vote per account per Premiere. Voting again during the window moves the vote. You cannot vote for yourself. */
export async function castVote(db: PrismaClient, a: { contestId: string; userId: string; entryId: string; deviceKey?: string; now?: Date }) {
  const contest = await open(db, a.contestId, a.now ?? new Date(), "voting");
  const entry = await db.contestEntry.findUnique({ where: { id: a.entryId }, include: { prompt: { select: { status: true } } } });
  if (!entry || entry.contestId !== contest.id || entry.prompt.status !== "LIVE") throw new PremiereError("That entry is not in this Premiere.");
  if (entry.creatorId === a.userId) throw new PremiereError("You can't vote for your own entry.");
  const key = { contestId_userId: { contestId: contest.id, userId: a.userId } };
  return db.contestVote.upsert({ where: key, create: { contestId: contest.id, userId: a.userId, entryId: entry.id, deviceKey: a.deviceKey ?? "" }, update: { entryId: entry.id, deviceKey: a.deviceKey ?? "" } });
}

/**
 * Works out the result of a Premiere whose month is over. Votes from banned accounts and
 * entries that are no longer live don't count. Most votes wins; a tie goes to the prompt
 * published first. A Premiere with no votes has no winner. Safe to call more than once.
 */
export async function finalizeContest(db: PrismaClient, contestId: string, now = new Date()): Promise<{ winnerPromptId: string | null } | null> {
  const contest = await db.contest.findUnique({ where: { id: contestId } });
  if (!contest || contest.finalizedAt || contestPhase(contest.month, now) !== "closed") return null;
  // Claim the job: only one caller gets to finalise.
  if ((await db.contest.updateMany({ where: { id: contestId, finalizedAt: null }, data: { finalizedAt: now } })).count !== 1) return null;

  const entries = await db.contestEntry.findMany({
    where: { contestId, prompt: { status: "LIVE" }, creator: { status: "ACTIVE" } },
    include: { prompt: { select: { id: true, publishedAt: true } }, _count: { select: { votes: { where: { user: { status: "ACTIVE" } } } } } },
  });
  entries.sort((a, b) => b._count.votes - a._count.votes || a.prompt.publishedAt.getTime() - b.prompt.publishedAt.getTime());
  for (const [i, e] of entries.entries()) await db.contestEntry.update({ where: { id: e.id }, data: { finalVotes: e._count.votes, place: i + 1 } });

  const winner = entries[0] && entries[0]._count.votes > 0 ? entries[0] : null;
  if (winner) {
    await db.contest.update({ where: { id: contestId }, data: { winnerId: winner.promptId } });
    // The mark is permanent and is only ever set once.
    await db.simPrompt.updateMany({ where: { id: winner.promptId, premiereWon: null }, data: { premiereWon: contest.month } });
  }
  if (entries.length) {
    await db.notification.createMany({
      data: entries.map((e, i) => ({ userId: e.creatorId, type: winner && i === 0 ? "PREMIERE_WON" : "PREMIERE_RESULT", promptId: e.promptId, data: { month: contest.month, place: i + 1, votes: e._count.votes, entries: entries.length } })),
    });
  }
  await logAction(db, { action: "premiere_finalized", targetType: winner ? "PROMPT" : "CONTEST", targetId: winner?.promptId ?? contestId, reason: `${monthLabel(contest.month)}: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}${winner ? `, won with ${winner._count.votes} ${winner._count.votes === 1 ? "vote" : "votes"}` : ", no winner"}` });
  return { winnerPromptId: winner?.promptId ?? null };
}

/** Finalises every Premiere whose month has ended. Cheap when there is nothing to do. `months` narrows it (used by tests). */
export async function finalizeDue(db: PrismaClient, now = new Date(), months?: string[]): Promise<number> {
  const due = await db.contest.findMany({ where: { finalizedAt: null, month: months ? { in: months.filter((m) => m < monthKey(now)) } : { lt: monthKey(now) } }, select: { id: true } });
  let n = 0;
  for (const c of due) if (await finalizeContest(db, c.id, now)) n++;
  return n;
}

export const previousMonth = (month: string): string => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** The prompt that holds the hero slot on the Worlds home: the winner of last month's Premiere, for this month. */
export async function heroWinner(db: PrismaClient, now = new Date()): Promise<string | null> {
  return (await db.contest.findUnique({ where: { month: previousMonth(monthKey(now)) }, select: { winnerId: true } }))?.winnerId ?? null;
}
