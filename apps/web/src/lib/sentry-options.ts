/**
 * Error monitoring (Sentry), shared by the browser, the web server and the edge middleware.
 * On when NEXT_PUBLIC_SENTRY_DSN is set; with it empty nothing is loaded or sent.
 *
 * Errors only: no performance tracing, no session replay. No personal data: Sentry is told not
 * to attach IP addresses, cookies or request bodies, and whatever identifies a person is
 * removed again here before anything leaves.
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || "";

type Event = { user?: unknown; request?: { cookies?: unknown; data?: unknown; headers?: Record<string, string>; query_string?: unknown }; [k: string]: unknown };

export function sentryOptions(runtime: "browser" | "server" | "edge") {
  return {
    dsn: SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    // Collect nothing about people or their requests: a report is the error and where it happened.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false }, databaseQueryData: false, queues: false, stackFrameVariables: false },
    tracesSampleRate: 0,
    initialScope: { tags: { runtime } },
    // Expected control flow and browser noise, not errors.
    ignoreErrors: ["NEXT_REDIRECT", "NEXT_NOT_FOUND", "ResizeObserver loop", "AbortError"],
    beforeSend<T extends Event>(event: T): T {
      delete event.user;
      if (event.request) {
        delete event.request.cookies; delete event.request.data; delete event.request.query_string;
        for (const h of ["cookie", "authorization", "x-forwarded-for", "x-real-ip"]) delete event.request.headers?.[h];
      }
      return event;
    },
  };
}
