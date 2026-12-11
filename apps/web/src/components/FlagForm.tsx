"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import { adminSetFlag } from "@/app/s/actions";
import { SubmitButton } from "./SubmitButton";

export function FlagForm({ flags }: { flags: { key: string; label: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(adminSetFlag, {});
  return (
    <form action={action} className="card flex flex-wrap items-end gap-3 p-5">
      <div className="min-w-40 flex-1"><label className="label" htmlFor="flag-user">Username</label><input id="flag-user" name="username" required placeholder="username" className="input" /></div>
      <div><label className="label" htmlFor="flag-key">Feature</label><select id="flag-key" name="flag" className="input">{flags.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></div>
      <div><label className="label" htmlFor="flag-state">Set to</label><select id="flag-state" name="state" className="input"><option value="on">On</option><option value="off">Off</option></select></div>
      <SubmitButton pendingText="Saving...">Save</SubmitButton>
      {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="w-full text-sm text-ok">Saved.</p>}
    </form>
  );
}
