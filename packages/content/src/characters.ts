/**
 * Choices for a character in the shared city. Everyone starts as one of the ordinary free
 * people who were the great majority of Rome. No player character is enslaved, and elite
 * rank is not offered at creation.
 */
export const ORIGINS = [
  { id: "roman", label: "Roman-born", phrase: "born in Rome" },
  { id: "italian", label: "Italian", phrase: "from a town in Italy" },
  { id: "greek", label: "Greek", phrase: "a Greek from the East" },
  { id: "egyptian", label: "Egyptian", phrase: "from Egypt" },
  { id: "gaulish", label: "Gaulish", phrase: "from Gaul" },
  { id: "syrian", label: "Syrian", phrase: "from Syria" },
  { id: "judaean", label: "Judaean", phrase: "a Judaean" },
  { id: "hispanian", label: "Hispanian", phrase: "from Hispania" },
  { id: "african", label: "African", phrase: "from the province of Africa" },
] as const;

export const STATUSES = [
  { id: "citizen", label: "Freeborn citizen", phrase: "a freeborn Roman citizen of the plebs", blurb: "Entitled to the grain dole and to an opinion." },
  { id: "freedperson", label: "Freedperson", phrase: "a freed slave, now a citizen", blurb: "Once enslaved, formally freed, now a citizen with ties to a former owner. Your story begins after freedom." },
  { id: "foreigner", label: "Free foreigner (peregrinus)", phrase: "a free foreigner, not a citizen", blurb: "Free, but outside Roman law's protections for citizens. Some will overcharge you." },
] as const;

export const TRADES = [
  "porter", "baker's hand", "fuller", "cookshop hand", "pedlar", "letter-writer", "carpenter", "weaver", "boatman", "potter", "mule driver", "barber",
] as const;

export const WEALTH = [
  { id: "poor", label: "Nothing but what you stand in", purse: 0, blurb: "You arrive with an empty purse and must find work today." },
  { id: "modest", label: "A little put by", purse: 40, blurb: "Ten sestertii: a few days' bread while you find your feet." },
] as const;

export const FAMILIES = [
  { id: "alone", label: "Alone in the city", phrase: "with no family in Rome" },
  { id: "household", label: "A spouse and children in a rented room", phrase: "with a spouse and children to feed" },
  { id: "kin", label: "Lodging with relatives", phrase: "lodging with relatives" },
  { id: "patron", label: "Attached to a patron's household", phrase: "a dependant of a patron's household" },
] as const;

/** Cloth an ordinary person could afford: undyed wool and the cheap dyes. */
export const TUNICS = [
  { id: "undyed", label: "Undyed wool", color: "#b9a888" },
  { id: "brown", label: "Brown", color: "#7a5c40" },
  { id: "grey", label: "Grey", color: "#7f8588" },
  { id: "ochre", label: "Ochre", color: "#b58a3c" },
  { id: "green", label: "Dull green", color: "#6f7d58" },
  { id: "blue", label: "Woad blue", color: "#5d7390" },
  { id: "madder", label: "Madder red", color: "#9a4f3f" },
] as const;

export interface CharacterChoice {
  name: string;
  origin: string;
  status: string;
  trade: string;
  wealth: string;
  family: string;
  tunic: string;
}

/**
 * Why a combination is not offered, or null if it is plausible. Native Egyptians were almost
 * entirely shut out of Roman citizenship in this period, so a freeborn citizen from Egypt is
 * not offered; an Egyptian freed by a Roman owner is.
 */
export function implausible(c: Pick<CharacterChoice, "origin" | "status">): string | null {
  if (c.origin === "egyptian" && c.status === "citizen") return "Native Egyptians were all but barred from Roman citizenship under Augustus. Choose freedperson or foreigner.";
  if (c.origin === "roman" && c.status === "foreigner") return "Someone born in Rome to free parents would not be a foreigner here. Choose citizen or freedperson.";
  return null;
}

export const EMOTES = [
  { id: "wave", label: "Wave", text: "waves" },
  { id: "bow", label: "Nod", text: "nods a greeting" },
  { id: "laugh", label: "Laugh", text: "laughs" },
  { id: "cheer", label: "Cheer", text: "cheers" },
  { id: "point", label: "Point", text: "points" },
] as const;

/** What every participant agrees to before entering the shared city. */
export const CONDUCT = [
  "Everyone you meet with a name in white is a real person. Treat them as one.",
  "Harassment, hate speech, threats and sexual advances toward other players are not allowed, in or out of character. Period attitudes belong to the simulated people, not to how you treat each other.",
  "No player can be owned, sold or forced into anything by another player.",
  "You can block anyone, report anyone, and leave at once, at any time.",
  "What you say near others is checked automatically and may be stored with a report.",
];
