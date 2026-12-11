"use client";
import { useOptimistic, useState, useTransition } from "react";
import { toggleEnterInterest } from "@/app/s/actions";

/** The public sentence under the button. Also used where the count is shown without the button. */
export const wantText = (n: number): string =>
  n === 0 ? "Be the first to ask to enter this world." : `${n.toLocaleString("en")} ${n === 1 ? "person wants" : "people want"} to enter this world.`;

/**
 * "Notify me when enterable." One per account per prompt. The count is public and ranks the
 * Most Wanted chart.
 */
export function EnterButton({ promptId, wanted, count, signedIn, own }: { promptId: string; wanted: boolean; count: number; signedIn: boolean; own: boolean }) {
  const [state, setOptimistic] = useOptimistic({ wanted, count }, (s) => ({ wanted: !s.wanted, count: Math.max(0, s.count + (s.wanted ? -1 : 1)) }));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <section className="card mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-sun/30 bg-sun/5 p-5" aria-label="Ask to enter this world">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-semibold" aria-live="polite">{wantText(state.count)}</p>
        <p className="mt-1 text-sm text-dim">{own ? "This is your prompt. This is how many people have asked to be told if it becomes a simulation they can enter." : state.wanted ? "We will tell you if this world becomes a simulation you can enter." : "This world cannot be entered yet. Ask to be told if it becomes a simulation you can step into."}</p>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </div>
      {own ? null : !signedIn ? <a href="/signin" className="btn btn-primary">Notify me when enterable</a> : (
        <button
          type="button" aria-pressed={state.wanted} disabled={pending} className={`btn ${state.wanted ? "border-sun/60 text-sun" : "btn-primary"}`}
          onClick={() => start(async () => {
            setError("");
            setOptimistic(null);
            const res = await toggleEnterInterest(promptId);
            if (res.error) setError(res.error);
          })}
        >
          {state.wanted ? "✓ You will be notified" : "Notify me when enterable"}
        </button>
      )}
    </section>
  );
}
