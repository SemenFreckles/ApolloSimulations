"use client";
import { useActionState } from "react";
import { joinWaitlistAction } from "@/app/beta-actions";
import type { FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";
import { HumanCheck } from "./HumanCheck";

export function WaitlistForm() {
  const [state, action] = useActionState<FormState, FormData>(joinWaitlistAction, {});
  if (state.ok) return <p role="status" className="card border-ok/40 p-5 text-sm text-ok">You are on the list. We will email your invite when a place opens.</p>;
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="wl-email">Email address</label>
        <input id="wl-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="input h-12 flex-1" />
        <SubmitButton className="btn btn-primary h-12 shrink-0 px-6" pendingText="Adding...">Join the waitlist</SubmitButton>
      </div>
      <label className="sr-only" htmlFor="wl-note">What would you write? (optional)</label>
      <input id="wl-note" name="note" maxLength={300} placeholder="What world would you write? (optional)" className="input" />
      {/* Not for people. Hidden from sight, from the keyboard and from screen readers. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <HumanCheck resetOn={state} />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <p className="text-xs text-dim">We use your address only to send your invite. See the <a href="/privacy" className="text-sun hover:underline">Privacy Policy</a>.</p>
    </form>
  );
}
