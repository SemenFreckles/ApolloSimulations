"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { confirmHuman } from "@/app/guard-actions";
import { HumanCheck, useHumanNeeded } from "./HumanCheck";
import { SubmitButton } from "./SubmitButton";

/** Shown before actions that have no form of their own (voting): pass the check once, then carry on. */
export function HumanGate({ what }: { what: string }) {
  const [state, action] = useActionState<FormState, FormData>(confirmHuman, {});
  if (!useHumanNeeded() || state.ok) return null;
  return (
    <form action={action} className="card mb-6 flex flex-wrap items-center gap-4 p-5 text-sm">
      <p className="min-w-0 flex-1 basis-56">Before you {what}, confirm you are a person. You will not be asked again today.</p>
      <HumanCheck resetOn={state} />
      {state.error && <p role="alert" className="w-full text-danger">{state.error}</p>}
      <SubmitButton className="btn btn-primary" pendingText="Checking...">Continue</SubmitButton>
    </form>
  );
}
