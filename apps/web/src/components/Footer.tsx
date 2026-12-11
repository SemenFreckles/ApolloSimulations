import Link from "next/link";
import { BRAND, LEGAL_DOCS } from "@apollo/config";
import { getViewer } from "@/lib/session";
import { FeedbackButton } from "./FeedbackButton";

export async function Footer() {
  const viewer = await getViewer();
  return (
    <footer className="border-t border-line/70">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-xs text-dim sm:px-6">
        <span>© {new Date().getUTCFullYear()} {BRAND.name}</span>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-1">
          {Object.values(LEGAL_DOCS).map((d) => <Link key={d.path} href={d.path} className="inline-flex min-h-6 items-center hover:text-ink">{d.title}</Link>)}
        </nav>
        <span className="ml-auto flex"><FeedbackButton signedIn={!!viewer} /></span>
      </div>
    </footer>
  );
}
