import { Room, type Client } from "colyseus";
import { content, news } from "@apollo/content";
import { World, dayOfYear, formatDate, romanHour, sunTimes, type NpcProfile, type NpcState, type PlayerState } from "@apollo/sim-core";
import { Limiter } from "./agent/limiter";
import { Minds } from "./agent/mind";
import type { PlayerView } from "./agent/prompt";

const TICK_MS = 100;
const TALK_RANGE = 6;
const HEAR_RANGE = 9;
const MAX_TEXT = 400;
/** Seconds between overheard lines for one player, and before the same person speaks again. */
const BARK_EVERY = 14;
const BARK_REPEAT = 90;

export const ROLES: Record<string, string> = {
  plebeian: "a freeborn Roman citizen of the plebs, in a plain tunic",
  freedperson: "a freed slave, now a citizen, in a tunic and a freedman's cap",
  peregrinus: "a free foreigner newly arrived in Rome, in travelling clothes",
  equestrian: "a Roman of equestrian rank, in a tunic with narrow purple stripes and a gold ring",
};

interface Session {
  view: PlayerView;
  key: string;
  busy: boolean;
  /** NPC currently or last spoken to, so they are not also given overheard lines. */
  talkingTo: string | null;
  nextBark: number;
  barked: Map<string, number>;
}

// One agent layer for the whole process: memories persist across rooms and reconnects.
const minds = new Minds();
const limiter = new Limiter(40, 10 * 60_000, 1500);

/** What the client may know about an NPC: enough to draw and address them, nothing private. */
const publicProfile = (p: NpcProfile) => ({
  id: p.id, name: p.name, trade: p.trade, garment: p.appearance.garment, color: p.appearance.color,
  accent: p.appearance.accent ?? null, toga: /toga/.test(p.appearance.garment), historical: p.historical, guide: !!p.guide,
});

/** Roma Mea: a private world. One room per player (plus, later, invited friends). */
export class RomaMeaRoom extends Room {
  maxClients = 8;
  private world!: World;
  private sessions = new Map<string, Session>();
  private elapsed = 0;

  onCreate() {
    // 9 April 2 BC, a little after sunrise: two months after Pater Patriae, a month before Mars Ultor.
    const day = dayOfYear(4, 9);
    this.world = new World(content, { clock: { year: -1, day, minute: sunTimes(day).sunrise + 100 }, timeScale: 30 });
    this.setPrivate(true);
    this.setSimulationInterval((ms) => this.tick(ms / 1000), TICK_MS);

    this.onMessage("move", (client, m: { district: string; x: number; z: number; heading: number }) => {
      const events = this.world.apply({ type: "move", playerId: client.sessionId, district: String(m?.district), x: +m?.x, z: +m?.z, heading: +m?.heading });
      const p = this.world.state.players[client.sessionId];
      for (const e of events) {
        if (!p) continue;
        if (e.type === "rejected") client.send("correct", { district: p.district, x: p.x, z: p.z });
        if (e.type === "playerTravelled") {
          const road = this.world.anchor(e.via);
          client.send("travel", { district: p.district, x: p.x, z: p.z, heading: p.heading, by: road?.label ?? "" });
          client.send("state", this.view(p));
        }
      }
    });

    this.onMessage("time", (_client, m: { paused?: boolean; timeScale?: number }) => {
      this.world.apply({
        type: "setTime",
        paused: typeof m?.paused === "boolean" ? m.paused : undefined,
        timeScale: typeof m?.timeScale === "number" ? m.timeScale : undefined,
      });
    });

    this.onMessage("settings", (client, m: Partial<PlayerView>) => {
      const s = this.sessions.get(client.sessionId);
      if (!s) return;
      if (m?.language === "english" || m?.language === "original") s.view.language = m.language;
      if (m?.intensity === "standard" || m?.intensity === "gentle") s.view.intensity = m.intensity;
    });

    this.onMessage("guide", (client, m: { npcId: string; on: boolean }) => {
      // Roma Mea is the player's own world: the guide is a comfort setting, so he comes when called.
      this.world.apply({ type: "guide", playerId: client.sessionId, npcId: String(m?.npcId), on: !!m?.on, summon: true });
    });

    this.onMessage("speak", (client, m: { npcId: string; text: string }) => void this.speak(client, m));

    // The player has turned to someone: counts as a new meeting in that person's memory.
    this.onMessage("approach", (client, m: { npcId: string }) => {
      const s = this.sessions.get(client.sessionId);
      const npcId = String(m?.npcId);
      if (!s || !this.world.profile(npcId)) return;
      s.talkingTo = npcId;
      void minds.memory.meet(s.key, npcId);
    });

    // Instant exit: always honoured, no confirmation, no cooldown.
    this.onMessage("exit", (client) => client.leave());
  }

  onJoin(client: Client, options: { name?: string; role?: string; language?: string; intensity?: string; key?: string; start?: string }) {
    const name = String(options?.name ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 24) || "Viator";
    const roleId = options?.role && ROLES[options.role] ? options.role : "peregrinus";
    this.sessions.set(client.sessionId, {
      view: {
        name, role: ROLES[roleId]!,
        language: options?.language === "original" ? "original" : "english",
        intensity: options?.intensity === "gentle" ? "gentle" : "standard",
      },
      key: String(options?.key ?? client.sessionId).slice(0, 64),
      busy: false, talkingTo: null, nextBark: this.elapsed + 8, barked: new Map(),
    });
    this.world.apply({ type: "join", playerId: client.sessionId, name, role: roleId, district: typeof options?.start === "string" ? options.start : undefined });
    const you = this.world.state.players[client.sessionId]!;
    client.send("init", { you, npcs: content.npcs.map(publicProfile), live: minds.live });
    client.send("state", this.view(you));
  }

  onLeave(client: Client) {
    this.world.apply({ type: "leave", playerId: client.sessionId });
    this.sessions.delete(client.sessionId);
  }

  private tick(dt: number) {
    this.elapsed += dt;
    for (const e of this.world.step(dt)) {
      if (e.type === "hourChanged" || e.type === "dayChanged") this.broadcast("event", e);
    }
    for (const client of this.clients) {
      const p = this.world.state.players[client.sessionId];
      if (!p) continue;
      client.send("state", this.view(p));
      void this.overhear(client, p);
    }
  }

  /** Each player is sent only the district they are standing in. */
  private view(p: PlayerState) {
    const s = this.world.state;
    const r = (n: number) => Math.round(n * 100) / 100;
    const npcs = Object.values(s.npcs).filter((n) => n.present && n.district === p.district);
    return {
      clock: s.clock, timeScale: s.timeScale, paused: s.paused, district: p.district,
      date: formatDate(s.clock), hour: romanHour(s.clock).label,
      guide: Object.values(s.npcs).find((n) => n.following === p.id)?.id ?? null,
      npcs: npcs.map((n) => ({ id: n.id, x: r(n.x), z: r(n.z), h: r(n.heading), m: n.moving, doing: n.doing })),
      players: Object.values(s.players).filter((o) => o.district === p.district).map((o) => ({ id: o.id, name: o.name, x: r(o.x), z: r(o.z), h: r(o.heading) })),
    };
  }

  private placeOf(npc: NpcState): string {
    const district = this.world.district(npc.district);
    if (npc.following) return `walking in the ${district.name}`;
    return npc.moving ? `walking through the ${district.name}` : this.world.anchor(npc.at)?.label ?? `in the ${district.name}`;
  }

  /** Names of the buildings closest to a point: what a guide can see to talk about. */
  private nearby(p: PlayerState): string[] {
    const seen = new Set<string>();
    return this.world.district(p.district).buildings
      .filter((b) => b.kind !== "none" && b.kind !== "block" && b.kind !== "hill")
      .map((b) => ({ b, dist: Math.max(0, Math.hypot(b.x - p.x, b.z - p.z) - Math.max(b.w, b.d) / 2) }))
      .filter((x) => x.dist < 70)
      .sort((a, b) => a.dist - b.dist)
      .filter(({ b }) => !seen.has(b.name) && seen.add(b.name))
      .slice(0, 6)
      .map(({ b, dist }) => `${b.name}${b.state === "under_construction" ? " (being rebuilt)" : ""}, ${dist < 12 ? "right here" : `${Math.round(dist / 10) * 10} paces off`}`);
  }

  /** Now and then, someone near the player says something to no one in particular. */
  private async overhear(client: Client, p: PlayerState) {
    const s = this.sessions.get(client.sessionId);
    if (!s || this.elapsed < s.nextBark || this.world.state.paused) return;
    s.nextBark = this.elapsed + BARK_EVERY * (0.7 + Math.random() * 0.6);
    const npc = this.world
      .npcsNear(p.district, p.x, p.z, HEAR_RANGE)
      .filter((n) => n.id !== s.talkingTo && !n.following && !n.moving && this.elapsed - (s.barked.get(n.id) ?? -Infinity) > BARK_REPEAT)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const profile = npc && this.world.profile(npc.id);
    if (!npc || !profile) return;
    s.barked.set(npc.id, this.elapsed);
    const line = await minds.bark(profile, npc, this.placeOf(npc), this.world.state.clock, news, s.view.language === "original");
    if (line) client.send("bark", { npcId: npc.id, ...line });
  }

  private async speak(client: Client, m: { npcId: string; text: string }) {
    const session = this.sessions.get(client.sessionId);
    const player = this.world.state.players[client.sessionId];
    const text = String(m?.text ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, MAX_TEXT);
    if (!session || !player || !text) return;
    const npcId = String(m?.npcId);
    const fail = (reason: string) => client.send("reply", { npcId, error: reason });

    // Only NPCs near a player are ever "woken": distance is checked against the simulation.
    const npc = this.world.npcsNear(player.district, player.x, player.z, TALK_RANGE).find((n) => n.id === npcId);
    const profile = this.world.profile(npcId);
    if (!npc || !profile) return fail("too_far");
    if (session.busy) return fail("busy");
    const limited = limiter.check(session.key);
    if (limited) return fail(limited);

    session.busy = true;
    session.talkingTo = npcId;
    try {
      const reply = await minds.talk({
        profile, others: content.npcs, npc, place: this.placeOf(npc),
        clock: this.world.state.clock, news, player: session.view, playerKey: session.key, text,
        guiding: npc.following === player.id ? { district: this.world.district(player.district).name, nearby: this.nearby(player) } : undefined,
      });
      client.send("reply", { npcId, ...reply, live: minds.live });
    } finally {
      session.busy = false;
    }
  }
}
