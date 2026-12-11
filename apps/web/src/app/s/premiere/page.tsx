import { BRAND } from "@apollo/config";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { contestPhase, contestWindow, finalizeDue, monthKey, monthLabel, prisma } from "@apollo/db";
import { withdrawPremiereEntry } from "@/app/s/actions";
import { PromptCard } from "@/components/PromptCard";
import { EnterPremiereForm, VoteButton } from "@/components/PremiereControls";
import { HumanGate } from "@/components/HumanGate";
import { SubmitButton } from "@/components/SubmitButton";
import { worldsNow } from "@/lib/clock";
import { getViewer } from "@/lib/session";
import { matureOk, promptCard, visibleWhere } from "@/lib/prompts";

export const metadata: Metadata = { title: "Monthly Premiere", description: "One theme a month. Enter a prompt, vote in the final week, and the winner takes the top of the home page." };

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
function hashOrder(a: string, seed: string): number {
  let h = 2166136261;
  for (const ch of a + seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export default async function PremierePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const now = worldsNow();
  await finalizeDue(prisma, now);
  const viewer = await getViewer();
  const mature = await matureOk(viewer);
  const wanted = (await searchParams).month;
  const month = wanted && /^\d{4}-(0[1-9]|1[0-2])$/.test(wanted) ? wanted : monthKey(now);
  const contest = await prisma.contest.findUnique({ where: { month } });
  if (!contest && wanted) notFound();

  const head = (
    <><HumanGate what="vote" />
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / Monthly Premiere</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Monthly Premiere</h1>
      </div>
      <Link href="/s/premiere/hall-of-fame" className="btn">Hall of Fame</Link>
    </div></>
  );
  if (!contest) {
    return <div className="mx-auto max-w-4xl">{head}<p className="card mt-8 p-12 text-center text-dim">The theme for {monthLabel(month)} has not been announced yet.</p></div>;
  }

  const phase = contestPhase(contest.month, now);
  const w = contestWindow(contest.month);
  const done = !!contest.finalizedAt;
  const entries = await prisma.contestEntry.findMany({
    where: { contestId: contest.id, prompt: visibleWhere(mature) },
    include: { prompt: { select: promptCard } },
    orderBy: done ? [{ place: "asc" }] : [{ createdAt: "asc" }],
  });
  // While voting is open, everyone sees the entries in a different order and nobody sees the counts.
  if (!done) entries.sort((a, b) => hashOrder(a.id, viewer?.id ?? "anon") - hashOrder(b.id, viewer?.id ?? "anon"));
  const [mine, myVote, eligible] = viewer ? await Promise.all([
    prisma.contestEntry.findUnique({ where: { contestId_creatorId: { contestId: contest.id, creatorId: viewer.id } }, include: { prompt: { select: { title: true } } } }),
    prisma.contestVote.findUnique({ where: { contestId_userId: { contestId: contest.id, userId: viewer.id } } }),
    phase === "entries" ? prisma.simPrompt.findMany({ where: { creatorId: viewer.id, status: "LIVE", publishedAt: { gte: w.start, lt: w.end } }, select: { id: true, title: true }, orderBy: { publishedAt: "desc" } }) : [],
  ]) : [null, null, []];
  const steps = [
    { id: "entries", label: "Entries open", when: `${day(w.start)} to ${day(new Date(w.votingStart.getTime() - 1))}` },
    { id: "voting", label: "Voting", when: `${day(w.votingStart)} to ${day(new Date(w.end.getTime() - 1))}` },
    { id: "closed", label: "Results", when: `from ${day(w.end)}` },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      {head}
      <section className="card mt-8 overflow-hidden bg-gradient-to-br from-[#2a2110] via-panel to-panel p-6 sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-sun">{monthLabel(contest.month)} · this month&apos;s theme</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{contest.theme}</h2>
        {contest.description && <p className="mt-3 max-w-2xl text-dim">{contest.description}</p>}
        <ol className="mt-6 grid gap-2 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.id} aria-current={s.id === phase ? "step" : undefined} className={`rounded-xl border p-3 text-sm ${s.id === phase ? "border-sun/60 bg-sun/10" : "border-line"}`}>
              <span className={`font-medium ${s.id === phase ? "text-sun" : ""}`}>{s.label}{s.id === phase ? " · now" : ""}</span>
              <span className="block text-xs text-dim">{s.when} (UTC)</span>
            </li>
          ))}
        </ol>
      </section>

      {phase === "entries" && (
        <section className="card mt-6 p-5">
          <h2 className="font-semibold">Enter</h2>
          <p className="mt-1 text-sm text-dim">One entry each: a prompt of yours published in {monthLabel(contest.month)}. You can swap it until entries close on {day(new Date(w.votingStart.getTime() - 1))}.</p>
          <div className="mt-4">
            {!viewer ? <Link href="/signin" className="btn btn-primary">Sign in to enter</Link>
              : mine ? (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span>Your entry: <strong>{mine.prompt.title}</strong></span>
                  <form action={withdrawPremiereEntry.bind(null, contest.id)}><SubmitButton className="btn btn-sm" pendingText="Withdrawing...">Withdraw</SubmitButton></form>
                </div>
              ) : eligible.length ? <EnterPremiereForm contestId={contest.id} eligible={eligible} />
              : <p className="text-sm">You have not published a prompt this month yet. <Link href="/s/new" className="text-sun hover:underline">Write one for the theme</Link>.</p>}
          </div>
        </section>
      )}
      {phase === "voting" && <p className="card mt-6 p-4 text-sm text-dim">Voting is open until {day(new Date(w.end.getTime() - 1))}. You have one vote and can move it until then. Vote counts stay hidden until the results.</p>}
      {phase === "closed" && !contest.winnerId && done && <p className="card mt-6 p-4 text-sm text-dim">This Premiere ended without any votes, so there is no winner.</p>}

      <h2 className="section-title mb-5 mt-10">{done ? "Results" : `Entries (${entries.length})`}</h2>
      {entries.length === 0 ? <p className="card p-12 text-center text-dim">{phase === "entries" ? "No entries yet. Be the first." : "There were no entries."}</p> : (
        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((e) => (
            <div key={e.id}>
              <PromptCard prompt={e.prompt} />
              <div className="relative z-10 mt-3 flex items-center gap-3 text-sm">
                {done ? (
                  <span className={e.place === 1 && contest.winnerId ? "font-semibold text-sun" : "text-dim"}>{e.place === 1 && contest.winnerId ? "★ Winner" : `#${e.place}`} · {e.finalVotes} {e.finalVotes === 1 ? "vote" : "votes"}</span>
                ) : phase === "voting" ? (
                  <VoteButton contestId={contest.id} entryId={e.id} voted={myVote?.entryId === e.id} signedIn={!!viewer} own={e.creatorId === viewer?.id} />
                ) : e.creatorId === viewer?.id ? <span className="badge">Your entry</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
