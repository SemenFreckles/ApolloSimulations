import { SENTRY_DSN, sentryOptions } from "@/lib/sentry-options";

// Runs in the browser before the app starts. Without a DSN nothing is loaded, initialised or
// sent. With one, the reporting library loads on its own after the page, so it never slows
// the first paint.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (SENTRY_DSN) void import("@sentry/nextjs").then((Sentry) => Sentry.init(sentryOptions("browser") as any)).catch(() => {});
