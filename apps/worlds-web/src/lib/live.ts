import type { Clock, RomanHour } from "@apollo/sim-core";
import type { Soundscape } from "./audio";

export interface NpcPublic {
  id: string; name: string; trade: string; garment: string; color: string; accent: string | null;
  toga: boolean; historical: boolean; guide: boolean;
}

export interface NpcLive { id: string; x: number; z: number; h: number; m: boolean; doing: string }

/** Per-frame data shared between the network layer and the renderer, outside React state. */
export interface Live {
  clock: Clock;
  npcs: Map<string, NpcLive>;
  player: { x: number; z: number; heading: number; pitch: number };
  keys: Set<string>;
  thirdPerson: boolean;
  /** True while typing or reading a panel: movement keys are ignored. */
  frozen: boolean;
  correction: { x: number; z: number } | null;
  district: string;
  audio: Soundscape | null;
}

/** How full the streets are by Roman hour: business fills the city from the second hour and thins after the ninth. */
export function busyAt(hour: RomanHour): number {
  if (hour.period === "night") return hour.hora <= 2 ? 0.15 : 0.05;
  return hour.hora <= 1 ? 0.35 : hour.hora <= 8 ? 1 : hour.hora <= 10 ? 0.55 : 0.25;
}
