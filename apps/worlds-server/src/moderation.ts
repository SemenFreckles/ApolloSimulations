/**
 * The first, local check on player chat. It is deliberately small: a short list of words that
 * are never acceptable between participants, and patterns for contact details. The language
 * model check (Minds.moderate) and player reports do the real work; this runs even when the
 * model is unavailable.
 */
const NEVER = [
  // slurs and sexual harassment, matched as whole words, tolerant of simple letter swaps
  "n[i1!]gg(?:er|a)s?", "f[a@]gg?(?:ot)?s?", "k[i1]kes?", "sp[i1]cs?", "ch[i1]nks?", "tr[a@]nn(?:y|ies)", "r[e3]t[a@]rd(?:s|ed)?", "wh[o0]res?", "sl[u\\*]ts?", "c[u\\*]nts?",
  "r[a@]pe(?:d|s)?", "kill yourself", "kys",
];
const NEVER_RE = new RegExp(`(?:^|[^\\p{L}])(?:${NEVER.join("|")})(?:$|[^\\p{L}])`, "iu");
const CONTACT_RE = /(https?:\/\/|www\.|\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b|\bdiscord\b|\bsnap(chat)?\b|\btelegram\b|\bwhatsapp\b|\+?\d[\d ()-]{8,}\d)/i;

/** Why a line is refused outright, or null. */
export function localCheck(text: string): "language" | "contact" | null {
  if (NEVER_RE.test(text)) return "language";
  if (CONTACT_RE.test(text)) return "contact";
  return null;
}

export const REASONS: Record<string, string> = {
  language: "That language is not allowed between participants.",
  contact: "Links and contact details cannot be shared here.",
  harassment: "That reads as harassment of another participant, and was not delivered.",
  hate: "Hate speech is not allowed here, in or out of character. It was not delivered.",
  sexual: "Sexual content toward other participants is not allowed. It was not delivered.",
  threat: "Threats are not allowed. It was not delivered.",
  personal_information: "Real-world personal details cannot be asked for or shared here.",
  spam: "That was not delivered.",
};
