import * as Sentry from "@sentry/node";

/** Error monitoring for this service. On when SENTRY_DSN (or NEXT_PUBLIC_SENTRY_DSN) is set; errors only, no personal data. */
/** Collect nothing about people or their requests: an error report is the error and where it happened. */
const NOTHING = { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false }, databaseQueryData: false, queues: false, stackFrameVariables: false };
const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({ dsn, environment: process.env.NODE_ENV, dataCollection: NOTHING, tracesSampleRate: 0, initialScope: { tags: { service: "worker" } } });

export const reportError = (e: unknown) => { if (dsn) Sentry.captureException(e); };
