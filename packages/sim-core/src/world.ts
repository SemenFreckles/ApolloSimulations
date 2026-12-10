import { advance, formatDate, romanHour, type Clock } from "./time";
import type { Anchor, Command, Content, District, NpcProfile, NpcState, RoutineEntry, SimEvent, WorldState } from "./types";

export interface WorldOptions {
  clock: Clock;
  timeScale?: number;
}

/** Walking pace in metres per real second. Movement is real-time; the calendar runs on timeScale. */
export const WALK_SPEED = 1.4;
export const MAX_PLAYER_SPEED = 7;
export const TIME_SCALES = [0, 1, 30, 120, 600];

/**
 * The simulation. It owns world state and advances it; it knows nothing about rendering,
 * networking or language models. Anything that wants to change the world sends a Command;
 * anything that wants to show the world reads `state` and the events returned by `step`.
 */
export class World {
  state: WorldState;
  private anchors = new Map<string, Anchor>();
  private profiles = new Map<string, NpcProfile>();
  private lastSlot: number;
  private lastDay: number;
  private lastMoveAt = new Map<string, number>();
  private elapsed = 0;

  constructor(private content: Content, options: WorldOptions) {
    for (const d of content.districts) for (const a of d.anchors) this.anchors.set(a.id, a);
    for (const p of content.npcs) this.profiles.set(p.id, p);
    this.state = { clock: { ...options.clock }, timeScale: options.timeScale ?? 30, paused: false, npcs: {}, players: {} };
    const hour = romanHour(this.state.clock);
    this.lastSlot = hour.slot;
    this.lastDay = this.state.clock.day;
    for (const p of content.npcs) {
      const entry = routineFor(p, hour.slot);
      const anchor = this.anchorFor(entry);
      this.state.npcs[p.id] = {
        id: p.id, x: anchor?.x ?? 0, z: anchor?.z ?? 0, heading: 0,
        present: !!anchor && !anchor.exit && entry?.at !== "offstage",
        at: entry?.at ?? "offstage", doing: entry?.doing ?? "", moving: false,
      };
    }
  }

  get district(): District {
    return this.content.districts[0]!;
  }

  profile(npcId: string): NpcProfile | undefined {
    return this.profiles.get(npcId);
  }

  /** Where an NPC should be for a routine entry. "offstage" resolves to the nearest way out. */
  private anchorFor(entry: RoutineEntry | undefined, from?: { x: number; z: number }): Anchor | undefined {
    if (!entry) return undefined;
    if (entry.at !== "offstage") return this.anchors.get(entry.at);
    const exits = [...this.anchors.values()].filter((a) => a.exit);
    if (!from) return exits[0];
    return exits.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
  }

  /** Advances the world by `dt` real seconds. */
  step(dt: number): SimEvent[] {
    const events: SimEvent[] = [];
    const s = this.state;
    this.elapsed += dt;
    if (s.paused || s.timeScale === 0) return events;

    s.clock = advance(s.clock, (dt * s.timeScale) / 60);
    const hour = romanHour(s.clock);
    if (s.clock.day !== this.lastDay) {
      this.lastDay = s.clock.day;
      events.push({ type: "dayChanged", date: formatDate(s.clock) });
    }
    if (hour.slot !== this.lastSlot) {
      this.lastSlot = hour.slot;
      events.push({ type: "hourChanged", label: hour.label, slot: hour.slot });
    }

    for (const npc of Object.values(s.npcs)) {
      const entry = routineFor(this.profiles.get(npc.id)!, hour.slot);
      if (!entry) continue;
      if (entry.at !== npc.at || entry.doing !== npc.doing) {
        // Coming back from offstage: appear at the nearest entrance to the destination.
        if (!npc.present && entry.at !== "offstage") {
          const dest = this.anchors.get(entry.at);
          const door = dest && this.anchorFor({ ...entry, at: "offstage" }, dest);
          if (door) Object.assign(npc, { x: door.x, z: door.z, present: true });
        }
        npc.at = entry.at;
        npc.doing = entry.doing;
        events.push({ type: "npcRoutine", npcId: npc.id, at: entry.at, doing: entry.doing });
      }
      if (!npc.present) continue;
      const target = this.anchorFor(entry, npc);
      if (!target) continue;
      const dx = target.x - npc.x;
      const dz = target.z - npc.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.3) {
        // When time is accelerated, people hurry in proportion so routines keep up with the clock.
        const stepLen = Math.min(dist, WALK_SPEED * dt * Math.max(1, s.timeScale / 30));
        npc.x += (dx / dist) * stepLen;
        npc.z += (dz / dist) * stepLen;
        npc.heading = Math.atan2(dx, dz);
        npc.moving = true;
      } else {
        npc.moving = false;
        if (target.exit) npc.present = false;
      }
    }
    return events;
  }

  apply(cmd: Command): SimEvent[] {
    const s = this.state;
    switch (cmd.type) {
      case "join": {
        const { spawn } = this.district;
        s.players[cmd.playerId] = { id: cmd.playerId, name: cmd.name, role: cmd.role, x: spawn.x, z: spawn.z, heading: spawn.heading };
        this.lastMoveAt.set(cmd.playerId, this.elapsed);
        return [{ type: "playerJoined", playerId: cmd.playerId }];
      }
      case "leave":
        delete s.players[cmd.playerId];
        this.lastMoveAt.delete(cmd.playerId);
        return [{ type: "playerLeft", playerId: cmd.playerId }];
      case "move": {
        const p = s.players[cmd.playerId];
        if (!p || ![cmd.x, cmd.z, cmd.heading].every(Number.isFinite)) return [];
        // The client predicts its own movement; the simulation only accepts plausible steps.
        const since = Math.max(0.05, this.elapsed - (this.lastMoveAt.get(cmd.playerId) ?? 0));
        const b = this.district.bounds;
        const inBounds = cmd.x >= b.minX && cmd.x <= b.maxX && cmd.z >= b.minZ && cmd.z <= b.maxZ;
        if (!inBounds || Math.hypot(cmd.x - p.x, cmd.z - p.z) > MAX_PLAYER_SPEED * since + 1.5 || insideSolid(this.district, cmd.x, cmd.z)) {
          return [{ type: "rejected", playerId: cmd.playerId, reason: "move" }];
        }
        this.lastMoveAt.set(cmd.playerId, this.elapsed);
        Object.assign(p, { x: cmd.x, z: cmd.z, heading: cmd.heading });
        return [];
      }
      case "setTime":
        if (cmd.paused !== undefined) s.paused = cmd.paused;
        if (cmd.timeScale !== undefined && TIME_SCALES.includes(cmd.timeScale)) s.timeScale = cmd.timeScale;
        return [];
    }
  }

  /** NPCs within `radius` metres of a point: the only ones worth "waking" for conversation. */
  npcsNear(x: number, z: number, radius: number): NpcState[] {
    return Object.values(this.state.npcs).filter((n) => n.present && Math.hypot(n.x - x, n.z - z) <= radius);
  }

  snapshot(): WorldState {
    return structuredClone(this.state);
  }

  restore(snapshot: WorldState) {
    this.state = structuredClone(snapshot);
    this.lastSlot = romanHour(this.state.clock).slot;
    this.lastDay = this.state.clock.day;
  }
}

export function routineFor(profile: NpcProfile, slot: number): RoutineEntry | undefined {
  const night = slot >= 12;
  const hora = night ? slot - 11 : slot + 1;
  return profile.routine.find((r) => !!r.night === night && r.hours.includes(hora));
}

/** True when a point (with a body radius) is inside a solid building footprint. */
export function insideSolid(district: District, x: number, z: number, radius = 0.4): boolean {
  for (const b of district.buildings) {
    if (b.solid === false) continue;
    if (b.r) {
      if (Math.hypot(x - b.x, z - b.z) < b.r + radius) return true;
    } else if (Math.abs(x - b.x) < b.w / 2 + radius && Math.abs(z - b.z) < b.d / 2 + radius) {
      return true;
    }
  }
  return false;
}
