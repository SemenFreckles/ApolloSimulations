"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { completeWelcome } from "@/app/legal-actions";
import { SubmitButton } from "./SubmitButton";
import { HumanCheck } from "./HumanCheck";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function WelcomeForm({ askInvite, invite, askBirthDate, thisYear, docs }: { askInvite: boolean; invite: string; askBirthDate: boolean; thisYear: number; docs: { title: string; path: string; version: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(completeWelcome, {});
  return (
    <form action={action} className="card mt-8 space-y-5 p-6">
      {askInvite && (
        <div>
          <label className="label" htmlFor="w-invite">Invite code</label>
          <input id="w-invite" name="invite" required defaultValue={invite} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX" maxLength={20} className="input font-mono uppercase tracking-wider" />
        </div>
      )}
      {askBirthDate && (
        <fieldset>
          <legend className="label">Date of birth</legend>
          <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
            <select name="day" required aria-label="Day" defaultValue="" className="input"><option value="" disabled>Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
            <select name="month" required aria-label="Month" defaultValue="" className="input"><option value="" disabled>Month</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            <select name="year" required aria-label="Year" defaultValue="" className="input"><option value="" disabled>Year</option>{Array.from({ length: 110 }, (_, i) => <option key={i} value={thisYear - i}>{thisYear - i}</option>)}</select>
          </div>
        </fieldset>
      )}
      {docs.length > 0 && <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-(--color-sun)" />
        <span>
          I have read and agree to the{" "}
          {docs.map((d, i) => <span key={d.path}>{i > 0 && " and the "}<a href={d.path} target="_blank" className="text-sun hover:underline">{d.title}</a></span>)}
.
        </span>
      </label>}
      <HumanCheck resetOn={state} />
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingText="Saving...">{docs.length > 0 ? "Agree and continue" : "Continue"}</SubmitButton>
    </form>
  );
}
