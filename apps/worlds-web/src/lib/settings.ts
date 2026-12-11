import type { CharacterChoice } from "@apollo/content/src/client";

export type Mode = "witness" | "live" | "diverge" | "study";

export const MODES: { id: Mode; label: string; blurb: string }[] = [
  { id: "witness", label: "Witness", blurb: "See history as it happened. You pass through: people answer you but do not remember you, and events cannot be changed." },
  { id: "live", label: "Live", blurb: "Live a life inside history. People remember you and treat you by your rank. The great events hold." },
  { id: "diverge", label: "Diverge", blurb: "History is open. Change what happens and the world projects what follows. Everything after is marked as not historical." },
  { id: "study", label: "Study", blurb: "Learn the city. Your guide walks with you, every building names itself and its evidence, and people explain more." },
];

/** Roles offered by "Surprise me": ordinary lives, described as people would see them. */
export const SURPRISES = [
  "a fishmonger from the Tiber bank, in a stained tunic",
  "a Greek physician, freeborn, with a case of instruments",
  "a legionary on leave, in a soldier's belt and boots",
  "a freedwoman who keeps a wool shop, in a plain stola",
  "an enslaved clerk on an errand for a senator's household, carrying tablets",
  "a Jewish trader from across the Tiber, in a travelling cloak",
  "a country farmer from the Sabine hills, in town to sell cheese",
  "a young senator's son, in a toga with a broad purple stripe",
  "an attendant from the house of the Vestals, modestly dressed",
  "a shipowner's agent from Puteoli, with ink on his fingers",
];

export const DEFAULTS: Settings = {
  name: "", role: "peregrinus", roleText: "", language: "english", intensity: "standard", start: "forum",
  mode: "live", year: -1, month: 4, day: 9, guide: false, resume: false, world: "private",
};

export interface Settings {
  name: string;
  role: "plebeian" | "freedperson" | "peregrinus" | "equestrian";
  language: "english" | "original";
  intensity: "standard" | "gentle";
  /** District to arrive in. */
  start: string;
  /** A role in the player's own words; overrides `role` when set. */
  roleText: string;
  mode: Mode;
  /** Starting date: astronomical year (2 BC = -1), month and day. */
  year: number;
  month: number;
  day: number;
  guide: boolean;
  /** Return to the latest saved moment instead of starting a new world. */
  resume: boolean;
  /** Your own Rome, or the shared city. */
  world: "private" | "public";
  /** Shared city only: who you are there, and what you have confirmed. */
  character?: CharacterChoice;
  adult?: boolean;
  agreed?: boolean;
  /** Shared city only: replace the character kept on the server with this one. */
  fresh?: boolean;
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
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : null;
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
