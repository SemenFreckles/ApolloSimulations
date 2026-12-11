import { SIM_TEMPLATES, simGenre } from "@apollo/config";
import { createDraft } from "@/app/worlds/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Write a world" };

export default async function NewWorldPage() {
  await requireViewer();
  const templates = SIM_TEMPLATES.filter((t) => t.id !== "blank");
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-semibold tracking-tight">Write a world</h1>
      <p className="mt-3 max-w-2xl text-dim">
        A simulation prompt is a blueprint for a place and a moment: where it is, when it is, what daily life is like, what it looks and sounds and smells like, and what the rules are. Write it as if someone will build exactly what you describe.
      </p>
      <p className="mt-2 max-w-2xl text-sm text-dim">Your draft is private and saves as you type. Nothing is public until you publish, and once you publish it is permanent.</p>

      <h2 className="section-title mt-10">Start from a template</h2>
      <p className="mt-1 text-sm text-dim">Each opens the guided builder with eight sections of prompts to answer. Replace the [bracketed notes] with your world.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {templates.map((t) => {
          const g = simGenre(t.genre);
          return (
            <form key={t.id} action={createDraft.bind(null, t.id, "guided")} className="card flex flex-col p-5" style={{ backgroundImage: `linear-gradient(135deg, ${g.from}, transparent 70%)` }}>
              <span className="text-[11px] font-medium uppercase tracking-[0.25em]" style={{ color: g.to }}>{g.label}</span>
              <h3 className="mt-2 text-lg font-semibold">{t.label}</h3>
              <p className="mt-1 flex-1 text-sm text-dim">{t.blurb}</p>
              <SubmitButton className="btn btn-sm mt-4 w-fit" pendingText="Opening...">Use this template</SubmitButton>
            </form>
          );
        })}
      </div>

      <h2 className="section-title mt-10">Or start blank</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <form action={createDraft.bind(null, "blank", "guided")} className="card flex flex-col p-5">
          <h3 className="text-lg font-semibold">Guided builder</h3>
          <p className="mt-1 flex-1 text-sm text-dim">Eight empty sections, from The Moment to Safety &amp; Comfort, each with a question to answer.</p>
          <SubmitButton className="btn btn-primary btn-sm mt-4 w-fit" pendingText="Opening...">Start guided</SubmitButton>
        </form>
        <form action={createDraft.bind(null, "blank", "freeform")} className="card flex flex-col p-5">
          <h3 className="text-lg font-semibold">Freeform editor</h3>
          <p className="mt-1 flex-1 text-sm text-dim">One empty page and markdown. For people who already know what they want to write.</p>
          <SubmitButton className="btn btn-sm mt-4 w-fit" pendingText="Opening...">Start freeform</SubmitButton>
        </form>
      </div>
      <p className="mt-6 text-sm text-dim">You can switch between the two at any time without losing anything, and ask Claude to help expand any passage while you draft.</p>
    </div>
  );
}
