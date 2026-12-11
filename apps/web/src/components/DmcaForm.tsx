"use client";
import { useActionState } from "react";
import { submitDmca } from "@/app/legal-actions";
import type { FormState } from "@/app/actions";
import { SubmitButton } from "./SubmitButton";

export function DmcaForm() {
  const [state, action] = useActionState<FormState, FormData>(submitDmca, {});
  if (state.ok) return <p role="status" className="card border-ok/40 p-5 text-sm text-ok">Your notice has been received. We will contact you at the email address you gave.</p>;
  return (
    <form action={action} className="card mt-4 space-y-4 p-5 text-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="dmca-name">Your full name</label><input id="dmca-name" name="name" required maxLength={120} autoComplete="name" className="input" /></div>
        <div><label className="label" htmlFor="dmca-email">Email</label><input id="dmca-email" name="email" type="email" required maxLength={200} autoComplete="email" className="input" /></div>
      </div>
      <div><label className="label" htmlFor="dmca-org">Organisation, and postal address or phone</label><input id="dmca-org" name="organization" required maxLength={300} className="input" /></div>
      <div><label className="label" htmlFor="dmca-work">The copyrighted work</label><textarea id="dmca-work" name="work" required maxLength={2000} rows={3} className="input" placeholder="What the work is, and where the original can be seen" /></div>
      <div><label className="label" htmlFor="dmca-urls">Where it is on this site</label><textarea id="dmca-urls" name="urls" required maxLength={2000} rows={2} className="input" placeholder="One page address per line" /></div>
      <label className="flex items-start gap-3"><input type="checkbox" name="goodFaith" required className="mt-0.5 h-4 w-4 accent-(--color-sun)" /><span>I believe in good faith that the use described is not authorised by the copyright owner, its agent, or the law.</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" name="accurate" required className="mt-0.5 h-4 w-4 accent-(--color-sun)" /><span>I state under penalty of perjury that this notice is accurate and that I am the copyright owner or am authorised to act for the owner.</span></label>
      <div><label className="label" htmlFor="dmca-sig">Type your full name as your signature</label><input id="dmca-sig" name="signature" required maxLength={120} className="input" /></div>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <SubmitButton pendingText="Sending...">Send takedown notice</SubmitButton>
    </form>
  );
}
