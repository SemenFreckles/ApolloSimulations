import QRCode from "qrcode";
import { BRAND } from "@apollo/config";
import { SubmitButton } from "@/components/SubmitButton";
import { admin2faPassed, admin2faSkipped } from "@/lib/admin2fa";
import { requireAdminRole } from "@/lib/session";
import { openSecret, totpUri } from "@/lib/totp";
import { beginTotpSetup, lockAdmin } from "./actions";
import { RegenerateForm, SetupPanel, VerifyForm } from "./TwoFactorForms";

export const metadata = { title: "Two-step sign-in", robots: { index: false } };

/** Admins only. Sets up, or asks for, the second step that every admin page requires. */
export default async function TwoFactorPage() {
  const admin = await requireAdminRole();
  const passed = await admin2faPassed(admin);
  const pending = !admin.totpEnabledAt && admin.totpSecret ? openSecret(admin.totpSecret) : null;

  return (
    <div className="mx-auto max-w-md py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Two-step sign-in</h1>
      {admin2faSkipped() && <p className="card mt-6 border-sun/40 p-4 text-sm">DEV_SKIP_ADMIN_2FA is on, so admin pages are open without a code on this machine. It is ignored in production.</p>}

      {admin.totpEnabledAt && !passed && (
        <>
          <p className="mb-6 mt-3 text-dim">Admin pages need a code from your authenticator app. You will be asked again in twelve hours.</p>
          <VerifyForm />
          <p className="mt-6 text-xs text-dim">Lost your device and your recovery codes? Someone with server access can reset it: <code>npm run admin -- reset-2fa {admin.email}</code></p>
        </>
      )}

      {!admin.totpEnabledAt && !pending && (
        <div className="card mt-6 space-y-4 p-6 text-sm">
          <p>Admin pages can remove content, ban accounts and change what the site shows, so they need a second step as well as your sign-in: a 6-digit code from an authenticator app on your phone (1Password, Google Authenticator, Authy and others).</p>
          <form action={beginTotpSetup}><SubmitButton pendingText="Starting...">Set up two-step sign-in</SubmitButton></form>
        </div>
      )}

      {(pending || (admin.totpEnabledAt && passed)) && (
        <SetupPanel
          setup={pending ? (
            <>
              <p><strong>1.</strong> Scan this with your authenticator app, or type the key in by hand.</p>
              <div className="flex justify-center rounded-xl bg-white p-3" role="img" aria-label="QR code for your authenticator app" dangerouslySetInnerHTML={{ __html: await QRCode.toString(totpUri(pending, admin.email, BRAND.name), { type: "svg", margin: 1, width: 200 }) }} />
              <p className="break-all rounded-lg bg-black/30 p-3 text-center font-mono text-[15px] tracking-wider">{pending.match(/.{1,4}/g)!.join(" ")}</p>
              <p><strong>2.</strong> Enter the code the app shows.</p>
            </>
          ) : null}
          status={admin.totpEnabledAt && passed ? (
        <div className="mt-6 space-y-6">
          <p role="status" className="card border-ok/40 p-5 text-sm">Two-step sign-in is on, and this device is verified. {admin.totpRecovery.length} of 10 recovery codes are unused.</p>
          <div className="card space-y-4 p-6 text-sm">
            <h2 className="font-semibold">New recovery codes</h2>
            <p className="text-dim">Replaces the old ones. Do this if you have used several or think someone has seen them.</p>
            <RegenerateForm />
          </div>
          <form action={lockAdmin}><SubmitButton className="btn" pendingText="Locking...">Lock admin on this device</SubmitButton></form>
        </div>
          ) : null}
        />
      )}
    </div>
  );
}
