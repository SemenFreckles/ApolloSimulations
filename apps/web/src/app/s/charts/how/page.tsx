import { BRAND } from "@apollo/config";
import Link from "next/link";
import { TRENDING } from "@apollo/db";
import { featureOn } from "@/lib/flags";
import { visibleCharts } from "@/lib/prompts";
import { getViewer } from "@/lib/session";

export const metadata = { title: "How charts work" };

export default async function HowChartsWork() {
  const T = TRENDING;
  const viewer = await getViewer();
  const charts = visibleCharts(viewer), versus = featureOn("VERSUS", viewer), premiere = featureOn("PREMIERE", viewer);
  return (
    <div className="mx-auto max-w-2xl text-[16px] leading-relaxed">
      <p className="text-sm text-dim"><Link href="/s" className="hover:text-ink">{BRAND.section}</Link> / <Link href="/s/charts/trending" className="hover:text-ink">Charts</Link></p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">How charts work</h1>
      <p className="mt-4 text-dim">Charts are worked out from what people actually do, with fixed rules that are the same for everyone. Nothing is hand-picked except the Featured slots at the top of the home page.</p>

      <h2 className="mt-10 text-xl font-semibold">Trending</h2>
      <p className="mt-3">Each prompt earns points, and the points fade as the prompt gets older:</p>
      <p className="card mt-4 overflow-x-auto p-4 font-mono text-sm">
        score = ({T.like} × likes + {T.commenter} × commenters + {T.remix} × remixes + {T.view} × views) ÷ (hours since publishing + {T.offsetHours})<sup>{T.gravity}</sup>
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-6 marker:text-dim">
        <li><strong>Commenters</strong> means different people who commented, not the number of comments. The creator does not count, and neither do hidden comments.</li>
        <li><strong>Views</strong> count once per person per day, and never the creator&apos;s own.</li>
        <li>A remix is worth the most because it means someone wanted the world enough to build on it.</li>
        <li>Ties go to the newer prompt.</li>
      </ul>

      <h2 className="mt-10 text-xl font-semibold">Top charts</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6 marker:text-dim">
        <li><strong>Top This Week</strong> and <strong>Top This Month</strong> count likes given in the last 7 or 30 days. A like that is taken back stops counting.</li>
        <li><strong>Top of All Time</strong> counts every like.</li>
        <li>Ties go to the prompt with more commenters, then to the one published first.</li>
      </ul>

      <h2 className="mt-10 text-xl font-semibold">Most Discussed</h2>
      <p className="mt-3">Different people who commented in the last 7 days, with the same rules for who counts.</p>

      <h2 className="mt-10 text-xl font-semibold">Most Wanted</h2>
      <p className="mt-3">Every prompt has a &quot;Notify me when enterable&quot; button. Pressing it asks us to tell you if that world ever becomes a simulation you can step into. Most Wanted ranks prompts by how many people have asked.</p>
      <ul className="mt-3 list-disc space-y-2 pl-6 marker:text-dim">
        <li>One request per account per prompt. Taking it back stops it counting.</li>
        <li>You cannot ask for your own prompt.</li>
        <li>The count is public and is shown on the prompt&apos;s page.</li>
        <li>Ties go to the prompt with more likes, then to the one published first.</li>
      </ul>

      {versus && <>
      <h2 className="mt-10 text-xl font-semibold">Versus Ranking</h2>
      <p className="mt-3">Built from <Link href="/s/versus" className="text-sun hover:underline">Versus</Link>, where you are shown two worlds and pick the one you would rather live in. Each pick is a match, scored the way chess ratings are.</p>
      <ul className="mt-3 list-disc space-y-2 pl-6 marker:text-dim">
        <li>Every world starts at 1500. Winning moves it up and losing moves it down, by more when the result is a surprise (at most 24 points a match).</li>
        <li>A world is listed once it has played 10 matches.</li>
        <li>Pairs are dealt to you, not chosen by you. You never see your own worlds, and never the same pair twice.</li>
      </ul>

      </>}
      {premiere && <>
      <h2 className="mt-10 text-xl font-semibold">Monthly Premiere</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6 marker:text-dim">
        <li>One theme a month. You can enter one prompt, and it must be one you published that month.</li>
        <li>Entries close seven days before the month ends. Voting runs for those last seven days. Months follow UTC.</li>
        <li>One vote per account, which you can move until voting closes. You cannot vote for your own entry. Counts stay hidden until the results.</li>
        <li>Most votes wins. A tie goes to the entry that was published first. Votes from banned accounts are not counted.</li>
        <li>The winner keeps a permanent Premiere Winner mark, joins the Hall of Fame, and leads the home page for the following month.</li>
      </ul>

      </>}
      <h2 className="mt-10 text-xl font-semibold">For every chart</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6 marker:text-dim">
        <li>Each chart can be narrowed to one genre.</li>
        <li>Only one like per account counts, and accounts need a confirmed email to like or comment.</li>
        <li>Deleted and removed prompts leave the charts at once. Mature prompts appear only for signed-in adults.</li>
      </ul>
      <p className="mt-8 flex flex-wrap gap-2">{charts.map((c) => <Link key={c.id} href={`/s/charts/${c.id}`} className="chip">{c.label}</Link>)}</p>
    </div>
  );
}
