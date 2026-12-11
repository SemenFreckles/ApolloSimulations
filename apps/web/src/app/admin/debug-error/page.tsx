import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Error monitoring test" };
export const dynamic = "force-dynamic";

/**
 * Admins only: fails on purpose, so you can confirm that errors reach the monitoring service.
 * Open /admin/debug-error?confirm=1 and look for "Deliberate test error" in Sentry.
 */
export default async function DebugError({ searchParams }: { searchParams: Promise<{ confirm?: string }> }) {
  await requireAdmin();
  if ((await searchParams).confirm === "1") throw new Error("Deliberate test error from /admin/debug-error");
  return (
    <div className="mx-auto max-w-md py-8 text-sm">
      <h1 className="text-3xl font-semibold tracking-tight">Error monitoring test</h1>
      <p className="mt-4 text-dim">This raises an error on the server on purpose. Use it after setting the monitoring key to check that the error shows up there.</p>
      <a href="/admin/debug-error?confirm=1" className="btn btn-danger mt-6">Raise a test error</a>
    </div>
  );
}
