"use client";
import { useActionState, useRef } from "react";
import { REPORT_REASONS } from "@apollo/config";
import { submitReport, type FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";

const LABELS: Record<string, string> = {
  broken: "It's broken or won't load",
  malicious: "Malicious or deceptive",
  offensive: "Offensive or hateful",
  copyright: "Stolen / copyright",
  sexual: "Sexual content",
  other: "Something else",
};

export function ReportButton({ targetType, targetId, signedIn, label = "Report", className = "btn btn-ghost" }: {
  targetType: "GAME" | "COMMENT" | "PROFILE" | "PROMPT" | "PROMPT_COMMENT"; targetId: string; signedIn: boolean; label?: string; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<FormState, FormData>(submitReport.bind(null, targetType, targetId), {});
  const noun = targetType === "PROMPT_COMMENT" ? "comment" : targetType.toLowerCase();
  // "Broken" is about games that will not load; it means nothing for a piece of writing.
  const reasons = REPORT_REASONS.filter((r) => r !== "broken" || targetType === "GAME");
  if (!signedIn) return <a href="/signin" className={className}>{label}</a>;
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>{label}</button>
      <dialog ref={ref} className="card m-auto w-[min(92vw,26rem)] p-6 text-ink backdrop:bg-black/70">
        {state.ok ? (
          <div>
            <h2 className="text-lg font-semibold">Thanks for the report</h2>
            <p className="mt-2 text-sm text-dim">Our moderators will take a look.</p>
            <button className="btn mt-6" onClick={() => ref.current?.close()}>Close</button>
          </div>
        ) : (
          <form action={action}>
            <h2 className="text-lg font-semibold">Report this {noun}</h2>
            <fieldset className="mt-4 space-y-2 text-sm">
              {reasons.map((r) => (
                <label key={r} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-raised">
                  <input type="radio" name="reason" value={r} required className="accent-(--color-sun)" /> {LABELS[r]}
                </label>
              ))}
            </fieldset>
            <textarea name="details" rows={3} maxLength={1000} placeholder="Anything else we should know? (optional)" className="input mt-4" />
            {state.error && <p className="mt-3 text-sm text-danger">{state.error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>Cancel</button>
              <SubmitButton pendingText="Sending...">Send report</SubmitButton>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
