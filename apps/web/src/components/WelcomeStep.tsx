import Link from "next/link";
import { cookies } from "next/headers";
import { BRAND, LEGAL_DOCS, MIN_AGE } from "@apollo/config";
import { INVITE_COOKIE } from "@/lib/beta";
import type { Viewer } from "@/lib/session";
import { WelcomeForm } from "./WelcomeForm";

/** The welcome step itself: shown at /welcome, and in place of any other page until it is done. */
export async function WelcomeStep({ viewer }: { viewer: Viewer }) {
  const returning = !!viewer.birthDate;
  const inviteOnly = returning && viewer.toAccept.length === 0;
  const invite = viewer.needsInvite ? (await cookies()).get(INVITE_COOKIE)?.value ?? "" : "";
  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="text-3xl font-semibold tracking-tight">{inviteOnly ? "You need an invite" : returning ? "Our terms have changed" : `Welcome to ${BRAND.name}`}</h1>
      <p className="mt-3 text-dim">
        {inviteOnly ? <>{BRAND.name} is in private beta. Enter your invite code to carry on.</> : returning
          ? <>We have updated {viewer.toAccept.map((d) => LEGAL_DOCS[d].title).join(" and ")}. Please read and accept the new version to carry on.</>
          : viewer.needsInvite
            ? <>{BRAND.name} is in private beta. To start you need your invite code, your date of birth, and to agree to our terms. You must be {MIN_AGE} or older.</>
            : <>Two things before you start: your date of birth, and your agreement to our terms. You must be {MIN_AGE} or older to use {BRAND.name}.</>}
      </p>
      <WelcomeForm askInvite={viewer.needsInvite} invite={invite} askBirthDate={!returning} thisYear={new Date().getUTCFullYear()} docs={viewer.toAccept.length ? viewer.toAccept.map((d) => ({ title: LEGAL_DOCS[d].title, path: LEGAL_DOCS[d].path, version: LEGAL_DOCS[d].version })) : []} />
      {viewer.needsInvite && <p className="mt-6 text-sm text-dim">No invite yet? <Link href="/#waitlist" className="text-sun hover:underline">Join the waitlist</Link> and we will send you one.</p>}
      <p className="mt-6 text-xs text-dim">Your date of birth is used only to apply age limits. It is never shown to anyone. See the <Link href="/privacy" className="text-sun hover:underline">Privacy Policy</Link>.</p>
    </div>
  );
}
