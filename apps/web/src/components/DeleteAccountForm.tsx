"use client";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import { requestAccountDeletion } from "@/app/account-actions";
import { SubmitButton } from "./SubmitButton";

export function DeleteAccountForm({ username, graceDays }: { username: string; graceDays: number }) {
  const [state, action] = useActionState<FormState, FormData>(requestAccountDeletion, {});
  // Held in state so a mistake (a mistyped username) does not clear the form.
  const [typed, setTyped] = useState("");
  const [understood, setUnderstood] = useState(false);
  return (
    <details className="card border-danger/30">
      <summary className="cursor-pointer p-5 font-medium text-danger">Delete my account</summary>
      <form action={action} className="space-y-4 border-t border-line p-5 text-sm">
        <ul className="list-disc space-y-1.5 pl-5 text-dim marker:text-dim">
          <li><strong className="text-ink">Straight away:</strong> your profile, prompts and comments are hidden from everyone.</li>
          <li><strong className="text-ink">For {graceDays} days:</strong> you can sign in and cancel. Everything comes back as it was.</li>
          <li><strong className="text-ink">After {graceDays} days:</strong> your account, published prompts, drafts, comments, likes and personal details are erased for good.</li>
          <li>Remixes other people made of your prompts stay up, and will say they were remixed from a prompt that was deleted.</li>
        </ul>
        <div>
          <label className="label" htmlFor="del-confirm">Type your username to confirm</label>
          <input id="del-confirm" name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} required autoComplete="off" placeholder={username} className="input" />
        </div>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="understand" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} required className="mt-0.5 h-4 w-4 accent-(--color-sun)" />
          <span>I understand that after {graceDays} days this cannot be undone.</span>
        </label>
        {state.error && <p role="alert" className="text-danger">{state.error}</p>}
        <SubmitButton className="btn btn-danger" pendingText="Scheduling...">Delete my account</SubmitButton>
      </form>
    </details>
  );
}
