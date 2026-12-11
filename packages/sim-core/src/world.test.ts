import { describe, expect, it } from "vitest";
import { content } from "@apollo/content";
import { World, dayOfYear, formatDate, insideSolid, morningOf, nextEvent, romanHour, routineFor, sunTimes } from "./index";

const at = (month: number, dom: number, minute: number) => ({ year: -1, day: dayOfYear(month, dom), minute });

describe("Roman seasonal hours", () => {
  it("makes summer day hours long and winter day hours short", () => {
    const summer = romanHour(at(6, 21, 720));
    const winter = romanHour(at(12, 21, 720));
    expect(summer.hourLength).toBeGreaterThan(73);
    expect(summer.hourLength).toBeLessThan(77);
    expect(winter.hourLength).toBeGreaterThan(43);
    expect(winter.hourLength).toBeLessThan(47);
  });

  it("puts noon at the turn of the sixth and seventh hours all year", () => {
    for (const m of [1, 4, 7, 10]) {
      expect(romanHour(at(m, 15, 719)).hora).toBe(6);
      expect(romanHour(at(m, 15, 721)).hora).toBe(7);
    }
  });

  it("divides the night into four watches", () => {
    const { sunset, sunrise } = sunTimes(dayOfYear(4, 9));
    expect(romanHour(at(4, 9, sunset + 5))).toMatchObject({ period: "night", hora: 1, vigilia: 1, slot: 12 });
    expect(romanHour(at(4, 9, sunrise - 5))).toMatchObject({ period: "night", hora: 12, vigilia: 4, slot: 23 });
  });

  it("formats dates with BC and AUC years", () => {
    expect(formatDate(at(2, 5, 0))).toBe("5 February 2 BC (752 AUC)");
  });
});

describe("content", () => {
  it("gives every NPC a routine entry for all 24 slots, at a known place", () => {
    const anchors = new Set(content.districts.flatMap((d) => d.anchors.map((a) => a.id)));
    for (const npc of content.npcs) {
      for (let slot = 0; slot < 24; slot++) {
        const entry = routineFor(npc, slot);
        expect(entry, `${npc.id} slot ${slot}`).toBeDefined();
        expect(entry!.at === "offstage" || anchors.has(entry!.at), `${npc.id} at ${entry!.at}`).toBe(true);
      }
    }
  });

  it("has thirty people, each known to the others by a real id", () => {
    expect(content.npcs).toHaveLength(30);
    const ids = new Set(content.npcs.map((n) => n.id));
    expect(ids.size).toBe(30);
    for (const npc of content.npcs) for (const other of Object.keys(npc.relationships)) expect(ids.has(other), `${npc.id} knows ${other}`).toBe(true);
    expect(content.npcs.filter((n) => n.guide).map((n) => n.id)).toEqual(["philo"]);
  });

  it("keeps every path segment clear of walls and joins every anchor to the network", () => {
    for (const d of content.districts) {
      const byId = new Map(d.anchors.map((a) => [a.id, a]));
      const linked = new Set(d.paths.flat());
      for (const a of d.anchors) expect(linked.has(a.id), `${d.id}: ${a.id} is on a path`).toBe(true);
      for (const [from, to] of d.paths) {
        const a = byId.get(from)!;
        const b = byId.get(to)!;
        expect(a && b, `${d.id}: ${from}-${to}`).toBeTruthy();
        const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 2);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          expect(insideSolid(d, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.3), `${d.id}: ${from}-${to} at ${t.toFixed(2)}`).toBe(false);
        }
      }
    }
  });

  it("connects the districts by roads that lead somewhere open", () => {
    const all = new Map(content.districts.flatMap((d) => d.anchors.map((a) => [a.id, { a, d }] as const)));
    for (const d of content.districts) {
      for (const a of d.anchors.filter((x) => x.to)) {
        const dest = all.get(a.to!)!;
        expect(dest, `${a.id} -> ${a.to}`).toBeDefined();
        expect(dest.a.to).toBe(a.id);
        const h = dest.a.heading!;
        expect(insideSolid(dest.d, dest.a.x + Math.sin(h) * 5, dest.a.z + Math.cos(h) * 5)).toBe(false);
      }
    }
  });

  it("links every building note and keeps anchors and spawn out of walls", () => {
    const noteIds = new Set(content.notes.map((n) => n.id));
    for (const d of content.districts) {
      for (const b of d.buildings.filter((x) => x.kind !== "none")) expect(noteIds.has(b.noteId!), `${d.id}/${b.id} note`).toBe(true);
      for (const a of d.anchors) expect(insideSolid(d, a.x, a.z), `anchor ${a.id}`).toBe(false);
      expect(insideSolid(d, d.spawn.x, d.spawn.z)).toBe(false);
    }
  });

  it("flags every invented person and has an opinion slot for each event of 2 BC", () => {
    for (const npc of content.npcs) {
      expect(npc.historical).toBe(false);
      for (const n of content.news.filter((x) => x.year === -1)) expect(npc.opinions[n.id], `${npc.id} on ${n.id}`).toBeDefined();
    }
  });
});

describe("World", () => {
  const morning = () => new World(content, { clock: at(4, 9, sunTimes(dayOfYear(4, 9)).sunrise + 100), timeScale: 30 });

  it("advances the calendar by timeScale and emits hour changes", () => {
    const w = morning();
    const before = w.state.clock.minute;
    const events = [];
    for (let i = 0; i < 1500; i++) events.push(...w.step(0.1)); // 150 real seconds = 75 game minutes
    expect(w.state.clock.minute - before).toBeCloseTo(75, 3);
    expect(events.some((e) => e.type === "hourChanged")).toBe(true);
  });

  it("does not advance while paused", () => {
    const w = morning();
    w.apply({ type: "setTime", paused: true });
    const before = { ...w.state.clock };
    w.step(10);
    expect(w.state.clock).toEqual(before);
  });

  it("walks NPCs to their routine places and takes them offstage at night", () => {
    const w = morning();
    expect(w.state.npcs.vibia!.present).toBe(true);
    w.apply({ type: "setTime", timeScale: 600 });
    for (let i = 0; i < 900; i++) w.step(0.1); // 15 game hours
    expect(romanHour(w.state.clock).period).toBe("night");
    expect(Object.values(w.state.npcs).every((n) => !n.present)).toBe(true);
  });

  it("accepts plausible player moves and rejects teleports and walking into buildings", () => {
    const w = morning();
    w.apply({ type: "join", playerId: "p", name: "Marcus", role: "plebeian" });
    const start = { ...w.state.players.p! };
    w.step(0.1);
    const move = (x: number, z: number) => w.apply({ type: "move", playerId: "p", district: "forum", x, z, heading: 0 });
    expect(move(start.x - 0.4, start.z)).toEqual([]);
    expect(move(start.x - 60, start.z)[0]).toMatchObject({ type: "rejected" });
    const curia = w.home.buildings.find((b) => b.id === "curia")!;
    w.state.players.p!.x = curia.x;
    w.state.players.p!.z = curia.z + curia.d / 2 + 1;
    w.step(0.1);
    expect(move(curia.x, curia.z)[0]).toMatchObject({ type: "rejected" });
    expect(move(9999, 0)[0]).toMatchObject({ type: "rejected" });
    // A move addressed to a district the player is not in is ignored.
    expect(w.apply({ type: "move", playerId: "p", district: "subura", x: 0, z: 0, heading: 0 })).toEqual([]);
  });

  it("restores a snapshot exactly", () => {
    const w = morning();
    const snap = w.snapshot();
    for (let i = 0; i < 300; i++) w.step(0.1);
    expect(w.snapshot()).not.toEqual(snap);
    w.restore(snap);
    expect(w.snapshot()).toEqual(snap);
  });

  it("only reports NPCs near a point", () => {
    const w = morning();
    const v = w.state.npcs.vibia!;
    expect(w.npcsNear(v.district, v.x + 2, v.z, 6).map((n) => n.id)).toContain("vibia");
    expect(w.npcsNear(v.district, v.x + 60, v.z + 60, 6).map((n) => n.id)).not.toContain("vibia");
    expect(w.npcsNear("emporium", v.x, v.z, 6).map((n) => n.id)).not.toContain("vibia");
  });

  it("carries a player along a road into the next district and back", () => {
    const w = morning();
    w.apply({ type: "join", playerId: "p", name: "Marcus", role: "plebeian" });
    const p = w.state.players.p!;
    const gate = w.anchor("argiletum_gate")!;
    Object.assign(p, { x: gate.x, z: gate.z + 4 });
    w.step(0.5);
    const out = w.apply({ type: "move", playerId: "p", district: "forum", x: gate.x, z: gate.z + 1.5, heading: Math.PI });
    expect(out[0]).toMatchObject({ type: "playerTravelled", district: "subura" });
    expect(p.district).toBe("subura");
    expect(insideSolid(w.district("subura"), p.x, p.z)).toBe(false);
    // Arrival is outside the travel radius, so the player is not bounced straight back.
    w.step(0.5);
    expect(w.apply({ type: "move", playerId: "p", district: "subura", x: p.x, z: p.z - 0.5, heading: Math.PI })).toEqual([]);
    expect(p.district).toBe("subura");
  });

  it("walks an NPC between districts along the streets, never through walls", () => {
    const w = morning();
    w.apply({ type: "setTime", timeScale: 120 });
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      w.step(0.1);
      const v = w.state.npcs.vibia!;
      if (!v.present) continue;
      seen.add(v.district);
      expect(insideSolid(w.district(v.district), v.x, v.z, 0), `vibia in ${v.district} at ${v.x.toFixed(1)},${v.z.toFixed(1)}`).toBe(false);
    }
    expect([...seen].sort()).toEqual(["forum", "subura"]);
  });

  it("lets the guide follow one player across districts and go back to his day when dismissed", () => {
    const w = morning();
    w.apply({ type: "join", playerId: "p", name: "Marcus", role: "plebeian" });
    const p = w.state.players.p!;
    const philo = w.state.npcs.philo!;
    // Too far away to be asked.
    Object.assign(p, { x: philo.x + 40, z: philo.z });
    w.apply({ type: "guide", playerId: "p", npcId: "philo", on: true });
    expect(philo.following).toBeNull();
    Object.assign(p, { x: philo.x + 3, z: philo.z });
    w.apply({ type: "guide", playerId: "p", npcId: "philo", on: true });
    expect(philo.following).toBe("p");
    // Only people marked as guides can be asked.
    w.apply({ type: "guide", playerId: "p", npcId: "vibia", on: true });
    expect(w.state.npcs.vibia!.following).toBeNull();
    Object.assign(p, { district: "emporium", x: -5, z: -60 });
    for (let i = 0; i < 20; i++) w.step(0.1);
    expect(philo.district).toBe("emporium");
    expect(Math.hypot(philo.x - p.x, philo.z - p.z)).toBeLessThan(4);
    w.apply({ type: "guide", playerId: "p", npcId: "philo", on: false });
    expect(philo.following).toBeNull();
    for (let i = 0; i < 3000; i++) w.step(0.1);
    expect(philo.district).not.toBe("emporium");
  });
});

describe("skipping time and restoring a moment", () => {
  const start = () => new World(content, { clock: at(4, 9, 400), timeScale: 30 });

  it("finds the next event and jumps to its morning with everyone in place", () => {
    const w = start();
    const next = nextEvent(w.state.clock, content.news)!;
    expect(next.id).toBe("mars_ultor");
    w.apply({ type: "jump", clock: morningOf(next.year, next.day) });
    expect(formatDate(w.state.clock)).toMatch(/^12 May 2 BC/);
    expect(romanHour(w.state.clock).period).toBe("day");
    const slot = romanHour(w.state.clock).slot;
    for (const p of content.npcs) {
      const entry = routineFor(p, slot);
      const npc = w.state.npcs[p.id]!;
      expect(npc.present, p.id).toBe(!!entry && entry.at !== "offstage");
      if (npc.present) expect(insideSolid(w.district(npc.district), npc.x, npc.z, 0.2), p.id).toBe(false);
    }
  });

  it("clamps jumps to the reign and keeps a guide with the player", () => {
    const w = start();
    w.apply({ type: "join", playerId: "p", name: "M", role: "" });
    w.apply({ type: "guide", playerId: "p", npcId: "philo", on: true, summon: true });
    w.apply({ type: "jump", clock: { year: 99, day: 10, minute: 600 } });
    expect(w.state.clock.year).toBe(14);
    expect(w.state.npcs.philo!.following).toBe("p");
  });

  it("restores a snapshot and places the player where they stood", () => {
    const w = start();
    w.apply({ type: "join", playerId: "p", name: "M", role: "" });
    const snap = w.snapshot();
    w.apply({ type: "jump", clock: { year: 4, day: 51, minute: 600 } });
    w.restore(snap);
    expect(formatDate(w.state.clock)).toMatch(/^9 April 2 BC/);
    w.apply({ type: "place", playerId: "p", district: "subura", x: 0, z: 60, heading: 1 });
    expect(w.state.players.p).toMatchObject({ district: "subura", x: 0, z: 60 });
    // A normal step from there is accepted: the speed check starts from the new place.
    expect(w.apply({ type: "move", playerId: "p", district: "subura", x: 0, z: 59.8, heading: 1 }).some((e) => e.type === "rejected")).toBe(false);
  });
});
