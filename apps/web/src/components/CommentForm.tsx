"use client";
import { useActionState, useEffect, useRef } from "react";
import { addComment, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";

export function CommentForm({ gameId, parentId = null, placeholder = "Add a comment" }: { gameId: string; parentId?: string | null; placeholder?: string }) {
  const [state, action] = useActionState<FormState, FormData>(addComment.bind(null, gameId, parentId), {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="space-y-2">
      <textarea name="body" required maxLength={2000} rows={parentId ? 2 : 3} placeholder={placeholder} className="input resize-y" />
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton className="btn btn-primary btn-sm" pendingText="Posting...">{parentId ? "Reply" : "Comment"}</SubmitButton>
      </div>
    </form>
  );
}
