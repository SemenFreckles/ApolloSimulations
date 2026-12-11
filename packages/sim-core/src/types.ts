import type { Clock } from "./time";

// ── Content (static, historical data) ───────────────────────────

export type Certainty = "attested" | "reconstructed" | "debated" | "extrapolated" | "invented";

export interface Note {
  id: string;
  title: string;
  /** What we know, in two or three sentences. */
  text: string;
  certainty: Certainty;
  /** Kind of evidence: archaeology, literary source, inscription, comparison... */
  sources: string[];
}

export interface Building {
  id: string;
  name: string;
  kind: string;
  x: number;
  z: number;
  /** Size along x and z, in metres. Round buildings use `r` instead. */
  w: number;
  d: number;
  r?: number;
  h: number;
  /** Height of the base above the ground (for things on hills or walls). */
  y?: number;
  facing?: "n" | "s" | "e" | "w";
  colors?: Record<string, string>;
  state?: "complete" | "under_construction";
  solid?: boolean;
  noteId?: string;
  /** Lines of writing shown on the object (graffiti, shop signs). */
  text?: string[];
}

export interface Anchor {
  id: string;
  x: number;
  z: number;
  /** Leaving through this point takes an NPC out of the simulated districts. */
  exit?: boolean;
  /** For an exit: the anchor in another district where this road comes out. */
  to?: string;
  /** For an arrival point: the direction (radians) that leads into the district. */
  heading?: number;
  label?: string;
}

/** Hints for whoever draws or voices the district. The simulation ignores them. */
export interface DistrictDressing {
  ground: { color: string; patches: { x: number; z: number; w: number; d: number; color: string; water?: boolean }[] };
  crowd: { minX: number; maxX: number; minZ: number; maxZ: number; n: number }[];
  torches: [number, number][];
  /** Ambient sound bed and positional sound sources. */
  sound: { bed: string; emitters: { kind: string; x: number; z: number }[] };
}

export interface District {
  id: string;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn: { x: number; z: number; heading: number };
  buildings: Building[];
  anchors: Anchor[];
  /** Walkable connections between anchors. NPCs follow these instead of cutting through walls. */
  paths: [string, string][];
  dressing: DistrictDressing;
}

export interface RoutineEntry {
  /** Roman hours this entry covers (1-12). */
  hours: number[];
  night?: boolean;
  /** Anchor id, or "offstage" for somewhere not yet modelled. */
  at: string;
  doing: string;
}

export interface NewsItem {
  id: string;
  title: string;
  /** Astronomical year and day of year on which it happens. */
  year: number;
  day: number;
  /** Day (same year) from which it is publicly expected, if it is announced in advance. */
  expectedFromDay?: number;
  summary: string;
  dateCertainty: Certainty;
  /** False for events that never happened: the projected consequences of a player's change to history. */
  historical?: boolean;
}

export interface NpcProfile {
  id: string;
  name: string;
  /** True for people attested in the historical record. */
  historical: boolean;
  origin: string;
  legalStatus: "citizen" | "freedperson" | "peregrinus" | "enslaved";
  rank?: "senator" | "equestrian" | "plebeian";
  trade: string;
  age: number;
  languages: string[];
  appearance: { garment: string; color: string; accent?: string };
  family: string;
  beliefs: string;
  personality: string;
  speech: string;
  ambitions: string;
  debts: string;
  relationships: Record<string, string>;
  secrets: string[];
  /** Opinions keyed by news id, before and after the event. */
  opinions: Record<string, { before?: string; after?: string }>;
  routine: RoutineEntry[];
  /** Lines used when the language model is unavailable, keyed by topic keyword. */
  fallback: Record<string, string>;
  guide?: boolean;
}

export interface Content {
  districts: District[];
  npcs: NpcProfile[];
  notes: Note[];
  news: NewsItem[];
}

// ── World state (dynamic) ───────────────────────────────────────

export interface NpcState {
  id: string;
  district: string;
  /** Anchor ids still to walk through on the way to the current goal. */
  route: string[];
  goal: string;
  /** Player this NPC is accompanying as a guide, if any. */
  following: string | null;
  x: number;
  z: number;
  heading: number;
  /** False while the NPC is somewhere that is not modelled yet. */
  present: boolean;
  at: string;
  doing: string;
  moving: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  role: string;
  district: string;
  x: number;
  z: number;
  heading: number;
}

export interface WorldState {
  clock: Clock;
  /** Game seconds per real second. */
  timeScale: number;
  paused: boolean;
  npcs: Record<string, NpcState>;
  players: Record<string, PlayerState>;
}

export type Command =
  | { type: "join"; playerId: string; name: string; role: string; district?: string }
  | { type: "leave"; playerId: string }
  | { type: "move"; playerId: string; district: string; x: number; z: number; heading: number }
  | { type: "jump"; clock: Clock }
  | { type: "place"; playerId: string; district: string; x: number; z: number; heading: number }
  | { type: "guide"; playerId: string; npcId: string; on: boolean; summon?: boolean }
  | { type: "setTime"; paused?: boolean; timeScale?: number };

export type SimEvent =
  | { type: "hourChanged"; label: string; slot: number }
  | { type: "dayChanged"; date: string }
  | { type: "npcRoutine"; npcId: string; at: string; doing: string }
  | { type: "playerJoined"; playerId: string }
  | { type: "playerLeft"; playerId: string }
  | { type: "playerTravelled"; playerId: string; district: string; via: string }
  | { type: "rejected"; playerId: string; reason: string };
