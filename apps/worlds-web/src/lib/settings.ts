export interface Settings {
  name: string;
  role: "plebeian" | "freedperson" | "peregrinus" | "equestrian";
  language: "english" | "original";
  intensity: "standard" | "gentle";
  /** District to arrive in. */
  start: string;
}

export const ROLES: { id: Settings["role"]; label: string; blurb: string }[] = [
  { id: "peregrinus", label: "Free foreigner (peregrinus)", blurb: "Newly arrived. Free, but not a citizen; people will explain things to you, and some will overcharge you." },
  { id: "plebeian", label: "Freeborn citizen of the plebs", blurb: "A Roman among Romans. You are entitled to the grain dole and to an opinion." },
  { id: "freedperson", label: "Freedperson (libertus / liberta)", blurb: "Once enslaved, now a citizen with obligations to your former owner. Much of the city's trade is run by people like you." },
  { id: "equestrian", label: "Equestrian", blurb: "Wealthy and ringed with gold. Doors open; people are careful what they say to you." },
];

const KEY = "worlds.settings";

export function loadSettings(): Settings | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Settings) : null;
  } catch {
    return null;
  }
}

export function saveSettings(s: Settings) {
  sessionStorage.setItem(KEY, JSON.stringify(s));
}

/** A stable anonymous key so NPCs remember you across reconnects. */
export function playerKey(): string {
  let k = localStorage.getItem("worlds.key");
  if (!k) {
    k = crypto.randomUUID();
    localStorage.setItem("worlds.key", k);
  }
  return k;
}
