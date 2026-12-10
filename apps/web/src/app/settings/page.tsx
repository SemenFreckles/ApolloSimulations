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
    </div>
  );
}
