import { DELETION_GRACE_DAYS } from "@apollo/db";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import { requireViewer } from "@/lib/session";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const p = viewer.profile;
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Profile settings</h1>
      <SettingsForm initial={{ username: p.username, displayName: p.displayName, bio: p.bio, links: p.links.join("\n") }} />
      <p className="mt-8 text-sm text-dim">Signed in as {viewer.email}</p>

      <section className="mt-14" aria-labelledby="your-data">
        <h2 id="your-data" className="section-title mb-4">Your data</h2>
        <div className="card flex flex-wrap items-center gap-4 p-5">
          <div className="min-w-0 flex-1 basis-56 text-sm">
            <p className="font-medium">Download everything</p>
            <p className="mt-1 text-dim">One file (JSON) with your account details, profile, published prompts, drafts, comments, likes and follows.</p>
          </div>
          <a href="/settings/export" download className="btn">Download my data</a>
        </div>
        <div className="mt-4"><DeleteAccountForm username={p.username} graceDays={DELETION_GRACE_DAYS} /></div>
      </section>
    </div>
  );
}
