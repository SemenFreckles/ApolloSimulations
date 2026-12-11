import type { Client } from "colyseus";
import { randomUUID } from "node:crypto";
import { EMOTES, FAMILIES, ORIGINS, STATUSES, TRADES, TUNICS, WEALTH, content, implausible, type CharacterChoice } from "@apollo/content";
import {
  MAX_YEAR, advance, dayOfYear, formatDate, sunTimes,
  type Clock, type NpcProfile, type PlayerKeep, type PlayerState, type SimEvent,
} from "@apollo/sim-core";
import { Limiter } from "./agent/limiter";
import { RomaRoom, cleanName, cleanText, minds, npcList, type Session } from "./base";
import { REASONS, localCheck } from "./moderation";
import { chooseRecords } from "./records";

const records = chooseRecords().then((r) => (console.log(`[public] Characters and reports are stored in ${r.name}`), r));

const HEARING = 12;
const BUBBLE = 2.5;
/** Minutes of play during which a new arrival is protected. */
const PROTECTED_MINUTES = 30;
const STRIKES_TO_MUTE = 3;
const MUTE_MS = 10 * 60_000;
const SAVE_EVERY = 30;
const RANKS: Record<string, string> = { citizen: "plebeian", freedperson: "freedperson", foreigner: "peregrinus" };

/** A person of the shared city, as kept between visits. */
interface Character extends CharacterChoice {
  /** Public id: what other players' blocks and reports refer to. The key itself is never shared. */
  pid: string;
  createdAt: number;
  keep: PlayerKeep;
  place: { district: string; x: number; z: number; heading: number } | null;
  blocked: { pid: string; name: string }[];
  strikes: number;
  mutedUntil: number;
  playedSeconds: number;
}

interface Heard {
  at: number;
  pid: string;
  name: string;
  district: string;
  x: number;
  z: number;
  text: string;
  delivered: boolean;
}

const pick = <T extends { id: string }>(list: readonly T[], id: unknown) => list.find((x) => x.id === id) ?? list[0]!;

/** How a character appears to the people of the city and to other players. */
function describe(c: CharacterChoice): { role: string; card: string } {
  const status = pick(STATUSES, c.status);
  const origin = pick(ORIGINS, c.origin);
  const family = pick(FAMILIES, c.family);
  const wealth = pick(WEALTH, c.wealth);
  const tunic = pick(TUNICS, c.tunic);
  return {
    role: `${status.phrase}, ${origin.phrase}, who works as a ${c.trade}; ${family.phrase}; ${wealth.id === "poor" ? "plainly poor" : "of small means"}, in a ${tunic.label.toLowerCase()} tunic`,
    card: `${origin.label} ${status.label.toLowerCase()}, ${c.trade}`,
  };
}

/**
 * Roma Aeterna: the shared city. One continuous room that everyone joins; the calendar runs
 * on by itself whether or not anyone is here, and nobody can pause, skip or change it.
 */
export class RomaAeternaRoom extends RomaRoom {
  maxClients = 60;
  autoDispose = false;
  private characters = new Map<string, Character>();
  /** Recent speech, kept so a report can carry what was actually said. */
  private heard: Heard[] = [];
  private emotes = new Map<string, { id: string; until: number }>();
  private bubbles = new Set<string>();
  private chatLimiter = new Limiter(20, 60_000, 900);
  private lastSave = 0;
  private start0!: Clock;

  async onCreate() {
    // The season opens on the morning the temple of Mars Ultor is dedicated, unless set otherwise.
    const [month, dayOfMonth] = (process.env.WORLDS_PUBLIC_START || "5-12").split("-").map(Number);
    const day = Math.min(364, dayOfYear(Math.min(12, Math.max(1, month || 5)), Math.min(31, Math.max(1, dayOfMonth || 12))));
    this.start0 = { year: -1, day, minute: sunTimes(day).sunrise + 20 };
    const scale = Number(process.env.WORLDS_PUBLIC_TIMESCALE) || 30;
    const kept = process.env.WORLDS_PUBLIC_RESET ? null : await (await records).get<{ clock: Clock; savedAt: number }>("world", "clock");
    // The city went on without us: move the calendar by the real time that has passed.
    let clock = kept ? advance(kept.clock, ((Date.now() - kept.savedAt) / 1000) * (scale / 60)) : this.start0;
    if (clock.year > MAX_YEAR) clock = this.start0;
    this.start(clock, scale);

    this.onMessage("say", (client, m: { text: string }) => void this.say(client, cleanText(m?.text, 200)));
    this.onMessage("emote", (client, m: { id: string }) => {
      const emote = EMOTES.find((e) => e.id === m?.id);
      if (emote) this.emotes.set(client.sessionId, { id: emote.id, until: this.elapsed + 4 });
    });
    this.onMessage("bubble", (client, m: { on: boolean }) => {
      if (m?.on) this.bubbles.add(client.sessionId);
      else this.bubbles.delete(client.sessionId);
    });
    this.onMessage("give", (client, m: { to: string; coins?: number; good?: string }) => {
      const to = String(m?.to);
      if (this.blockedBetween(client.sessionId, to)) return;
      this.tell(this.world.apply({ type: "give", playerId: client.sessionId, to, coins: Number(m?.coins) || 0, good: m?.good ? String(m.good) : undefined }));
    });
    this.onMessage("block", (client, m: { id: string }) => this.block(client, String(m?.id)));
    this.onMessage("unblock", (client, m: { pid: string }) => {
      const me = this.characters.get(client.sessionId);
      if (me) me.blocked = me.blocked.filter((b) => b.pid !== m?.pid);
    });
    this.onMessage("report", (client, m: { id: string; reason: string; exit?: boolean }) => void this.report(client, m));
  }

  protected modeName() {
    return "public";
  }
  /** People of the shared city remember a character, kept apart from any private Rome. */
  protected memoryKey(s: Session) {
    return `pub:${s.key}`;
  }
  /** Caesar's household is not approached by people of ordinary rank; lictors keep the crowd back. */
  protected barred(s: Session, profile: NpcProfile) {
    return !!profile.access && profile.access !== s.rank;
  }

  private blockedBetween(a: string, b: string): boolean {
    const ca = this.characters.get(a);
    const cb = this.characters.get(b);
    if (!ca || !cb) return false;
    return ca.blocked.some((x) => x.pid === cb.pid) || cb.blocked.some((x) => x.pid === ca.pid);
  }

  private isProtected(id: string): boolean {
    const c = this.characters.get(id);
    return !!c && c.playedSeconds < PROTECTED_MINUTES * 60;
  }

  /** A block removes each from the other's world entirely. */
  protected canSee(viewer: PlayerState, other: PlayerState) {
    if (this.blockedBetween(viewer.id, other.id)) return false;
    // New arrivals are not shown people who have been muted for how they treat others.
    if (this.isProtected(viewer.id) && (this.characters.get(other.id)?.strikes ?? 0) >= STRIKES_TO_MUTE) return false;
    return true;
  }

  protected extras(p: PlayerState) {
    const c = this.characters.get(p.id);
    const shielded = this.bubbles.has(p.id) || this.isProtected(p.id);
    const near: Record<string, { e?: string; shy?: boolean; newcomer?: boolean }> = {};
    for (const o of Object.values(this.world.state.players)) {
      if (o.id === p.id || o.district !== p.district) continue;
      const emote = this.emotes.get(o.id);
      near[o.id] = {
        e: emote && emote.until > this.elapsed ? emote.id : undefined,
        // Inside your personal space, other people fade from view.
        shy: shielded && Math.hypot(o.x - p.x, o.z - p.z) < BUBBLE,
        newcomer: this.isProtected(o.id),
      };
    }
    return {
      social: {
        near, blocked: c?.blocked ?? [], muted: !!c && c.mutedUntil > Date.now(),
        protectedFor: c ? Math.max(0, Math.ceil(PROTECTED_MINUTES - c.playedSeconds / 60)) : 0,
        bubble: this.bubbles.has(p.id),
      },
    };
  }

  async onJoin(client: Client, options: { key?: string; character?: Partial<CharacterChoice>; adult?: boolean; agreed?: boolean; fresh?: boolean; language?: string; intensity?: string }) {
    // The shared city is for adults who have accepted the rules of conduct. (Self-declared: see the roadmap.)
    if (!options?.adult || !options?.agreed) throw new Error("You must confirm you are an adult and accept the rules of conduct.");
    const key = String(options?.key ?? "").slice(0, 64);
    if (key.length < 16) throw new Error("Missing player key.");
    const store = await records;
    let c = options.fresh ? null : await store.get<Character>("characters", key);
    if (!c) {
      const o = options.character ?? {};
      const choice: CharacterChoice = {
        name: cleanName(o.name),
        origin: pick(ORIGINS, o.origin).id, status: pick(STATUSES, o.status).id,
        trade: TRADES.includes(o.trade as (typeof TRADES)[number]) ? o.trade! : TRADES[0],
        wealth: pick(WEALTH, o.wealth).id, family: pick(FAMILIES, o.family).id, tunic: pick(TUNICS, o.tunic).id,
      };
      const why = implausible(choice);
      if (why) throw new Error(why);
      if (localCheck(choice.name)) throw new Error("Choose another name.");
      c = {
        ...choice, pid: randomUUID(), createdAt: Date.now(), place: null, blocked: [], strikes: 0, mutedUntil: 0, playedSeconds: 0,
        keep: { purse: pick(WEALTH, choice.wealth).purse, inventory: {}, fed: 60, worked: {} },
      };
      await store.put("characters", key, c);
    }
    // One body per character: a second window takes over from the first.
    for (const [sid, other] of this.characters) if (other.pid === c.pid) this.clientOf(sid)?.leave();

    const { role, card } = describe(c);
    // Newcomers land at the river docks, as most arrivals did; after that you return to where you were.
    this.enter(client, {
      name: c.name, role, rank: RANKS[c.status] ?? "peregrinus", key, language: options.language, intensity: options.intensity,
      district: c.place?.district ?? "emporium", look: { color: pick(TUNICS, c.tunic).color, card },
    });
    this.characters.set(client.sessionId, c);
    if (c.place) this.world.apply({ type: "place", playerId: client.sessionId, ...c.place });
    else {
      // Arrivals do not all step off the boat onto the same paving stone.
      const { spawn, id } = this.world.district("emporium");
      const a = Math.random() * Math.PI * 2;
      this.world.apply({ type: "place", playerId: client.sessionId, district: id, x: spawn.x + Math.cos(a) * 3.5, z: spawn.z + Math.sin(a) * 3.5, heading: spawn.heading });
    }
    this.world.apply({ type: "endow", playerId: client.sessionId, keep: c.keep });
    const you = this.world.state.players[client.sessionId]!;
    client.send("init", { you, npcs: npcList(), live: minds.live, owner: false, resumed: null, character: { name: c.name, card, returning: c.playedSeconds > 0 } });
    client.send("state", this.view(you));
  }

  async onLeave(client: Client) {
    await this.keep(client.sessionId);
    this.characters.delete(client.sessionId);
    this.emotes.delete(client.sessionId);
    this.bubbles.delete(client.sessionId);
    this.depart(client);
  }

  async onDispose() {
    await this.persist();
  }

  /** Writes a character back: purse, place, and standing. */
  private async keep(sessionId: string) {
    const c = this.characters.get(sessionId);
    const p = this.world.state.players[sessionId];
    const key = this.sessions.get(sessionId)?.key;
    if (!c || !p || !key) return;
    c.keep = { purse: p.purse, inventory: p.inventory, fed: p.fed, worked: p.worked };
    c.place = { district: p.district, x: p.x, z: p.z, heading: p.heading };
    await (await records).put("characters", key, c);
  }

  private async persist() {
    await (await records).put("world", "clock", { clock: this.world.state.clock, savedAt: Date.now() });
    for (const id of this.characters.keys()) await this.keep(id);
  }

  protected onSim(e: SimEvent) {
    if (e.type !== "hourChanged") return;
    // The season runs from 2 BC to the death of Augustus, then begins again.
    if (this.world.state.clock.year > MAX_YEAR) this.world.apply({ type: "jump", clock: this.start0 });
  }

  /** Built once per player per tick, so time played and periodic saving are counted here. */
  protected view(p: PlayerState) {
    const c = this.characters.get(p.id);
    if (c) c.playedSeconds += 0.1;
    if (this.elapsed - this.lastSave > SAVE_EVERY) {
      this.lastSave = this.elapsed;
      void this.persist();
      this.heard = this.heard.filter((h) => Date.now() - h.at < 10 * 60_000);
    }
    return super.view(p);
  }

  // ── speech between players ──────────────────────────────────────

  private async say(client: Client, text: string) {
    const p = this.world.state.players[client.sessionId];
    const c = this.characters.get(client.sessionId);
    if (!p || !c || !text) return;
    if (c.mutedUntil > Date.now()) return this.notice(client, `You cannot speak to other participants for another ${Math.ceil((c.mutedUntil - Date.now()) / 60_000)} minutes, because of earlier messages.`);
    if (this.chatLimiter.check(c.pid)) return this.notice(client, "Slowly. You are speaking too fast to be heard.");
    const entry: Heard = { at: Date.now(), pid: c.pid, name: c.name, district: p.district, x: p.x, z: p.z, text, delivered: false };
    this.heard.push(entry);
    const refused = localCheck(text) ?? (await minds.moderate(text));
    if (refused) {
      c.strikes += 1;
      const muted = c.strikes % STRIKES_TO_MUTE === 0;
      if (muted) c.mutedUntil = Date.now() + MUTE_MS;
      this.notice(client, `${REASONS[refused] ?? "That was not delivered."}${muted ? " You have been muted for ten minutes." : ""}`);
      console.warn(`[public] chat refused (${refused}) from ${c.pid}; strikes=${c.strikes}`);
      return;
    }
    entry.delivered = true;
    for (const other of this.clients) {
      const o = this.world.state.players[other.sessionId];
      if (!o || o.district !== p.district || Math.hypot(o.x - p.x, o.z - p.z) > HEARING) continue;
      if (other !== client && !this.canSee(o, p)) continue;
      other.send("said", { id: client.sessionId, name: c.name, text, mine: other === client });
    }
  }

  private block(client: Client, targetId: string, quiet = false) {
    const me = this.characters.get(client.sessionId);
    const them = this.characters.get(targetId);
    if (!me || !them || me === them) return;
    if (!me.blocked.some((b) => b.pid === them.pid)) me.blocked = [...me.blocked.slice(-199), { pid: them.pid, name: them.name }];
    if (!quiet) this.notice(client, `${them.name} is gone from your Rome. They cannot see or hear you, nor you them.`);
  }

  /** A report keeps what was said near the reporter, blocks the person, and can end the session at once. */
  private async report(client: Client, m: { id: string; reason: string; exit?: boolean }) {
    const me = this.characters.get(client.sessionId);
    const them = this.characters.get(String(m?.id));
    const p = this.world.state.players[client.sessionId];
    if (!me || !them || !p || me === them) return;
    const id = randomUUID();
    await (await records).put("reports", id, {
      id, at: new Date().toISOString(), date: formatDate(this.world.state.clock),
      reporter: { pid: me.pid, name: me.name }, reported: { pid: them.pid, name: them.name, strikes: them.strikes },
      reason: cleanText(m?.reason, 500), district: p.district,
      // Everything said within hearing in the last ten minutes, including lines that were refused.
      heard: this.heard.filter((h) => h.district === p.district && (h.pid === them.pid || h.pid === me.pid || Math.hypot(h.x - p.x, h.z - p.z) <= HEARING * 2)).slice(-60),
    });
    console.warn(`[public] report ${id}: ${them.pid} reported by ${me.pid}`);
    this.block(client, String(m.id), true);
    this.notice(client, "Your report has been filed with what was said nearby. That person has been removed from your Rome.");
    if (m?.exit) {
      await this.keep(client.sessionId);
      client.leave();
    }
  }
}
