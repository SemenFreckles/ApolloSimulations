"use client";
import { useRouter } from "next/navigation";

export function AgeGate({ noun = "game" }: { noun?: string }) {
  const router = useRouter();
  function confirm() {
    document.cookie = "apollo_age_ok=1; path=/; max-age=31536000; samesite=lax";
    router.refresh();
  }
  return (
    <div className="card mx-auto max-w-lg p-8 text-center">
      <p className="badge text-danger">Mature</p>
      <h2 className="mt-4 text-xl font-semibold">This {noun} is rated Mature</h2>
      <p className="mt-2 text-sm text-dim">Its creator marked it as intended for adults. Confirm your age to continue.</p>
      <button className="btn btn-primary mt-6" onClick={confirm}>I&apos;m 18 or older</button>
    </div>
  );
}
