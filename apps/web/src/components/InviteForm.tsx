"use client";
import { useActionState, useState } from "react";
import { adminCreateInvites, type InviteFormState } from "@/app/beta-actions";
import { SubmitButton } from "./SubmitButton";

/** Copies text and says so for a moment. */
export function CopyButton({ text, label = "Copy", className = "btn btn-sm" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

export function InviteForm({ base }: { base: string }) {
  const [state, action] = useActionState<InviteFormState, FormData>(adminCreateInvites, {});
  return (
    <div className="card p-5">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1"><label className="label" htmlFor="inv-label">Label</label><input id="inv-label" name="label" required maxLength={80} placeholder="Who are these for?" className="input" /></div>
        <div className="w-28"><label className="label" htmlFor="inv-count">Codes</label><input id="inv-count" name="count" type="number" min={1} max={500} defaultValue={10} required className="input" /></div>
        <div className="w-32"><label className="label" htmlFor="inv-uses">Uses per code</label><input id="inv-uses" name="maxUses" type="number" min={1} max={10000} defaultValue={1} required className="input" /></div>
        <div className="w-36"><label className="label" htmlFor="inv-days">Expires</label><select id="inv-days" name="days" defaultValue="0" className="input"><option value="0">Never</option><option value="7">In 7 days</option><option value="30">In 30 days</option><option value="90">In 90 days</option></select></div>
        <SubmitButton pendingText="Creating...">Create codes</SubmitButton>
      </form>
      {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
      {state.codes && (
        <div role="status" className="mt-5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ok">Created {state.codes.length} {state.codes.length === 1 ? "code" : "codes"} for &quot;{state.label}&quot;.</p>
            <div className="flex gap-2">
              <CopyButton text={state.codes.join("\n")} label="Copy codes" />
              <CopyButton text={state.codes.map((c) => `${base}/invite/${c}`).join("\n")} label="Copy links" />
            </div>
          </div>
          <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-black/30 p-3 font-mono text-xs leading-relaxed">{state.codes.join("\n")}</pre>
        </div>
      )}
    </div>
  );
}
