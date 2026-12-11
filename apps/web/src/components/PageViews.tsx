"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Tells the server a page was opened. Sends the path and where the visitor came from; stores nothing in the browser. */
export function report(body: Record<string, string>) {
  try {
    const data = JSON.stringify(body);
    if (!navigator.sendBeacon?.("/api/t", new Blob([data], { type: "application/json" }))) void fetch("/api/t", { method: "POST", body: data, headers: { "content-type": "application/json" }, keepalive: true });
  } catch { /* never in the way */ }
}

export function PageViews() {
  const path = usePathname();
  useEffect(() => {
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    report({ type: "view", path, referrer: document.referrer });
  }, [path]);
  return null;
}
