import Link from "next/link";
import { BRAND, LEGAL_DOCS, LEGAL_DRAFT_NOTICE, type LegalDocId } from "@apollo/config";
import { getViewer } from "@/lib/session";

/**
 * The frame every legal and policy page sits in: title, version, links to the other
 * documents, and for admins a banner saying the text is still a draft.
 */
export async function LegalPage({ doc, intro, children }: { doc: LegalDocId; intro?: React.ReactNode; children: React.ReactNode }) {
  const d = LEGAL_DOCS[doc];
  const admin = (await getViewer())?.role === "ADMIN";
  return (
    <div className="mx-auto max-w-2xl">
      {admin && <p role="note" className="card mb-6 border-danger/50 bg-danger/10 p-4 text-sm font-medium text-danger">{LEGAL_DRAFT_NOTICE} <span className="font-normal text-dim">Only admins see this banner. Placeholders in [square brackets] still need your details.</span></p>}
      <p className="text-sm text-dim">{BRAND.name}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{d.title}</h1>
      <p className="mt-2 text-sm text-dim">Version {d.version}</p>
      {intro && <div className="card mt-6 p-5 text-[15px] leading-relaxed">{intro}</div>}
      <div className="legal mt-8 text-[16px] leading-relaxed">{children}</div>
      <nav aria-label="Other policies" className="mt-12 flex flex-wrap gap-2 border-t border-line pt-6">
        {(Object.keys(LEGAL_DOCS) as LegalDocId[]).filter((k) => k !== doc).map((k) => <Link key={k} href={LEGAL_DOCS[k].path} className="chip">{LEGAL_DOCS[k].title}</Link>)}
      </nav>
    </div>
  );
}

export const metaFor = (doc: LegalDocId) => ({ title: LEGAL_DOCS[doc].title });
