import { Room, type Client } from "colyseus";
import { content, news } from "@apollo/content";
import { World, dayOfYear, formatDate, romanHour, sunTimes, type NpcProfile } from "@apollo/sim-core";
import { Limiter } from "./agent/limiter";
import { Minds } from "./agent/mind";
import type { PlayerView } from "./agent/prompt";

const TICK_MS = 100;
const TALK_RANGE = 6;
const MAX_TEXT = 400;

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

  onCreate() {
    // 9 April 2 BC, a little after sunrise: two months after Pater Patriae, a month before Mars Ultor.
    const day = dayOfYear(4, 9);
    this.world = new World(content, { clock: { year: -1, day, minute: sunTimes(day).sunrise + 100 }, timeScale: 30 });
    this.setPrivate(true);
    this.setSimulationInterval((ms) => this.tick(ms / 1000), TICK_MS);

    this.onMessage("move", (client, m: { x: number; z: number; heading: number }) => {
      for (const e of this.world.apply({ type: "move", playerId: client.sessionId, x: +m?.x, z: +m?.z, heading: +m?.heading })) {
        if (e.type === "rejected") {
          const p = this.world.state.players[client.sessionId];
          if (p) client.send("correct", { x: p.x, z: p.z });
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

    this.onMessage("speak", (client, m: { npcId: string; text: string }) => void this.speak(client, m));

    // Instant exit: always honoured, no confirmation, no cooldown.
    this.onMessage("exit", (client) => client.leave());
  }

  onJoin(client: Client, options: { name?: string; role?: string; language?: string; intensity?: string; key?: string }) {
    const name = String(options?.name ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 24) || "Viator";
    const roleId = options?.role && ROLES[options.role] ? options.role : "peregrinus";
    this.sessions.set(client.sessionId, {
      view: {
        name, role: ROLES[roleId]!,
        language: options?.language === "original" ? "original" : "english",
        intensity: options?.intensity === "gentle" ? "gentle" : "standard",
      },
      key: String(options?.key ?? client.sessionId).slice(0, 64),
      busy: false,
    });
    this.world.apply({ type: "join", playerId: client.sessionId, name, role: roleId });
    client.send("init", {
      you: this.world.state.players[client.sessionId],
      npcs: content.npcs.map(publicProfile),
      live: minds.live,
    });
    client.send("state", this.view());
  }

  onLeave(client: Client) {
    this.world.apply({ type: "leave", playerId: client.sessionId });
    this.sessions.delete(client.sessionId);
  }

  private tick(dt: number) {
    for (const e of this.world.step(dt)) {
      if (e.type === "hourChanged" || e.type === "dayChanged") this.broadcast("event", e);
    }
    this.broadcast("state", this.view());
  }

  private view() {
    const s = this.world.state;
    const r = (n: number) => Math.round(n * 100) / 100;
    return {
      clock: s.clock, timeScale: s.timeScale, paused: s.paused,
      date: formatDate(s.clock), hour: romanHour(s.clock).label,
      npcs: Object.values(s.npcs).filter((n) => n.present).map((n) => ({ id: n.id, x: r(n.x), z: r(n.z), h: r(n.heading), m: n.moving, doing: n.doing })),
      players: Object.values(s.players).map((p) => ({ id: p.id, name: p.name, x: r(p.x), z: r(p.z), h: r(p.heading) })),
    };
  }

  private async speak(client: Client, m: { npcId: string; text: string }) {
    const session = this.sessions.get(client.sessionId);
    const player = this.world.state.players[client.sessionId];
    const text = String(m?.text ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, MAX_TEXT);
    if (!session || !player || !text) return;
    const npcId = String(m?.npcId);
    const fail = (reason: string) => client.send("reply", { npcId, error: reason });

    // Only NPCs near a player are ever "woken": distance is checked against the simulation.
    const npc = this.world.npcsNear(player.x, player.z, TALK_RANGE).find((n) => n.id === npcId);
    const profile = this.world.profile(npcId);
    if (!npc || !profile) return fail("too_far");
    if (session.busy) return fail("busy");
    const limited = limiter.check(session.key);
    if (limited) return fail(limited);

    session.busy = true;
    try {
      const anchor = this.world.district.anchors.find((a) => a.id === npc.at);
      const reply = await minds.talk({
        profile, others: content.npcs, npc, place: npc.moving ? "walking through the Forum" : anchor?.label ?? "in the Forum",
        clock: this.world.state.clock, news, player: session.view, playerKey: session.key, text,
      });
      client.send("reply", { npcId, ...reply, live: minds.live });
    } finally {
      session.busy = false;
    }
  }
}
