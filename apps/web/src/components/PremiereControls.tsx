"use client";
import { useActionState, useState, useTransition } from "react";
import type { FormState } from "@/app/actions";
import { enterPremiere, votePremiere } from "@/app/worlds/actions";
import { SubmitButton } from "./SubmitButton";

export function EnterPremiereForm({ contestId, eligible }: { contestId: string; eligible: { id: string; title: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(enterPremiere.bind(null, contestId), {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <select name="promptId" required aria-label="Prompt to enter" className="input h-10 w-full py-0 sm:w-72" defaultValue="">
        <option value="" disabled>Choose one of this month&apos;s prompts</option>
        {eligible.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
      <SubmitButton pendingText="Entering...">Enter the Premiere</SubmitButton>
      {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}

export function VoteButton({ contestId, entryId, voted, signedIn, own }: { contestId: string; entryId: string; voted: boolean; signedIn: boolean; own: boolean }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (own) return <span className="badge">Your entry</span>;
  if (!signedIn) return <a href="/signin" className="btn btn-sm">Sign in to vote</a>;
  return (
    <span>
      <button
        type="button" disabled={pending || voted} aria-pressed={voted}
        className={`btn btn-sm ${voted ? "border-sun/60 text-sun disabled:opacity-100" : "btn-primary"}`}
        onClick={() => start(async () => { setError(""); const r = await votePremiere(contestId, entryId); if (r.error) setError(r.error); })}
      >
        {voted ? "★ Your vote" : pending ? "Voting..." : "Vote for this"}
      </button>
      {error && <span role="alert" className="mt-1 block text-xs text-danger">{error}</span>}
    </span>
  );
}
