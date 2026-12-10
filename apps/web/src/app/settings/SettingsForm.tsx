"use client";
import { startTransition, useActionState } from "react";
import { updateProfile, type FormState } from "@/app/actions";

const fileClass = "input file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1 file:text-sm file:text-ink";

export function SettingsForm({ initial }: { initial: { username: string; displayName: string; bio: string; links: string } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, {});
  return (
    <form
      onSubmit={(e) => {
        // Submitted by hand so React does not reset the fields to their initial values after saving.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="displayName">Display name</label>
          <input id="displayName" name="displayName" required maxLength={40} defaultValue={initial.displayName} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="username">Username</label>
          <input id="username" name="username" required pattern="[a-z0-9_]{3,24}" defaultValue={initial.username} className="input" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="bio">Bio</label>
        <textarea id="bio" name="bio" rows={3} maxLength={300} defaultValue={initial.bio} className="input resize-y" />
      </div>
      <div>
        <label className="label" htmlFor="links">Links</label>
        <textarea id="links" name="links" rows={2} defaultValue={initial.links} placeholder="https://your-site.example (one per line, up to 5)" className="input resize-y" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="avatar">Avatar</label><input id="avatar" name="avatar" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className={fileClass} /></div>
        <div><label className="label" htmlFor="banner">Banner</label><input id="banner" name="banner" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className={fileClass} /></div>
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="btn btn-primary">{pending ? "Saving..." : "Save profile"}</button>
        {state.ok && !pending && <span className="text-sm text-ok" role="status">Saved</span>}
        {state.error && !pending && <span className="text-sm text-danger" role="alert">{state.error}</span>}
      </div>
    </form>
  );
}
