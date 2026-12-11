"use client";
import { useActionState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { FormState } from "@/app/actions";
import { sendFeedback } from "@/app/feedback-actions";
import { SubmitButton } from "./SubmitButton";

/** "Send feedback", in the footer of every page. Opens a small dialog; the message goes to the admin inbox. */
export function FeedbackButton({ signedIn }: { signedIn: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(sendFeedback, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const path = usePathname();
  useEffect(() => { if (state.ok) form.current?.reset(); }, [state]);
  return (
    <>
      <button type="button" className="rounded-full border border-line px-3 py-1.5 text-ink hover:border-dim" onClick={() => dialog.current?.showModal()}>Send feedback</button>
      <dialog ref={dialog} aria-labelledby="fb-title" className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-line bg-panel p-0 text-ink backdrop:bg-black/70">
        <form ref={form} action={action} className="space-y-4 p-6 text-sm">
          <h2 id="fb-title" className="text-lg font-semibold">Send feedback</h2>
          {state.ok ? (
            <p role="status" className="text-ok">Thank you. We read every message.</p>
          ) : (
            <>
              <p className="text-dim">Something broken, confusing or missing? Tell us. We read every message.</p>
              <div>
                <label className="label" htmlFor="fb-message">Your message</label>
                <textarea id="fb-message" name="message" required minLength={5} maxLength={4000} rows={5} className="input resize-y" />
              </div>
              {!signedIn && (
                <div>
                  <label className="label" htmlFor="fb-email">Email, if you would like a reply (optional)</label>
                  <input id="fb-email" name="email" type="email" autoComplete="email" className="input" />
                </div>
              )}
              <input type="hidden" name="path" value={path} />
              {/* Not for people. Hidden from sight, from the keyboard and from screen readers. */}
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
              {state.error && <p role="alert" className="text-danger">{state.error}</p>}
            </>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>{state.ok ? "Close" : "Cancel"}</button>
            {!state.ok && <SubmitButton pendingText="Sending...">Send</SubmitButton>}
          </div>
        </form>
      </dialog>
    </>
  );
}
