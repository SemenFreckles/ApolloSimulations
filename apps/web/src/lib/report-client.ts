import { SENTRY_DSN } from "./sentry-options";

/** Reports an error from the browser, loading the reporting library only when it is needed. */
export function reportClientError(error: unknown): void {
  if (!SENTRY_DSN) return;
  void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error)).catch(() => {});
}
