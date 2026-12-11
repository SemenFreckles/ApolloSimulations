import { advance, formatDate, MAX_YEAR, MIN_YEAR, romanHour, type Clock } from "./time";
import type { Anchor, Command, Content, District, NpcProfile, NpcState, RoutineEntry, SimEvent, WorldState } from "./types";

export interface WorldOptions {
  clock: Clock;
  timeScale?: number;
}

/** Walking pace in metres per real second. Movement is real-time; the calendar runs on timeScale. */
export const WALK_SPEED = 1.4;
export const MAX_PLAYER_SPEED = 7;
export const TIME_SCALES = [0, 1, 30, 120, 600];
/** How close a player must come to a road out of a district to be carried along it. */
export const TRAVEL_RADIUS = 2.5;
const FOLLOW_DISTANCE = 2.2;

interface Placed {
  anchor: Anchor;
  district: District;
}

/**
 * The simulation. It owns world state and advances it; it knows nothing about rendering,
 * networking or language models. Anything that wants to change the world sends a Command;
 * anything that wants to show the world reads `state` and the events returned by `step`.
 */
export class World {
  state: WorldState;
  private anchors = new Map<string, Placed>();
  private districts = new Map<string, District>();
  private profiles = new Map<string, NpcProfile>();
  private graphs = new Map<string, Map<string, string[]>>();
  private lastSlot: number;
  private lastDay: number;
  private lastMoveAt = new Map<string, number>();
  private elapsed = 0;

  constructor(private content: Content, options: WorldOptions) {
    for (const d of content.districts) {
      this.districts.set(d.id, d);
      const graph = new Map<string, string[]>();
      for (const a of d.anchors) {
        this.anchors.set(a.id, { anchor: a, district: d });
        graph.set(a.id, []);
      }
      for (const [a, b] of d.paths) {
        graph.get(a)?.push(b);
        graph.get(b)?.push(a);
      }
      this.graphs.set(d.id, graph);
    }
    for (const p of content.npcs) this.profiles.set(p.id, p);
    this.state = { clock: { ...options.clock }, timeScale: options.timeScale ?? 30, paused: false, npcs: {}, players: {} };
    const hour = romanHour(this.state.clock);
    this.lastSlot = hour.slot;
    this.lastDay = this.state.clock.day;
    for (const p of content.npcs) this.settle(p);
  }

  /** Puts someone where their routine has them at the current hour, without walking there. */
  private settle(p: NpcProfile) {
    const entry = routineFor(p, romanHour(this.state.clock).slot);
    const placed = entry && entry.at !== "offstage" ? this.anchors.get(entry.at) : undefined;
    const off = placed ? standOffset(p.id) : { x: 0, z: 0 };
    this.state.npcs[p.id] = {
      id: p.id, district: placed?.district.id ?? this.home.id, route: [], goal: entry?.at ?? "offstage", following: null,
      x: (placed?.anchor.x ?? 0) + off.x, z: (placed?.anchor.z ?? 0) + off.z, heading: 0, present: !!placed,
      at: entry?.at ?? "offstage", doing: entry?.doing ?? "", moving: false,
    };
  }

  /** The district new players arrive in. */
  get home(): District {
    return this.content.districts[0]!;
  }

  district(id: string): District {
    return this.districts.get(id) ?? this.home;
  }

  profile(npcId: string): NpcProfile | undefined {
    return this.profiles.get(npcId);
  }

  anchor(id: string): Anchor | undefined {
    return this.anchors.get(id)?.anchor;
  }

  private nearest(list: Anchor[], from: { x: number; z: number }): Anchor | undefined {
    let best: Anchor | undefined;
    let bestDist = Infinity;
    for (const a of list) {
      const dist = Math.hypot(a.x - from.x, a.z - from.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }
    return best;
  }

  /** The way out of a district for someone going somewhere that is not modelled. */
  private wayOut(district: District, from: { x: number; z: number }): Anchor | undefined {
    const exits = district.anchors.filter((a) => a.exit);
    const offstage = exits.filter((a) => !a.to);
    return this.nearest(offstage.length ? offstage : exits, from);
  }

  /** The road to take out of `from` to reach district `to`, crossing other districts if needed. */
  private roadToward(from: string, to: string): Anchor | undefined {
    const queue: { id: string; first?: Anchor }[] = [{ id: from }];
    const seen = new Set([from]);
    while (queue.length) {
      const { id, first } = queue.shift()!;
      if (id === to) return first;
      for (const a of this.districts.get(id)?.anchors ?? []) {
        const next = a.to && this.anchors.get(a.to)?.district.id;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push({ id: next, first: first ?? a });
        }
      }
    }
    return undefined;
  }

  /** Shortest walk along a district's paths, as a list of anchor ids ending at `goal`. */
  private routeTo(district: District, from: { x: number; z: number }, goal: string): string[] {
    const graph = this.graphs.get(district.id)!;
    const connected = district.anchors.filter((a) => graph.get(a.id)!.length > 0);
    const start = this.nearest(connected, from);
    if (!start || !graph.get(goal)?.length) return [goal];
    const pos = (id: string) => this.anchors.get(id)!.anchor;
    const dist = new Map<string, number>([[start.id, 0]]);
    const prev = new Map<string, string>();
    const open = new Set([start.id]);
    while (open.size) {
      let cur = "";
      for (const id of open) if (!cur || dist.get(id)! < dist.get(cur)!) cur = id;
      open.delete(cur);
      if (cur === goal) break;
      for (const next of graph.get(cur)!) {
        const a = pos(cur);
        const b = pos(next);
        const d = dist.get(cur)! + Math.hypot(a.x - b.x, a.z - b.z);
        if (d < (dist.get(next) ?? Infinity)) {
          dist.set(next, d);
          prev.set(next, cur);
          open.add(next);
        }
      }
    }
    if (!dist.has(goal)) return [goal];
    const route = [goal];
    while (prev.has(route[0]!)) route.unshift(prev.get(route[0]!)!);
    return route;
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
    // When time is accelerated, people hurry in proportion so routines keep up with the clock.
    const stride = WALK_SPEED * dt * Math.max(1, s.timeScale / 30);

    for (const npc of Object.values(s.npcs)) {
      if (npc.following) {
        this.follow(npc, stride);
        continue;
      }
      const entry = routineFor(this.profiles.get(npc.id)!, hour.slot);
      if (!entry) continue;
      if (entry.at !== npc.at || entry.doing !== npc.doing) {
        npc.at = entry.at;
        npc.doing = entry.doing;
        events.push({ type: "npcRoutine", npcId: npc.id, at: entry.at, doing: entry.doing });
      }
      // Coming back from somewhere unmodelled: appear at the nearest way in to the destination.
      if (!npc.present) {
        const dest = entry.at === "offstage" ? undefined : this.anchors.get(entry.at);
        const door = dest && this.wayOut(dest.district, dest.anchor);
        if (!dest || !door) continue;
        Object.assign(npc, { x: door.x, z: door.z, district: dest.district.id, present: true, goal: "", route: [] });
      }
      this.walk(npc, entry, stride);
    }
    return events;
  }

  private walk(npc: NpcState, entry: RoutineEntry, stride: number) {
    const here = this.districts.get(npc.district)!;
    const dest = entry.at === "offstage" ? undefined : this.anchors.get(entry.at);
    // Decide the goal inside this district: the place itself, the road toward it, or the way out.
    const goal = dest
      ? dest.district.id === here.id ? dest.anchor : this.roadToward(here.id, dest.district.id)
      : this.wayOut(here, npc);
    if (!goal) return;
    if (npc.goal !== goal.id) {
      npc.goal = goal.id;
      npc.route = this.routeTo(here, npc, goal.id);
    }
    let budget = stride;
    npc.moving = false;
    while (budget > 0 && npc.route.length) {
      const next = this.anchors.get(npc.route[0]!)!.anchor;
      // At the place itself, each person stands a little apart so several can share a spot.
      const last = npc.route.length === 1 && !next.exit;
      const dx = next.x + (last ? standOffset(npc.id).x : 0) - npc.x;
      const dz = next.z + (last ? standOffset(npc.id).z : 0) - npc.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.3) {
        npc.route.shift();
        continue;
      }
      const stepLen = Math.min(dist, budget);
      npc.x += (dx / dist) * stepLen;
      npc.z += (dz / dist) * stepLen;
      npc.heading = Math.atan2(dx, dz);
      npc.moving = true;
      budget -= stepLen;
    }
    if (npc.route.length) return;
    // Arrived at the goal.
    if (goal.to && dest && dest.district.id !== here.id) {
      const arrival = this.anchors.get(goal.to)!;
      Object.assign(npc, { x: arrival.anchor.x, z: arrival.anchor.z, district: arrival.district.id, goal: "", route: [] });
    } else if (!dest) {
      npc.present = false;
      npc.goal = "";
    }
  }

  /** A guide keeps a couple of paces behind the player and goes wherever they go. */
  private follow(npc: NpcState, stride: number) {
    const p = this.state.players[npc.following!];
    if (!p) {
      npc.following = null;
      return;
    }
    npc.at = "with_player";
    npc.doing = `walking with ${p.name} as a guide`;
    const dx = p.x - npc.x;
    const dz = p.z - npc.z;
    const dist = Math.hypot(dx, dz);
    if (npc.district !== p.district || !npc.present || dist > 30) {
      Object.assign(npc, { district: p.district, present: true, x: p.x - Math.sin(p.heading) * 1.5, z: p.z - Math.cos(p.heading) * 1.5, goal: "", route: [] });
      return;
    }
    npc.moving = dist > FOLLOW_DISTANCE;
    if (!npc.moving) return;
    // Keeps up with a hurrying player, but never overshoots.
    const stepLen = Math.min(dist - FOLLOW_DISTANCE, Math.max(stride, (stride / WALK_SPEED) * MAX_PLAYER_SPEED));
    npc.x += (dx / dist) * stepLen;
    npc.z += (dz / dist) * stepLen;
    npc.heading = Math.atan2(dx, dz);
  }

  apply(cmd: Command): SimEvent[] {
    const s = this.state;
    switch (cmd.type) {
      case "join": {
        const { spawn, id } = (cmd.district && this.district(cmd.district)) || this.home;
        s.players[cmd.playerId] = { id: cmd.playerId, name: cmd.name, role: cmd.role, district: id, x: spawn.x, z: spawn.z, heading: spawn.heading };
        this.lastMoveAt.set(cmd.playerId, this.elapsed);
        return [{ type: "playerJoined", playerId: cmd.playerId }];
      }
      case "leave":
        delete s.players[cmd.playerId];
        this.lastMoveAt.delete(cmd.playerId);
        for (const npc of Object.values(s.npcs)) if (npc.following === cmd.playerId) this.release(npc);
        return [{ type: "playerLeft", playerId: cmd.playerId }];
      case "move": {
        const p = s.players[cmd.playerId];
        // A move addressed to a district the player has already left is stale: drop it.
        if (!p || cmd.district !== p.district || ![cmd.x, cmd.z, cmd.heading].every(Number.isFinite)) return [];
        const district = this.districts.get(p.district)!;
        // The client predicts its own movement; the simulation only accepts plausible steps.
        const since = Math.max(0.05, this.elapsed - (this.lastMoveAt.get(cmd.playerId) ?? 0));
        const b = district.bounds;
        const inBounds = cmd.x >= b.minX && cmd.x <= b.maxX && cmd.z >= b.minZ && cmd.z <= b.maxZ;
        if (!inBounds || Math.hypot(cmd.x - p.x, cmd.z - p.z) > MAX_PLAYER_SPEED * since + 1.5 || insideSolid(district, cmd.x, cmd.z)) {
          return [{ type: "rejected", playerId: cmd.playerId, reason: "move" }];
        }
        this.lastMoveAt.set(cmd.playerId, this.elapsed);
        Object.assign(p, { x: cmd.x, z: cmd.z, heading: cmd.heading });
        // Walking out along a road that leads to another district carries the player there.
        const road = district.anchors.find((a) => a.to && Math.hypot(a.x - p.x, a.z - p.z) < TRAVEL_RADIUS);
        const arrival = road && this.anchors.get(road.to!);
        if (!road || !arrival) return [];
        const heading = arrival.anchor.heading ?? 0;
        Object.assign(p, {
          district: arrival.district.id, heading,
          x: arrival.anchor.x + Math.sin(heading) * (TRAVEL_RADIUS + 2.5),
          z: arrival.anchor.z + Math.cos(heading) * (TRAVEL_RADIUS + 2.5),
        });
        return [{ type: "playerTravelled", playerId: p.id, district: p.district, via: road.id }];
      }
      case "guide": {
        const npc = s.npcs[cmd.npcId];
        const p = s.players[cmd.playerId];
        if (!npc || !p || !this.profiles.get(cmd.npcId)?.guide) return [];
        if (cmd.on) {
          // A guide serves one person at a time. Unless summoned (a private-world comfort setting),
          // he must be asked face to face.
          if (npc.following && npc.following !== p.id) return [];
          if (!npc.following && !cmd.summon && (!npc.present || npc.district !== p.district || Math.hypot(npc.x - p.x, npc.z - p.z) > 8)) return [];
          npc.following = p.id;
        } else if (npc.following === p.id) this.release(npc);
        return [];
      }
      case "jump": {
        // Skipping time: the calendar moves at once and everyone is where their day has them.
        const year = Math.min(MAX_YEAR, Math.max(MIN_YEAR, Math.trunc(cmd.clock.year)));
        const day = Math.min(364, Math.max(0, Math.trunc(cmd.clock.day)));
        const minute = Math.min(1439, Math.max(0, cmd.clock.minute));
        if (![year, day, minute].every(Number.isFinite)) return [];
        s.clock = { year, day, minute };
        const hour = romanHour(s.clock);
        this.lastSlot = hour.slot;
        this.lastDay = day;
        for (const p of this.content.npcs) if (!s.npcs[p.id]?.following) this.settle(p);
        return [{ type: "dayChanged", date: formatDate(s.clock) }, { type: "hourChanged", label: hour.label, slot: hour.slot }];
      }
      case "place": {
        // Used when a saved moment is restored: the player is put where they stood.
        const p = s.players[cmd.playerId];
        const d = this.districts.get(cmd.district);
        if (!p || !d) return [];
        Object.assign(p, { district: d.id, x: cmd.x, z: cmd.z, heading: cmd.heading });
        this.lastMoveAt.set(p.id, this.elapsed);
        return [];
      }
      case "setTime":
        if (cmd.paused !== undefined) s.paused = cmd.paused;
        if (cmd.timeScale !== undefined && TIME_SCALES.includes(cmd.timeScale)) s.timeScale = cmd.timeScale;
        return [];
    }
  }

  private release(npc: NpcState) {
    npc.following = null;
    npc.goal = "";
    npc.route = [];
    npc.at = "";
  }

  /** NPCs within `radius` metres of a point in a district: the only ones worth "waking". */
  npcsNear(district: string, x: number, z: number, radius: number): NpcState[] {
    return Object.values(this.state.npcs).filter((n) => n.present && n.district === district && Math.hypot(n.x - x, n.z - z) <= radius);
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

function standOffset(id: string): { x: number; z: number } {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  const a = (h * Math.PI) / 180;
  return { x: Math.cos(a) * 0.7, z: Math.sin(a) * 0.7 };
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
