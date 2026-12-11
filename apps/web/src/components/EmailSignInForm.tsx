"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { emailSignIn } from "@/app/guard-actions";
import { HumanCheck } from "./HumanCheck";
import { SubmitButton } from "./SubmitButton";

export function EmailSignInForm() {
  const [state, action] = useActionState<FormState, FormData>(emailSignIn, {});
  return (
    <form className="space-y-3 pt-2" action={action}>
      <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" aria-label="Email address" className="input" />
      <HumanCheck resetOn={state} />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingText="Sending link...">Email me a sign-in link</SubmitButton>
    </form>
  );
}
