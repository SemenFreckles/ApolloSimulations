"use client";
import { reportClientError } from "@/lib/report-client";
import { useEffect } from "react";

/** The last-resort error screen, for an error in the root layout itself. Reports it and offers a retry. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportClientError(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ background: "#07070c", color: "#eeedf5", fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, textAlign: "center", padding: 24 }}>
        <main>
          <h1 style={{ fontSize: 28, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#9594a8", marginTop: 12 }}>The error has been reported. Please try again.</p>
          <button onClick={reset} style={{ marginTop: 24, height: 40, padding: "0 20px", borderRadius: 999, border: 0, background: "#f5b942", color: "#000", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
