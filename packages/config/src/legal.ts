/**
 * Versions of the legal documents. Changing a version makes every signed-in account accept
 * the new text before it can carry on (see LegalAcceptance). Bump the version whenever the
 * meaning of a document changes; fixing a typo does not need a new version.
 *
 * DRAFT — must be reviewed by a lawyer before public launch.
 */
export const LEGAL_DOCS = {
  terms: { title: "Terms of Service", path: "/terms", version: "2026-12-11-draft", mustAccept: true },
  privacy: { title: "Privacy Policy", path: "/privacy", version: "2026-12-11-draft", mustAccept: true },
  "community-guidelines": { title: "Community Guidelines", path: "/community-guidelines", version: "2026-12-11-draft", mustAccept: false },
  copyright: { title: "Copyright and DMCA Policy", path: "/copyright", version: "2026-12-11-draft", mustAccept: false },
  "creator-promise": { title: "Creator Credit Promise", path: "/creator-promise", version: "2026-12-11-draft", mustAccept: false },
} as const;
export type LegalDocId = keyof typeof LEGAL_DOCS;
export const LEGAL_MUST_ACCEPT = (Object.keys(LEGAL_DOCS) as LegalDocId[]).filter((d) => LEGAL_DOCS[d].mustAccept);

/** Shown on every legal page to admins, and as a header comment in each document's source. */
export const LEGAL_DRAFT_NOTICE = "DRAFT — must be reviewed by a lawyer before public launch.";

export const MIN_AGE = 13;
export const MATURE_AGE = 18;

/** Whole years between a birth date and now (UTC). */
export function ageOn(birthDate: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = now.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birthDate.getUTCDate())) age--;
  return age;
}

/**
 * Details only the owner can supply. Each is shown on the legal pages exactly as written
 * here, so the bracketed placeholders are visible until they are replaced.
 */
export const LEGAL_ENTITY = {
  /** The company or person that operates the service. */
  name: "[Legal entity name to be added]",
  jurisdiction: "[Governing state or country to be added]",
  contactEmail: "[Contact email to be added]",
  privacyEmail: "[Privacy contact email to be added]",
  /** The DMCA agent registered with the U.S. Copyright Office. */
  dmcaAgent: {
    name: "[Registered DMCA agent name to be added]",
    address: "[Agent postal address to be added]",
    email: "[Agent email to be added]",
    phone: "[Agent phone number to be added]",
  },
} as const;

/** How many upheld copyright notices end an account (the repeat-infringer policy). */
export const COPYRIGHT_STRIKES = 3;
