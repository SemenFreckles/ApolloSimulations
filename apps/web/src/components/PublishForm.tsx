"use client";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import { publishDraftAction } from "@/app/worlds/actions";
import { SubmitButton } from "./SubmitButton";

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
      <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-(--color-sun)" />
        <span>I have read the preview above and I understand this prompt cannot be changed after I publish it.</span>
      </label>
      {(state.error || blocked) && <p role="alert" className="mt-4 text-sm text-danger">{state.error || blocked}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <a href={`/worlds/drafts/${draftId}`} className="btn">Keep editing</a>
        {agreed && !blocked ? <SubmitButton pendingText="Publishing...">Publish permanently</SubmitButton> : <button type="submit" disabled={!!blocked} className="btn btn-primary opacity-50">Publish permanently</button>}
      </div>
    </form>
  );
}
