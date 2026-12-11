"use client";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { recordPromptView, togglePromptLike } from "@/app/s/actions";
import { compact } from "@/lib/format";

export function Heart({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
      <path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.2-8.5 11.3-8.5 11.3Z" />
    </svg>
  );
}

/** One like per account. The heart moves at once and settles on what the server says. */
export function PromptLike({ promptId, liked, count, signedIn }: { promptId: string; liked: boolean; count: number; signedIn: boolean }) {
  const [state, setOptimistic] = useOptimistic({ liked, count }, (s) => ({ liked: !s.liked, count: s.count + (s.liked ? -1 : 1) }));
  const [error, setError] = useState("");
  const [, start] = useTransition();
  if (!signedIn) return <a href="/signin" aria-label={`Sign in to like. ${compact(count)} likes`} className="btn"><Heart on={false} /> {compact(count)}</a>;
  return (
    <span className="relative">
      <button
        type="button" aria-pressed={state.liked} aria-label={`Like. ${compact(state.count)} likes`}
        className={`btn ${state.liked ? "border-sun/60 text-sun" : ""}`}
        onClick={() => start(async () => {
          setError("");
          setOptimistic(null);
          const res = await togglePromptLike(promptId);
          if (res.error) setError(res.error);
        })}
      >
        <Heart on={state.liked} /> {compact(state.count)}
      </button>
      {error && <span role="alert" className="card absolute left-0 top-12 z-10 w-64 p-3 text-xs text-danger shadow-xl">{error}</span>}
    </span>
  );
}

/** Tells the server this prompt was opened. The server decides whether it counts. */
export function ViewBeacon({ promptId }: { promptId: string }) {
  useEffect(() => {
    void recordPromptView(promptId);
  }, [promptId]);
  return null;
}
