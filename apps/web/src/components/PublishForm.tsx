"use client";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import { publishDraftAction } from "@/app/s/actions";
import { ORIGINALS_SHORT, PROMISE_SHORT } from "@/lib/promise";
import { SubmitButton } from "./SubmitButton";
import { HumanCheck } from "./HumanCheck";

export function PublishForm({ draftId, blocked }: { draftId: string; blocked: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(publishDraftAction.bind(null, draftId), {});
  const [agreed, setAgreed] = useState(false);
  return (
    <form action={action} className="card border-sun/40 p-6">
      <h2 className="text-lg font-semibold">Ready to publish?</h2>
      <p className="mt-2 text-[15px] leading-relaxed">
        <strong className="text-sun">Once published, your title, logline, and prompt can never be edited.</strong>{" "}
        <span className="text-dim">Neither can the genre, tags, setting, rating, cover or who it is meant for. Not by you, and not by us. You will still be able to delete the prompt or turn its comments off.</span>
      </p>
      <div className="mt-5 space-y-3 rounded-lg border border-line bg-black/20 p-4 text-sm leading-relaxed">
        <p><strong>Creator Credit Promise.</strong> <span className="text-dim">{PROMISE_SHORT}</span>{" "}<a href="/creator-promise" target="_blank" rel="noreferrer" className="text-sun hover:underline">Read the full promise</a></p>
        <p><strong>Originals only.</strong> <span className="text-dim">{ORIGINALS_SHORT}</span>{" "}<a href="/community-guidelines#copyrighted-worlds" target="_blank" rel="noreferrer" className="text-sun hover:underline">Community Guidelines</a></p>
      </div>
      <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-(--color-sun)" />
        <span>I have read the preview above and I understand this prompt cannot be changed after I publish it.</span>
      </label>
      <HumanCheck resetOn={state} className="mt-4" />
      {(state.error || blocked) && <p role="alert" className="mt-4 text-sm text-danger">{state.error || blocked}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <a href={`/s/drafts/${draftId}`} className="btn">Keep editing</a>
        {agreed && !blocked ? <SubmitButton pendingText="Publishing...">Publish permanently</SubmitButton> : <button type="submit" disabled={!!blocked} className="btn btn-primary opacity-50">Publish permanently</button>}
      </div>
    </form>
  );
}
