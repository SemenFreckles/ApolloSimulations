import { Room, ServerError, type Client } from "colyseus";
import { romeAllowed } from "@apollo/config/src/rome";
import { content } from "@apollo/content";
import {
  World, formatCoins, formatDate, priceOf, romanHour, supplyNote,
  type Clock, type NewsItem, type NpcProfile, type NpcState, type PlayerState, type SimEvent,
} from "@apollo/sim-core";
import { Limiter } from "./agent/limiter";
import { Minds } from "./agent/mind";
import type { PlayerView } from "./agent/prompt";

export const TICK_MS = 100;
const TALK_RANGE = 6;
const HEAR_RANGE = 9;
const MAX_TEXT = 400;
/** Seconds between overheard lines for one player, and before the same person speaks again. */
const BARK_EVERY = 14;
const BARK_REPEAT = 90;

export interface Session {
  view: PlayerView;
  /** The secret that identifies this person across visits. Never sent to anyone else. */
  key: string;
  /** Social rank as NPCs and attendants judge it. */
  rank: string;
  /** How other players see this one. */
  look: { color: string; card: string };
  busy: boolean;
  /** NPC currently or last spoken to, so they are not also given overheard lines. */
  talkingTo: string | null;
  nextBark: number;
  barked: Map<string, number>;
  /** The last herald's cry this player was sent. */
  heralded?: string;
}

// One agent layer for the whole process: memories persist across rooms and reconnects.
export const minds = new Minds();
const limiter = new Limiter(40, 10 * 60_000, 1500);

export const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max);
export const cleanName = (v: unknown) => String(v ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 24) || "Viator";

/** What the client may know about an NPC: enough to draw and address them, nothing private. */
const publicProfile = (p: NpcProfile) => ({
  id: p.id, name: p.name, trade: p.trade, garment: p.appearance.garment, color: p.appearance.color,
  accent: p.appearance.accent ?? null, toga: /toga/.test(p.appearance.garment), historical: p.historical, guide: !!p.guide,
  sells: p.sells ?? [], hires: content.jobs?.find((j) => j.id === p.hires)?.title ?? null,
});
export const npcList = () => content.npcs.map(publicProfile);

const REFUSALS: Record<string, string> = {
  too_far: "You are too far away for that.",
  not_sold: "They do not sell that.",
  cannot_afford: "You do not have the coins for that.",
  nothing_to_eat: "You have nothing of that to eat.",
  no_work: "They have no work to offer.",
  worked_today: "They have already paid you for today's work. Come back tomorrow.",
  busy: "You already have work in hand. Finish it or give it up first.",
  nothing_to_give: "You do not have that to give.",
};

/**
 * What every Rome has in common, private or shared: the simulation, walking, talking to
 * people, overhearing them, buying, working, and the staged public events.
 */
export abstract class RomaRoom extends Room {
  protected world!: World;
  protected sessions = new Map<string, Session>();
  protected elapsed = 0;
  /** Whether the guide comes when called, or must be found and asked. */
  protected summon = false;

  /**
   * Rome is hidden from users unless FEATURE_ROME_SIM=true. While it is hidden, only someone
   * holding the signed pass the main app gives its admins may join a room.
   */
  async onAuth(_client: Client, options: { pass?: unknown } | undefined) {
    if (!(await romeAllowed(options?.pass))) throw new ServerError(403, "Rome is not open.");
    return true;
  }

  /** The events of this world: recorded history unless someone has changed it. */
  protected get timeline(): NewsItem[] {
    return this.world.timeline;
  }
  protected set timeline(t: NewsItem[]) {
    this.world.timeline = t;
  }

  // ── what a particular kind of Rome decides ──
  protected abstract modeName(): string;
  /** Whether people keep a memory of conversations. */
  protected remembers(): boolean {
    return true;
  }
  /** Whose memory an NPC files a player under. */
  protected memoryKey(s: Session): string {
    return s.key;
  }
  /** Whether attendants keep this player away from someone. */
  protected barred(_s: Session, _profile: NpcProfile): boolean {
    return false;
  }
  protected canSee(_viewer: PlayerState, _other: PlayerState): boolean {
    return true;
  }
  protected extras(_p: PlayerState): Record<string, unknown> {
    return {};
  }
  protected onSim(_e: SimEvent) {}

  protected start(clock: Clock, timeScale: number) {
    this.world = new World(content, { clock, timeScale });
    this.setSimulationInterval((ms) => this.tick(ms / 1000), TICK_MS);

    this.onMessage("move", (client, m: { district: string; x: number; z: number; heading: number }) => {
      const events = this.world.apply({ type: "move", playerId: client.sessionId, district: String(m?.district), x: +m?.x, z: +m?.z, heading: +m?.heading });
      const p = this.world.state.players[client.sessionId];
      if (!p) return;
      for (const e of events) {
        if (e.type === "rejected") client.send("correct", { district: p.district, x: p.x, z: p.z });
        if (e.type === "playerTravelled") {
          const road = this.world.anchor(e.via);
          client.send("travel", { district: p.district, x: p.x, z: p.z, heading: p.heading, by: road?.label ?? "" });
          client.send("state", this.view(p));
        }
      }
      this.tell(events);
    });

    this.onMessage("settings", (client, m: Partial<PlayerView>) => {
      const s = this.sessions.get(client.sessionId);
      if (!s) return;
      if (m?.language === "english" || m?.language === "original") s.view.language = m.language;
      if (m?.intensity === "standard" || m?.intensity === "gentle") s.view.intensity = m.intensity;
    });

    this.onMessage("guide", (client, m: { npcId: string; on: boolean }) => {
      this.world.apply({ type: "guide", playerId: client.sessionId, npcId: String(m?.npcId), on: !!m?.on, summon: this.summon });
    });

    this.onMessage("speak", (client, m: { npcId: string; text: string }) => void this.speak(client, m));

    // The player has turned to someone: counts as a new meeting in that person's memory.
    this.onMessage("approach", (client, m: { npcId: string }) => {
      const s = this.sessions.get(client.sessionId);
      const npcId = String(m?.npcId);
      if (!s || !this.world.profile(npcId)) return;
      s.talkingTo = npcId;
      if (this.remembers()) void minds.memory.meet(this.memoryKey(s), npcId);
    });

    // ── getting by: buying, eating, working ──
    const me = (client: Client) => client.sessionId;
    this.onMessage("buy", (c, m: { npcId: string; good: string }) => this.tell(this.world.apply({ type: "buy", playerId: me(c), npcId: String(m?.npcId), good: String(m?.good) })));
    this.onMessage("eat", (c, m: { good: string }) => this.tell(this.world.apply({ type: "eat", playerId: me(c), good: String(m?.good) })));
    this.onMessage("takeJob", (c, m: { npcId: string }) => this.tell(this.world.apply({ type: "takeJob", playerId: me(c), npcId: String(m?.npcId) })));
    this.onMessage("quitJob", (c) => this.tell(this.world.apply({ type: "quitJob", playerId: me(c) })));

    // Instant exit: always honoured, no confirmation, no cooldown.
    this.onMessage("exit", (client) => client.leave());
  }

  /** Registers someone in this room and puts them in the world. */
  protected enter(client: Client, opts: { name: string; role: string; rank: string; key: string; language?: string; intensity?: string; district?: string; look: Session["look"] }): Session {
    const session: Session = {
      view: {
        name: opts.name, role: opts.role,
        language: opts.language === "original" ? "original" : "english",
        intensity: opts.intensity === "gentle" ? "gentle" : "standard",
      },
      key: opts.key, rank: opts.rank, look: opts.look,
      busy: false, talkingTo: null, nextBark: this.elapsed + 8, barked: new Map(),
    };
    this.sessions.set(client.sessionId, session);
    this.world.apply({ type: "join", playerId: client.sessionId, name: opts.name, role: opts.rank, district: opts.district });
    return session;
  }

  protected depart(client: Client) {
    this.world.apply({ type: "leave", playerId: client.sessionId });
    this.sessions.delete(client.sessionId);
  }

  protected clientOf(playerId: string): Client | undefined {
    return this.clients.find((c) => c.sessionId === playerId);
  }

  protected notice(client: Client | undefined, text: string) {
    client?.send("notice", { text });
  }

  /** Tells the people concerned what has just happened to them, in words. */
  protected tell(events: SimEvent[]) {
    for (const e of events) {
      const name = (npcId: string) => this.world.profile(npcId)?.name ?? "They";
      const good = (id: string | null) => content.goods?.find((g) => g.id === id)?.name ?? "";
      switch (e.type) {
        case "bought":
          this.notice(this.clientOf(e.playerId), `You buy ${good(e.good)} from ${name(e.npcId)} for ${formatCoins(e.price)}.`);
          break;
        case "ate":
          this.notice(this.clientOf(e.playerId), `You have ${good(e.good)}.`);
          break;
        case "jobTaken": {
          const job = this.world.job(e.job)!;
          this.notice(this.clientOf(e.playerId), `${name(job.employer)}: “${job.brief}” Go to ${job.steps[0]!.label}.`);
          break;
        }
        case "jobProgress":
          this.notice(this.clientOf(e.playerId), `Done. Now to ${e.next}.`);
          break;
        case "jobDone":
          this.notice(this.clientOf(e.playerId), `The work is finished. ${name(this.world.job(e.job)!.employer)} counts out ${formatCoins(e.pay)}.`);
          break;
        case "gave": {
          const what = [e.coins ? formatCoins(e.coins) : "", good(e.good)].filter(Boolean).join(" and ");
          const from = this.world.state.players[e.playerId];
          const to = this.world.state.players[e.to];
          this.notice(this.clientOf(e.playerId), `You give ${what} to ${to?.name ?? "them"}.`);
          this.notice(this.clientOf(e.to), `${from?.name ?? "Someone"} gives you ${what}.`);
          break;
        }
        case "refused":
          this.notice(this.clientOf(e.playerId), REFUSALS[e.reason] ?? "That cannot be done.");
          break;
      }
      this.onSim(e);
    }
  }

  private tick(dt: number) {
    this.elapsed += dt;
    for (const e of this.world.step(dt)) {
      if (e.type === "hourChanged" || e.type === "dayChanged") this.broadcast("event", e);
      this.onSim(e);
    }
    for (const client of this.clients) {
      const p = this.world.state.players[client.sessionId];
      if (!p) continue;
      client.send("state", this.view(p));
      this.announce(client, p);
      void this.overhear(client, p);
    }
  }

  /**
   * At a staged event a herald calls out what is happening. Everyone in that district hears
   * each cry once, including someone who walks in after it was first made.
   */
  private announce(client: Client, p: PlayerState) {
    const scene = this.world.sceneNow();
    const s = this.sessions.get(client.sessionId);
    if (!scene || !s || scene.district !== p.district) return;
    const hora = romanHour(this.world.state.clock).hora;
    const latest = scene.announcements.filter((a) => a.hora <= hora).at(-1);
    const key = latest && `${scene.eventId}:${this.world.state.clock.year}:${latest.hora}`;
    if (!latest || s.heralded === key) return;
    s.heralded = key!;
    client.send("announce", { text: latest.text, original: s.view.language === "original" ? latest.original ?? null : null });
  }

  /** Each player is sent only the district they are standing in. */
  protected view(p: PlayerState) {
    const s = this.world.state;
    const r = (n: number) => Math.round(n * 100) / 100;
    const npcs = Object.values(s.npcs).filter((n) => n.present && n.district === p.district);
    const scene = this.world.sceneNow();
    const job = this.world.job(p.job?.id);
    return {
      clock: s.clock, timeScale: s.timeScale, paused: s.paused, district: p.district, mode: this.modeName(),
      date: formatDate(s.clock), hour: romanHour(s.clock).label,
      guide: Object.values(s.npcs).find((n) => n.following === p.id)?.id ?? null,
      npcs: npcs.map((n) => ({ id: n.id, x: r(n.x), z: r(n.z), h: r(n.heading), m: n.moving, doing: n.doing })),
      players: Object.values(s.players)
        .filter((o) => o.id !== p.id && o.district === p.district && this.canSee(p, o))
        .map((o) => ({ id: o.id, name: o.name, x: r(o.x), z: r(o.z), h: r(o.heading), ...this.sessions.get(o.id)?.look })),
      scene: scene && scene.district === p.district ? { id: scene.eventId, description: scene.description, noteId: scene.noteId ?? null, crowd: scene.crowd } : null,
      me: {
        purse: p.purse, coins: formatCoins(p.purse), inventory: p.inventory, fed: Math.round(p.fed),
        job: p.job && job ? { title: job.title, next: job.steps[p.job.step]!.label, round: p.job.round + 1, rounds: job.rounds, anchor: job.steps[p.job.step]!.anchor } : null,
        prices: Object.fromEntries((content.goods ?? []).map((g) => [g.id, priceOf(g, s.clock)])),
      },
      ...this.extras(p),
    };
  }

  protected placeOf(npc: NpcState): string {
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
    const line = await minds.bark(profile, npc, this.placeOf(npc), this.world.state.clock, this.timeline, s.view.language === "original");
    if (line) client.send("bark", { npcId: npc.id, ...line });
  }

  /** What the person being spoken to knows about trade and work today. */
  private dealings(profile: NpcProfile, p: PlayerState): string[] {
    const clock = this.world.state.clock;
    const lines = [supplyNote(clock)];
    const sold = (content.goods ?? []).filter((g) => profile.sells?.includes(g.id));
    if (sold.length) lines.push(`You sell ${sold.map((g) => `${g.name} for ${formatCoins(priceOf(g, clock))}`).join(", ")}. If the visitor wants to buy, tell them the price; they pay you and you hand it over.`);
    const job = this.world.job(profile.hires);
    if (job) {
      if (p.job?.id === job.id) lines.push(`This visitor is working for you today: ${job.title.toLowerCase()} (${p.job.round} of ${job.rounds} done). You pay ${formatCoins(job.pay)} when it is finished, not before.`);
      else lines.push(`You have casual work for anyone willing: ${job.title.toLowerCase()}, for ${formatCoins(job.pay)}. If the visitor asks for work, offer it in your own words.`);
    }
    return lines;
  }

  private async speak(client: Client, m: { npcId: string; text: string }) {
    const session = this.sessions.get(client.sessionId);
    const player = this.world.state.players[client.sessionId];
    const text = cleanText(m?.text, MAX_TEXT);
    if (!session || !player || !text) return;
    const npcId = String(m?.npcId);
    const fail = (reason: string) => client.send("reply", { npcId, error: reason });

    // Only NPCs near a player are ever "woken": distance is checked against the simulation.
    const npc = this.world.npcsNear(player.district, player.x, player.z, TALK_RANGE).find((n) => n.id === npcId);
    const profile = this.world.profile(npcId);
    if (!npc || !profile) return fail("too_far");
    if (this.barred(session, profile)) return fail("barred");
    if (session.busy) return fail("busy");
    const limited = limiter.check(session.key);
    if (limited) return fail(limited);

    session.busy = true;
    session.talkingTo = npcId;
    try {
      const reply = await minds.talk({
        profile, others: content.npcs, npc, place: this.placeOf(npc),
        clock: this.world.state.clock, news: this.timeline, player: session.view, playerKey: this.memoryKey(session), text,
        remember: this.remembers(), context: this.dealings(profile, player),
        guiding: npc.following === player.id ? { district: this.world.district(player.district).name, nearby: this.nearby(player) } : undefined,
      });
      client.send("reply", { npcId, ...reply, live: minds.live });
    } finally {
      session.busy = false;
    }
  }
}
