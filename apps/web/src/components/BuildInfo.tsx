import { bytes } from "@/lib/format";

interface Log { t: string; level: string; msg: string }

/** Build facts and processing log for one version (Studio and the admin game view). */
export function BuildInfo({ version }: { version: { number: number; status: string; sourceName: string; engine: string | null; fileCount: number; sizeBytes: bigint; needsCrossOriginIsolation: boolean; errorMessage: string | null; logs: unknown } }) {
  const logs = (Array.isArray(version.logs) ? version.logs : []) as Log[];
  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {[
          ["Version", String(version.number)], ["Status", version.status.toLowerCase()], ["Source", version.sourceName], ["Engine", version.engine ?? "-"],
          ["Files", String(version.fileCount)], ["Size", bytes(Number(version.sizeBytes))], ["Cross-origin isolated", version.needsCrossOriginIsolation ? "yes" : "no"],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0"><dt className="text-xs uppercase tracking-wider text-dim">{k}</dt><dd className="truncate">{v}</dd></div>
        ))}
      </dl>
      {version.errorMessage && <p className="mt-4 rounded-xl border border-danger/40 p-3 text-sm text-danger">{version.errorMessage}</p>}
      {logs.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-dim hover:text-ink">Processing log ({logs.length})</summary>
          <ol className="mt-3 max-h-72 space-y-1 overflow-auto rounded-xl bg-void p-3 font-mono text-xs">
            {logs.map((l, i) => (
              <li key={i} className={l.level === "error" ? "text-danger" : l.level === "warn" ? "text-sun" : "text-dim"}>
                <span className="opacity-60">{l.t.slice(11, 19)}</span> {l.msg}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
