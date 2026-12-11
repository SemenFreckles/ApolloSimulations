import Link from "next/link";
import { BRAND, flagDefault } from "@apollo/config";
import { chartPrompts, listPrompts } from "@/lib/prompts";
import { PromptCard } from "./PromptCard";
import { WaitlistForm } from "./WaitlistForm";

const STEPS = [
  { title: "Write the blueprint", text: "Describe a place and a moment in enough detail that someone could step into it: the setting, the people, the rules, what it feels like to be there. A guided builder and starter templates help." },
  { title: "Publish it for good", text: "Publishing is permanent. Nobody can edit a published prompt, not you and not us, so what people respond to is always what is there." },
  { title: "See which worlds people want", text: "Readers like, discuss and remix prompts, and ask to be told when a world can be entered. The charts show which ones people want most." },
];

/** The public front page while the product is in private beta: what it is, six prompts, and the waitlist. */
export async function Landing() {
  const open = flagDefault("PUBLIC_SIGNUP");
  // Six prompts to show: hand-picked ones first, then the best liked. Never Mature.
  const picked = await listPrompts(false, { featured: true }, [{ likeCount: "desc" }], 6);
  const rest = picked.length < 6 ? (await chartPrompts("top-all-time", false, { take: 12 })).map((r) => r.prompt).filter((p) => !picked.some((x) => x.id === p.id)) : [];
  const showcase = [...picked, ...rest].slice(0, 6);
  return (
    <div>
      <section className="mx-auto max-w-3xl pb-6 pt-10 text-center sm:pt-16">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-sun">{open ? BRAND.name : `${BRAND.name} · Private beta`}</p>
        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">Write the world you want to live in.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-dim text-balance">{BRAND.name} is where people write, publish and share {BRAND.items}: detailed blueprints for places and moments worth stepping into. The best ones are the worlds we want to build.</p>
        <div id="waitlist" className="mx-auto mt-9 max-w-xl scroll-mt-24 text-left">
          {open ? (
            <div className="flex flex-wrap justify-center gap-3"><Link href="/signin" className="btn btn-primary h-12 px-6">Create an account</Link><Link href="/s" className="btn h-12 px-6">Browse {BRAND.section.toLowerCase()}</Link></div>
          ) : (
            <>
              <WaitlistForm />
              <p className="mt-4 text-center text-sm text-dim">Have an invite? <Link href="/signin" className="text-sun hover:underline">Sign in</Link> · <Link href="/s" className="text-sun hover:underline">Browse what people have written</Link></p>
            </>
          )}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="how">
        <h2 id="how" className="section-title mb-5">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-6">
              <p className="grid h-8 w-8 place-items-center rounded-full bg-sun/15 text-sm font-semibold text-sun" aria-hidden>{i + 1}</p>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-dim">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {showcase.length > 0 && (
        <section className="mt-16" aria-labelledby="showcase">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 id="showcase" className="section-title">Worlds people have written</h2>
            <Link href="/s" className="shrink-0 text-sm text-dim hover:text-ink">See all</Link>
          </div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {showcase.map((p) => <PromptCard key={p.id} prompt={p} />)}
          </div>
        </section>
      )}

      <section className="mt-16 grid gap-4 md:grid-cols-3" aria-label="What we promise creators">
        <div className="card p-6"><h3 className="font-semibold">You keep what you make</h3><p className="mt-2 text-sm leading-relaxed text-dim">You own your prompts. Publishing lets us display them, share them and develop them into simulations. <Link href="/terms" className="text-sun hover:underline">Terms</Link></p></div>
        <div className="card p-6"><h3 className="font-semibold">Credit is permanent</h3><p className="mt-2 text-sm leading-relaxed text-dim">If a simulation is ever built from a prompt, its creator and everyone in its remix chain are credited in it, visibly and for good. <Link href="/creator-promise" className="text-sun hover:underline">Creator Credit Promise</Link></p></div>
        <div className="card p-6"><h3 className="font-semibold">Originals only</h3><p className="mt-2 text-sm leading-relaxed text-dim">Original worlds and real history. Nothing built on someone else&apos;s franchise. <Link href="/community-guidelines" className="text-sun hover:underline">Community Guidelines</Link></p></div>
      </section>
    </div>
  );
}
