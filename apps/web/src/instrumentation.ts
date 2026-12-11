import * as Sentry from "@sentry/nextjs";
import { SENTRY_DSN, sentryOptions } from "@/lib/sentry-options";

/** Runs once when the server starts. Switches error monitoring on if a DSN is configured. */
export function register() {
  if (!SENTRY_DSN) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Sentry.init(sentryOptions(process.env.NEXT_RUNTIME === "edge" ? "edge" : "server") as any);
}

/** Errors thrown while rendering a page, running a server action or handling a route. */
export const onRequestError: typeof Sentry.captureRequestError = (...args) => { if (SENTRY_DSN) Sentry.captureRequestError(...args); };
