import { BRAND } from "@apollo/config";
import { DELETION_GRACE_DAYS } from "@apollo/db";
import { signOutAction } from "@/app/actions";
import { cancelAccountDeletion } from "@/app/account-actions";
import type { Viewer } from "@/lib/session";
import { SubmitButton } from "./SubmitButton";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** All an account can see once its owner has asked to delete it: the date, and a way back. */
export function DeletionStep({ viewer }: { viewer: Viewer }) {
  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Your account is being deleted</h1>
      <p className="mt-3 text-dim">
        Your profile, prompts and comments are already hidden from everyone. On <strong className="text-ink">{viewer.deleteAfter ? day(viewer.deleteAfter) : "the scheduled date"}</strong> they
        will be erased for good, along with your drafts, likes and personal details. That cannot be undone.
      </p>
      <div className="card mt-8 space-y-4 p-6">
        <p className="text-sm">Changed your mind? You have {DELETION_GRACE_DAYS} days from when you asked. Cancelling puts everything back exactly as it was.</p>
        <form action={cancelAccountDeletion}><SubmitButton className="btn btn-primary w-full" pendingText="Restoring...">Keep my account</SubmitButton></form>
        <form action={signOutAction}><button className="btn w-full">Sign out and let it be deleted</button></form>
      </div>
      <p className="mt-6 text-xs text-dim">You can still download your data: <a href="/settings/export" className="text-sun hover:underline">download everything as a file</a>. Signed in to {BRAND.name} as {viewer.email}.</p>
    </div>
  );
}
