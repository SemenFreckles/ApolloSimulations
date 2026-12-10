import type { Clock } from "@apollo/sim-core";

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
}
