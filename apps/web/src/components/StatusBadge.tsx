export function StatusBadge({ status, visibility, versionStatus }: { status: string; visibility: string; versionStatus?: string }) {
  if (status === "PROCESSING") return <span className="badge text-sun">{(versionStatus ?? "processing").toLowerCase()}</span>;
  if (status === "FAILED") return <span className="badge text-danger">Failed</span>;
  if (status === "UNPUBLISHED") return <span className="badge text-danger">Unpublished</span>;
  if (visibility === "PUBLIC") return <span className="badge text-ok">Live</span>;
  return <span className="badge">{visibility.toLowerCase()}</span>;
}

