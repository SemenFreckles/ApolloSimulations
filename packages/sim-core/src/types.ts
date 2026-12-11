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
  /** Ids of goods this person sells. */
  sells?: string[];
  /** Id of the job this person will give to someone who asks. */
  hires?: string;
  /** Set for people ordinary visitors cannot simply walk up to: the least rank that may address them. */
  access?: "equestrian";
}

/** Something that can be bought, carried and (if food) eaten. Prices are in asses. */
export interface Good {
  id: string;
  name: string;
  basePrice: number;
  /** How much hunger one of these takes away (0-100). */
  food?: number;
  /** True if the price follows the grain supply. */
  grain?: boolean;
  certainty: Certainty;
}

/** Day labour: go to each place in turn, for a number of rounds, and be paid at the end. */
export interface Job {
  id: string;
  employer: string;
  title: string;
  /** What the work is, as the employer would put it. */
  brief: string;
  steps: { anchor: string; label: string }[];
  rounds: number;
  /** Pay in asses for the whole job. */
  pay: number;
  certainty: Certainty;
}

/** Where someone is during a dated event, instead of their ordinary day. */
export interface Appearance {
  eventId: string;
  npcId: string;
  /** Day hours (1-12) of the event's date. */
  hours: number[];
  at: string;
  doing: string;
}

/** A dated public event staged in a district: who gathers where, and what is proclaimed. */
export interface Scene {
  eventId: string;
  district: string;
  hours: number[];
  /** What a bystander sees going on. */
  description: string;
  /** Where the crowd packs in. The renderer draws it; the simulation does not model each person. */
  crowd: { x: number; z: number; r: number; n: number };
  /** Lines called out by a herald at the start of given hours. */
  announcements: { hora: number; text: string; original?: string }[];
  noteId?: string;
}

export interface Content {
  districts: District[];
  npcs: NpcProfile[];
  notes: Note[];
  news: NewsItem[];
  goods?: Good[];
  jobs?: Job[];
  appearances?: Appearance[];
  scenes?: Scene[];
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
  /** Money, in asses (4 asses = 1 sestertius, 16 = 1 denarius). */
  purse: number;
  inventory: Record<string, number>;
  /** 100 = just eaten, 0 = hungry. Falls over a day. Hunger slows a player; it never harms them. */
  fed: number;
  /** Work in hand: which job, which round, and which place to go to next. */
  job: { id: string; round: number; step: number } | null;
  /** The absolute day on which each job was last finished: one hiring per job per day. */
  worked: Record<string, number>;
}

/** The parts of a player that outlive a session. */
export type PlayerKeep = Pick<PlayerState, "purse" | "inventory" | "fed" | "worked">;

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
  | { type: "buy"; playerId: string; npcId: string; good: string }
  | { type: "eat"; playerId: string; good: string }
  | { type: "takeJob"; playerId: string; npcId: string }
  | { type: "quitJob"; playerId: string }
  | { type: "give"; playerId: string; to: string; coins?: number; good?: string }
  | { type: "endow"; playerId: string; keep: Partial<PlayerKeep> }
  | { type: "guide"; playerId: string; npcId: string; on: boolean; summon?: boolean }
  | { type: "setTime"; paused?: boolean; timeScale?: number };

export type SimEvent =
  | { type: "hourChanged"; label: string; slot: number }
  | { type: "dayChanged"; date: string }
  | { type: "npcRoutine"; npcId: string; at: string; doing: string }
  | { type: "playerJoined"; playerId: string }
  | { type: "playerLeft"; playerId: string }
  | { type: "playerTravelled"; playerId: string; district: string; via: string }
  | { type: "bought"; playerId: string; npcId: string; good: string; price: number }
  | { type: "ate"; playerId: string; good: string }
  | { type: "jobTaken"; playerId: string; job: string }
  | { type: "jobProgress"; playerId: string; job: string; next: string }
  | { type: "jobDone"; playerId: string; job: string; pay: number }
  | { type: "gave"; playerId: string; to: string; coins: number; good: string | null }
  | { type: "refused"; playerId: string; reason: "too_far" | "not_sold" | "cannot_afford" | "no_work" | "worked_today" | "busy" | "nothing_to_eat" | "nothing_to_give" }
  | { type: "rejected"; playerId: string; reason: string };
