"use client";
import { reportClientError } from "@/lib/report-client";
import { useEffect } from "react";

/** Shown in place of a page that failed to render. The rest of the site (navigation, footer) stays usable. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error); }, [error]);
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-4 text-dim">This page hit an error, and it has been reported. Nothing you wrote elsewhere was lost.</p>
      <div className="mt-8 flex justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
        <a href="/" className="btn">Home page</a>
      </div>
      {error.digest && <p className="mt-6 text-xs text-dim">Reference: {error.digest}</p>}
    </div>
  );
}
