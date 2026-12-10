"use client";
import { startTransition, useActionState } from "react";
import { ASPECT_RATIOS, CONTROLS, GENRES } from "@apollo/config";
import { saveGameDetails, type FormState } from "@/app/actions";

export interface GameFormValues {
  title: string; description: string; genre: string; tags: string; controls: string[];
  orientation: string; aspectRatio: string; rating: string; visibility: string; madeWithAi: boolean;
}

export const EMPTY_GAME: GameFormValues = {
  title: "", description: "", genre: "arcade", tags: "", controls: ["keyboard", "mouse"],
  orientation: "LANDSCAPE", aspectRatio: "16:9", rating: "EVERYONE", visibility: "PUBLIC", madeWithAi: false,
};

const VISIBILITY = [
  ["PUBLIC", "Public", "Everyone can find and play it"],
  ["UNLISTED", "Unlisted", "Anyone with the link"],
  ["PRIVATE", "Private", "Only you"],
  ["DRAFT", "Draft", "Not published yet"],
] as const;

export function GameForm({ gameId, initial, submitLabel = "Save" }: { gameId: string | null; initial: GameFormValues; submitLabel?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGameDetails.bind(null, gameId ?? ""), {});
  return (
    <form
      onSubmit={(e) => {
        // Submitted by hand so React does not reset the fields to their initial values after saving.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-5" key={gameId ? `${gameId}:${initial.title}` : "empty"}>
      <fieldset disabled={!gameId} className="space-y-5 disabled:opacity-50">
        <div>
          <label className="label" htmlFor="title">Title</label>
          <input id="title" name="title" required maxLength={80} defaultValue={initial.title} className="input" placeholder="Name your game" />
        </div>
        <div>
          <label className="label" htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={4} maxLength={5000} defaultValue={initial.description} className="input resize-y" placeholder="What is it? How do you play?" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="genre">Genre</label>
            <select id="genre" name="genre" defaultValue={initial.genre} className="input capitalize">
              {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="tags">Tags</label>
            <input id="tags" name="tags" defaultValue={initial.tags} className="input" placeholder="space, one-button, highscore" />
          </div>
        </div>
        <div>
          <span className="label">Controls</span>
          <div className="flex flex-wrap gap-2">
            {CONTROLS.map((c) => (
              <label key={c} className="chip cursor-pointer capitalize has-checked:border-sun/60 has-checked:bg-sun/10 has-checked:text-sun">
                <input type="checkbox" name="controls" value={c} defaultChecked={initial.controls.includes(c)} className="sr-only" /> {c}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="orientation">Orientation</label>
            <select id="orientation" name="orientation" defaultValue={initial.orientation} className="input">
              <option value="LANDSCAPE">Landscape</option>
              <option value="PORTRAIT">Portrait</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="aspectRatio">Aspect ratio</label>
            <select id="aspectRatio" name="aspectRatio" defaultValue={initial.aspectRatio} className="input">
              {ASPECT_RATIOS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rating">Content rating</label>
            <select id="rating" name="rating" defaultValue={initial.rating} className="input">
              <option value="EVERYONE">Everyone</option>
              <option value="TEEN">Teen</option>
              <option value="MATURE">Mature (18+)</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="cover">Cover image</label>
          <input id="cover" name="cover" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="input file:mr-3 file:rounded-full file:border-0 file:bg-raised file:px-3 file:py-1 file:text-sm file:text-ink" />
          <p className="mt-1.5 text-xs text-dim">Optional. We capture a screenshot of your game automatically if you leave this empty.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" name="madeWithAi" defaultChecked={initial.madeWithAi} className="h-4 w-4 accent-(--color-sun)" /> Made with AI
        </label>
        <div>
          <span className="label">Visibility</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {VISIBILITY.map(([value, name, hint]) => (
              <label key={value} className="card flex cursor-pointer items-start gap-3 p-3 text-sm has-checked:border-sun/60">
                <input type="radio" name="visibility" value={value} defaultChecked={initial.visibility === value} className="mt-1 accent-(--color-sun)" />
                <span><span className="font-medium">{name}</span><span className="block text-xs text-dim">{hint}</span></span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button type="submit" disabled={pending} className="btn btn-primary">{pending ? "Saving..." : submitLabel}</button>
          {state.ok && !pending && <span className="text-sm text-ok" role="status">Saved</span>}
          {state.error && !pending && <span className="text-sm text-danger" role="alert">{state.error}</span>}
        </div>
      </fieldset>
    </form>
  );
}
