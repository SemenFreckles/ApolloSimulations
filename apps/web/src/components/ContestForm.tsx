"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { adminSaveContest } from "@/app/worlds/actions";
import { SubmitButton } from "./SubmitButton";

export function ContestForm({ month, label, theme, description, locked }: { month: string; label: string; theme: string; description: string; locked: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(adminSaveContest, {});
  return (
    <form action={action} className="card space-y-3 p-5">
      <input type="hidden" name="month" value={month} />
      <h3 className="font-semibold">{label}</h3>
      <div>
        <label className="label" htmlFor={`theme-${month}`}>Theme</label>
        <input id={`theme-${month}`} name="theme" required maxLength={80} defaultValue={theme} disabled={!!locked} className="input" placeholder="The night before everything changed" />
      </div>
      <div>
        <label className="label" htmlFor={`desc-${month}`}>What you are asking for</label>
        <textarea id={`desc-${month}`} name="description" maxLength={600} rows={3} defaultValue={description} disabled={!!locked} className="input" />
      </div>
      {locked ? <p className="text-sm text-dim">{locked}</p> : <SubmitButton pendingText="Saving...">{theme ? "Save theme" : "Announce theme"}</SubmitButton>}
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && <p className="text-sm text-ok">Saved.</p>}
    </form>
  );
}
