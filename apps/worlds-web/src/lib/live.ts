import type { Clock, RomanHour } from "@apollo/sim-core";
import type { Soundscape } from "./audio";

export interface NpcPublic {
  id: string; name: string; trade: string; garment: string; color: string; accent: string | null;
  toga: boolean; historical: boolean; guide: boolean;
  /** Ids of goods this person sells, and the casual work they offer, if any. */
  sells: string[]; hires: string | null;
}

/** Another real person in the shared city, as the server lets us see them. */
export interface OtherLive { id: string; name: string; x: number; z: number; h: number; color: string; card: string }

/** What only you know about yourself: purse, food, work in hand. */
export interface Me {
  purse: number; coins: string; inventory: Record<string, number>; fed: number;
  job: { title: string; next: string; round: number; rounds: number; anchor: string } | null;
  prices: Record<string, number>;
}

export interface Social {
  near: Record<string, { e?: string; shy?: boolean; newcomer?: boolean }>;
  blocked: { pid: string; name: string }[];
  muted: boolean;
  protectedFor: number;
  bubble: boolean;
}

export interface SceneInfo { id: string; description: string; noteId: string | null; crowd: { x: number; z: number; r: number; n: number } }

export interface NpcLive { id: string; x: number; z: number; h: number; m: boolean; doing: string }

/** Per-frame data shared between the network layer and the renderer, outside React state. */
export interface Live {
  clock: Clock;
  npcs: Map<string, NpcLive>;
  /** Other players in this district, and which of them are faded out of our personal space. */
  others: Map<string, OtherLive>;
  hidden: Set<string>;
  player: { x: number; z: number; heading: number; pitch: number };
  keys: Set<string>;
  thirdPerson: boolean;
  /** True while typing or reading a panel: movement keys are ignored. */
  frozen: boolean;
  correction: { x: number; z: number } | null;
  district: string;
  audio: Soundscape | null;
  /** Study mode: the HUD keeps asking the scene what is at the centre of the view. */
  study: boolean;
}

/** How full the streets are by Roman hour: business fills the city from the second hour and thins after the ninth. */
export function busyAt(hour: RomanHour): number {
  if (hour.period === "night") return hour.hora <= 2 ? 0.15 : 0.05;
  return hour.hora <= 1 ? 0.35 : hour.hora <= 8 ? 1 : hour.hora <= 10 ? 0.55 : 0.25;
}

// ── private-world controls (Milestone 3) ────────────────────────

export interface SaveMeta {
  id: string; parentId: string | null; name: string; kind: "manual" | "auto"; createdAt: number;
  date: string; hour: string; mode: string; playerName: string; role: string; place: string; divergences: string[];
}

export interface HistoryItem {
  id: string; title: string; date: string; summary: string; certainty: string; historical: boolean; when: "past" | "today" | "future";
}

export interface TimelineState {
  mode: "witness" | "live" | "diverge" | "study";
  head: string | null;
  live: boolean;
  saves: SaveMeta[];
  divergences: { id: string; date: string; title: string; immediate: string; source: "model" | "scripted" }[];
  next: { title: string; date: string } | null;
  history: HistoryItem[];
  cancelled: { id: string; title: string; date: string }[];
  whatifs: { id: string; title: string; description: string }[];
}

export interface DivergeResult {
  ok: boolean; reason?: string; title?: string; immediate?: string; source?: "model" | "scripted"; basis?: string | null;
  events?: { title: string; date: string; summary: string }[];
  cancelled?: { title: string; date: string }[];
}

export interface CompareSide extends SaveMeta {
  changes: { title: string; date: string; immediate: string; source: string }[];
  invented: { title: string; date: string; summary: string }[];
  cancelled: { title: string; date: string }[];
  people: { name: string; meetings: number; summary: string }[];
}
