"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { saveEmailPrefs } from "@/app/account-actions";
import { SubmitButton } from "./SubmitButton";

export function EmailPrefsForm({ categories }: { categories: { id: string; label: string; hint: string; required: boolean; on: boolean }[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveEmailPrefs, {});
  return (
    <form action={action} className="card space-y-4 p-5 text-sm">
      <fieldset className="space-y-3">
        <legend className="sr-only">Emails you receive</legend>
        {categories.map((c) => (
          <label key={c.id} className={`flex items-start gap-3 ${c.required ? "" : "cursor-pointer"}`}>
            <input type="checkbox" name={c.id} defaultChecked={c.on} disabled={c.required} className="mt-0.5 h-4 w-4 accent-(--color-sun)" />
            <span><span className="font-medium">{c.label}</span><span className="block text-dim">{c.hint}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-dim">Emails are grouped: at most one an hour, and only for things you have not already seen on the site.</p>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <div className="flex items-center gap-3">
        <SubmitButton className="btn" pendingText="Saving...">Save email settings</SubmitButton>
        {state.ok && <span role="status" className="text-ok">Saved.</span>}
      </div>
    </form>
  );
}
