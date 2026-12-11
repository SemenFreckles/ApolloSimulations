"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { confirmTotpSetup, regenerateRecovery, verifyTotp, type TwoFactorState } from "./actions";

function Recovery({ codes }: { codes: string[] }) {
  return (
    <div role="status" className="card border-ok/40 p-6 text-sm">
      <h2 className="text-lg font-semibold">Save your recovery codes</h2>
      <p className="mt-2 text-dim">Each code works once if you lose your authenticator. They are shown only now: store them somewhere safe, away from this device.</p>
      <pre className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-black/30 p-4 font-mono text-[15px]">{codes.map((c) => <span key={c}>{c}</span>)}</pre>
      <a href="/admin" className="btn btn-primary mt-5">I have saved them. Open the admin dashboard</a>
    </div>
  );
}

const CodeInput = ({ id, label, hint }: { id: string; label: string; hint?: string }) => (
  <div>
    <label className="label" htmlFor={id}>{label}</label>
    <input id={id} name="code" required autoComplete="one-time-code" inputMode="text" autoCapitalize="none" spellCheck={false} maxLength={20} className="input font-mono tracking-widest" aria-describedby={hint ? `${id}-hint` : undefined} />
    {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-dim">{hint}</p>}
  </div>
);

/**
 * Setup and, once it is on, the status view. One component for both, so the recovery codes
 * returned by the final setup step stay on screen when the page refreshes into its "on" state.
 */
export function SetupPanel({ setup, status }: { setup: React.ReactNode | null; status: React.ReactNode }) {
  const [state, action] = useActionState<TwoFactorState, FormData>(confirmTotpSetup, {});
  if (state.recovery) return <div className="mt-6"><Recovery codes={state.recovery} /></div>;
  if (!setup) return <>{status}</>;
  return (
    <div className="card mt-6 space-y-5 p-6 text-sm">
      {setup}
      <form action={action} className="space-y-4">
        <CodeInput id="setup-code" label="6-digit code from the app" />
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        <SubmitButton pendingText="Checking...">Turn on two-step sign-in</SubmitButton>
      </form>
    </div>
  );
}

export function VerifyForm() {
  const [state, action] = useActionState<FormState, FormData>(verifyTotp, {});
  return (
    <form action={action} className="card space-y-4 p-6">
      <CodeInput id="verify-code" label="Code" hint="The 6-digit code from your authenticator app, or one of your recovery codes." />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingText="Checking...">Continue</SubmitButton>
    </form>
  );
}

export function RegenerateForm() {
  const [state, action] = useActionState<TwoFactorState, FormData>(regenerateRecovery, {});
  if (state.recovery) return <Recovery codes={state.recovery} />;
  return (
    <form action={action} className="space-y-4">
      <CodeInput id="regen-code" label="Current 6-digit code" />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <SubmitButton className="btn" pendingText="Making codes...">Make new recovery codes</SubmitButton>
    </form>
  );
}
