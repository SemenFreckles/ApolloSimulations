import { Room, type Client } from "colyseus";
import { randomUUID } from "node:crypto";
import { content, news, whatifs } from "@apollo/content";
import {
  MAX_YEAR, MIN_YEAR, World, absoluteDay, dayOfYear, formatDate, morningOf, nextEvent, romanHour, sunTimes,
  type Clock, type NewsItem, type NpcProfile, type NpcState, type PlayerState,
} from "@apollo/sim-core";
import { Limiter } from "./agent/limiter";
import { Minds } from "./agent/mind";
import type { PlayerView } from "./agent/prompt";
import { MODES, chooseSaves, pruneAutos, removeSave, type Divergence, type Mode, type Save, type SaveMeta } from "./saves";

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
const saves = chooseSaves().then((b) => (console.log(`[saves] Saved moments are stored in ${b.name}`), b));
/** Changing history calls the stronger model: a few an hour is plenty. */
const divergeLimiter = new Limiter(8, 60 * 60_000, 5000);
const MAX_SAVES = 200;

const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, max);
/** A date for lists: without the year from the founding of the city, to keep it short. */
const dateOf = (n: { year: number; day: number }) => formatDate({ year: n.year, day: n.day, minute: 0 }).replace(/ \(\d+ AUC\)/, "");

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
  private mode: Mode = "live";
  /** The events of this world: recorded history until the player changes it. */
  private timeline: NewsItem[] = [...news];
  private divergences: Divergence[] = [];
  /** The save this world last came from or made: the parent of the next one. */
  private head: string | null = null;
  /** The person whose Rome this is. Only they control time, saves and history. */
  private owner: string | null = null;
  private working = false;

  onCreate(options: { mode?: string; date?: { year?: number; month?: number; day?: number } }) {
    // Default: 9 April 2 BC, a little after sunrise: two months after Pater Patriae, a month before Mars Ultor.
    const d = options?.date;
    const year = Number.isInteger(d?.year) ? Math.min(MAX_YEAR, Math.max(MIN_YEAR, d!.year!)) : -1;
    const month = Number.isInteger(d?.month) ? Math.min(12, Math.max(1, d!.month!)) : 4;
    const day = Math.min(364, dayOfYear(month, Number.isInteger(d?.day) ? Math.min(31, Math.max(1, d!.day!)) : 9));
    if (MODES.includes(options?.mode as Mode)) this.mode = options.mode as Mode;
    this.world = new World(content, { clock: { year, day, minute: sunTimes(day).sunrise + 100 }, timeScale: 30 });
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

    this.onMessage("time", (client, m: { paused?: boolean; timeScale?: number }) => {
      if (client.sessionId !== this.owner) return;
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
      if (this.mode !== "witness") void minds.memory.meet(s.key, npcId);
    });

    // ── private-world controls: only the owner of this Rome may use them ──
    const owned = <T>(fn: (client: Client, m: T) => unknown) => (client: Client, m: T) => {
      if (client.sessionId === this.owner) void fn(client, m);
    };
    this.onMessage("mode", owned((client, m: { mode: string }) => {
      if (!MODES.includes(m?.mode as Mode)) return;
      this.mode = m.mode as Mode;
      for (const s of this.sessions.values()) s.view.learning = this.mode === "study";
      // Study comes with the guide.
      const guide = content.npcs.find((n) => n.guide);
      if (this.mode === "study" && guide) this.world.apply({ type: "guide", playerId: client.sessionId, npcId: guide.id, on: true, summon: true });
      void this.sendTimeline();
    }));
    this.onMessage("skip", owned((client, m: { to: string }) => this.skip(client, String(m?.to))));
    this.onMessage("save", owned((client, m: { name: string }) => this.capture(client, cleanText(m?.name, 60) || "Saved moment", "manual")));
    this.onMessage("load", owned((client, m: { id: string }) => this.rewind(client, String(m?.id))));
    this.onMessage("deleteSave", owned(async (client, m: { id: string }) => {
      const key = this.sessions.get(client.sessionId)?.key;
      if (!key) return;
      const store = await saves;
      const gone = (await store.list(key)).find((x) => x.id === m?.id);
      if (!gone) return;
      await removeSave(store, key, gone.id);
      if (this.head === gone.id) this.head = gone.parentId;
      await this.sendTimeline();
    }));
    this.onMessage("compare", owned((client, m: { a: string; b: string }) => this.compare(client, String(m?.a), String(m?.b))));
    this.onMessage("diverge", owned((client, m: { option?: string; text?: string }) => this.diverge(client, m)));

    // Instant exit: always honoured, no confirmation, no cooldown.
    this.onMessage("exit", (client) => client.leave());
  }

  async onJoin(client: Client, options: { name?: string; role?: string; roleText?: string; language?: string; intensity?: string; key?: string; start?: string; resume?: boolean; guide?: boolean }) {
    const name = String(options?.name ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 24) || "Viator";
    const roleId = options?.role && ROLES[options.role] ? options.role : "peregrinus";
    // A role in the player's own words: kept to plain words, and only ever shown to NPCs as how the visitor appears.
    const custom = String(options?.roleText ?? "").replace(/[^\p{L}\p{N} ,.'-]/gu, "").trim().slice(0, 80);
    this.sessions.set(client.sessionId, {
      view: {
        name, role: custom || ROLES[roleId]!, learning: this.mode === "study",
        language: options?.language === "original" ? "original" : "english",
        intensity: options?.intensity === "gentle" ? "gentle" : "standard",
      },
      key: String(options?.key ?? client.sessionId).slice(0, 64),
      busy: false, talkingTo: null, nextBark: this.elapsed + 8, barked: new Map(),
    });
    this.world.apply({ type: "join", playerId: client.sessionId, name, role: roleId, district: typeof options?.start === "string" ? options.start : undefined });
    const key = this.sessions.get(client.sessionId)!.key;
    let resumed: string | null = null;
    if (!this.owner) {
      this.owner = client.sessionId;
      const latest = options?.resume ? (await (await saves).list(key)).at(-1) : undefined;
      const save = latest && (await (await saves).get(key, latest.id));
      if (save) {
        await this.apply(save);
        resumed = save.meta.date;
      } else {
        // A new Rome: nobody in it has met you.
        await minds.memory.importAll(key, {});
      }
      if (options?.guide || this.mode === "study") {
        const guide = content.npcs.find((n) => n.guide);
        if (guide) this.world.apply({ type: "guide", playerId: client.sessionId, npcId: guide.id, on: true, summon: true });
      }
    }
    const you = this.world.state.players[client.sessionId]!;
    client.send("init", { you, npcs: content.npcs.map(publicProfile), live: minds.live, owner: client.sessionId === this.owner, resumed });
    client.send("state", this.view(you));
    await this.sendTimeline();
  }

  async onLeave(client: Client) {
    // Leaving always keeps your place: the world can be returned to from the menu.
    if (client.sessionId === this.owner) {
      // Not for a visit of a few seconds (a reload, a mistaken click): there is nothing to keep.
      if (this.elapsed > 20) await this.capture(client, "Where you left off", "auto").catch(() => {});
      this.owner = null;
    }
    this.world.apply({ type: "leave", playerId: client.sessionId });
    this.sessions.delete(client.sessionId);
  }

  // ── saves, branches and time ────────────────────────────────────

  private ownerClient(): Client | undefined {
    return this.clients.find((c) => c.sessionId === this.owner);
  }

  private notice(client: Client, text: string) {
    client.send("notice", { text });
  }

  /** Everything the timeline browser needs: the tree of saved moments and the events of this world. */
  private async sendTimeline() {
    const client = this.ownerClient();
    const session = client && this.sessions.get(client.sessionId);
    if (!client || !session) return;
    const today = absoluteDay(this.world.state.clock);
    const next = nextEvent(this.world.state.clock, this.timeline);
    client.send("timeline", {
      mode: this.mode, head: this.head, live: minds.live,
      saves: await (await saves).list(session.key),
      divergences: this.divergences,
      next: next ? { title: next.title, date: dateOf(next) } : null,
      history: this.timeline.map((n) => ({
        id: n.id, title: n.title, date: dateOf(n), summary: n.summary, certainty: n.dateCertainty,
        historical: n.historical !== false, when: absoluteDay(n) < today ? "past" : absoluteDay(n) === today ? "today" : "future",
      })),
      // Recorded events that no longer happen in this world.
      cancelled: news.filter((n) => !this.timeline.some((t) => t.id === n.id)).map((n) => ({ id: n.id, title: n.title, date: dateOf(n) })),
      whatifs: whatifs
        .filter((w) => this.timeline.some((n) => n.id === w.before && absoluteDay(n) > today))
        .map((w) => ({ id: w.id, title: w.title, description: w.description })),
    });
  }

  /** Saves this moment as a child of the moment the world last came from. */
  private async capture(client: Client, name: string, kind: SaveMeta["kind"]) {
    const session = this.sessions.get(client.sessionId);
    const p = this.world.state.players[client.sessionId];
    if (!session || !p) return;
    const store = await saves;
    if (kind === "manual" && (await store.list(session.key)).length >= MAX_SAVES) return this.notice(client, "You have a great many saved moments. Delete some before saving more.");
    const clock = this.world.state.clock;
    const save: Save = {
      meta: {
        id: randomUUID(), parentId: this.head, name, kind, createdAt: Date.now(),
        clock: { ...clock }, date: formatDate(clock), hour: romanHour(clock).label, mode: this.mode,
        playerName: session.view.name, role: session.view.role, place: this.world.district(p.district).name,
        divergences: this.divergences.map((d) => d.title),
      },
      data: {
        world: this.world.snapshot(),
        player: { district: p.district, x: p.x, z: p.z, heading: p.heading },
        timeline: this.timeline, divergences: this.divergences,
        memories: await minds.memory.exportAll(session.key),
      },
    };
    await store.put(session.key, save);
    this.head = save.meta.id;
    await pruneAutos(store, session.key, this.head);
    if (kind === "manual") this.notice(client, `Saved: ${name}, ${save.meta.date}.`);
    await this.sendTimeline();
  }

  /** Makes the world what it was at a saved moment. Whoever is here now stands where the saver stood. */
  private async apply(save: Save) {
    const key = this.owner && this.sessions.get(this.owner)?.key;
    this.world.restore(save.data.world);
    const state = this.world.state;
    state.players = {};
    for (const [id, s] of this.sessions) {
      this.world.apply({ type: "join", playerId: id, name: s.view.name, role: "", district: save.data.player.district });
      this.world.apply({ type: "place", playerId: id, ...save.data.player });
    }
    // A guide who was walking with the saver walks with the owner now.
    for (const npc of Object.values(state.npcs)) if (npc.following) npc.following = this.owner;
    this.timeline = save.data.timeline;
    this.divergences = save.data.divergences;
    this.head = save.meta.id;
    if (key) await minds.memory.importAll(key, save.data.memories);
  }

  private async rewind(client: Client, id: string) {
    const session = this.sessions.get(client.sessionId);
    const save = session && (await (await saves).get(session.key, id));
    if (!save) return this.notice(client, "That moment could not be found.");
    await this.apply(save);
    for (const c of this.clients) {
      const p = this.world.state.players[c.sessionId];
      if (p) c.send("restored", { district: p.district, x: p.x, z: p.z, heading: p.heading, name: save.meta.name, date: save.meta.date });
    }
    await this.sendTimeline();
  }

  /** Jumps the calendar. A checkpoint is kept first, so a skip can always be undone. */
  private async skip(client: Client, to: string) {
    const clock = this.world.state.clock;
    let target: Clock | null = null;
    let label = "";
    if (to === "event") {
      const next = nextEvent(clock, this.timeline);
      if (!next) return this.notice(client, "Nothing more is recorded after this.");
      target = morningOf(next.year, next.day);
      label = next.title;
    } else if (to === "dawn") {
      const day = clock.day + 1;
      target = day > 364 ? morningOf(clock.year + 1, 0) : morningOf(clock.year, day);
      label = "the next morning";
    } else if (to === "dusk") {
      const minute = sunTimes(clock.day).sunset - 40;
      if (clock.minute >= minute) return this.notice(client, "It is already evening.");
      target = { ...clock, minute };
      label = "dusk";
    }
    if (!target || target.year > MAX_YEAR) return this.notice(client, "The simulation ends with the death of Augustus in AD 14.");
    await this.capture(client, `Before skipping to ${label}`, "auto");
    this.world.apply({ type: "jump", clock: target });
    this.notice(client, to === "event" ? `${formatDate(target)}: ${label}.` : `You wait for ${label}. ${formatDate(target)}.`);
    await this.sendTimeline();
  }

  /** Two saved moments side by side: who you were, what had changed, who remembered you. */
  private async compare(client: Client, a: string, b: string) {
    const session = this.sessions.get(client.sessionId);
    if (!session) return;
    const store = await saves;
    const side = async (id: string) => {
      const save = await store.get(session.key, id);
      if (!save) return null;
      const tl = save.data.timeline;
      return {
        ...save.meta,
        changes: save.data.divergences.map((d) => ({ title: d.title, date: d.date, immediate: d.immediate, source: d.source })),
        invented: tl.filter((n) => n.historical === false).map((n) => ({ title: n.title, date: dateOf(n), summary: n.summary })),
        cancelled: news.filter((n) => !tl.some((t) => t.id === n.id)).map((n) => ({ title: n.title, date: dateOf(n) })),
        people: Object.entries(save.data.memories)
          .filter(([, r]) => r.meetings > 0 || r.recent.length > 0)
          .map(([npcId, r]) => ({ name: this.world.profile(npcId)?.name ?? npcId, meetings: r.meetings, summary: r.summary || (r.recent.at(-1) ? `Last heard from you: "${r.recent.at(-1)!.player.slice(0, 120)}"` : "") })),
      };
    };
    client.send("comparison", { a: await side(a), b: await side(b) });
  }

  /** Diverge mode: the player changes history, and the consequences are projected forward. */
  private async diverge(client: Client, m: { option?: string; text?: string }) {
    const session = this.sessions.get(client.sessionId);
    const p = this.world.state.players[client.sessionId];
    if (!session || !p) return;
    const fail = (reason: string) => client.send("diverged", { ok: false, reason });
    if (this.mode !== "diverge") return fail("History holds in this mode. Switch to Diverge to change it.");
    if (this.working) return fail("A change is already being worked out.");
    const clock = this.world.state.clock;
    const today = absoluteDay(clock);
    const future = (id: string) => this.timeline.some((n) => n.id === id && absoluteDay(n) > today);

    let change: { title: string; immediate: string; cancels: string[]; events: NewsItem[]; source: Divergence["source"]; basis?: string } | null = null;
    const option = whatifs.find((w) => w.id === m?.option);
    if (option) {
      if (!future(option.before)) return fail("That moment has already passed in this world. Return to an earlier saved moment to change it.");
      change = { title: option.title, immediate: option.immediate, cancels: option.cancels, events: option.events, source: "scripted", basis: option.basis };
    } else {
      const text = cleanText(m?.text, 300);
      if (text.length < 8) return fail("Describe what happens differently, in a sentence.");
      if (!minds.live) return fail("Changes in your own words need the language model, which is not available. Choose one of the prepared changes instead.");
      const limited = divergeLimiter.check(session.key);
      if (limited) return fail("You have changed a great deal lately. Let this world settle for a while.");
      this.working = true;
      try {
        const res = await minds.project({ clock, news: this.timeline, player: session.view, where: `in the ${this.world.district(p.district).name}`, text, earlier: this.divergences.map((d) => `${d.date}: ${d.title}`) });
        if (!res) return fail("The consequences could not be worked out this time. Try again, or choose a prepared change.");
        if (!res.plausible) return fail(res.reason || "That could not happen in this world.");
        const events = res.events
          .map((e): NewsItem | null => {
            const year = Math.trunc(e.year);
            const month = Math.trunc(e.month);
            if (!(year >= MIN_YEAR && year <= MAX_YEAR && month >= 1 && month <= 12)) return null;
            const day = Math.min(364, dayOfYear(month, Math.min(31, Math.max(1, Math.trunc(e.day) || 1))));
            return { id: `alt_${randomUUID().slice(0, 8)}`, title: cleanText(e.title, 120), summary: cleanText(e.summary, 600), year, day, dateCertainty: "invented", historical: false };
          })
          .filter((e): e is NewsItem => !!e && absoluteDay(e) > today && !!e.title)
          .slice(0, 5);
        change = { title: cleanText(res.title, 80) || text.slice(0, 80), immediate: cleanText(res.immediate, 700), cancels: res.cancels, events, source: "model" };
      } finally {
        this.working = false;
      }
    }

    // Keep the world as it was, so the two histories can be compared.
    await this.capture(client, `Before: ${change.title}`, "auto");
    const cancelled = this.timeline.filter((n) => change.cancels.includes(n.id) && absoluteDay(n) > today);
    this.timeline = [...this.timeline.filter((n) => !cancelled.includes(n)), ...change.events].sort((x, y) => absoluteDay(x) - absoluteDay(y));
    this.divergences = [...this.divergences, { id: randomUUID(), date: formatDate(clock), title: change.title, immediate: change.immediate, source: change.source }];
    client.send("diverged", {
      ok: true, title: change.title, immediate: change.immediate, source: change.source, basis: change.basis ?? null,
      events: change.events.map((e) => ({ title: e.title, date: dateOf(e), summary: e.summary })),
      cancelled: cancelled.map((n) => ({ title: n.title, date: dateOf(n) })),
    });
    await this.sendTimeline();
  }

  private tick(dt: number) {
    this.elapsed += dt;
    for (const e of this.world.step(dt)) {
      if (e.type === "hourChanged" || e.type === "dayChanged") this.broadcast("event", e);
      // A new day: what is past and what is to come has shifted.
      if (e.type === "dayChanged") void this.sendTimeline();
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
      clock: s.clock, timeScale: s.timeScale, paused: s.paused, district: p.district, mode: this.mode,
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
    const line = await minds.bark(profile, npc, this.placeOf(npc), this.world.state.clock, this.timeline, s.view.language === "original");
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
        clock: this.world.state.clock, news: this.timeline, player: session.view, playerKey: session.key, text,
        // A witness passes through: people answer, but keep no memory of it.
        remember: this.mode !== "witness",
        guiding: npc.following === player.id ? { district: this.world.district(player.district).name, nearby: this.nearby(player) } : undefined,
      });
      client.send("reply", { npcId, ...reply, live: minds.live });
    } finally {
      session.busy = false;
    }
  }
}
