"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-fetches the current server-rendered page on an interval (used while builds are processing). */
export function AutoRefresh({ everyMs = 3000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
