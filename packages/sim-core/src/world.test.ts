import { describe, expect, it } from "vitest";
import { content } from "@apollo/content";
import { World, dayOfYear, formatDate, insideSolid, romanHour, routineFor, sunTimes } from "./index";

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

  it("links every building note and keeps anchors and spawn out of walls", () => {
    const noteIds = new Set(content.notes.map((n) => n.id));
    for (const d of content.districts) {
      for (const b of d.buildings) expect(noteIds.has(b.noteId!), `${b.id} note`).toBe(true);
      for (const a of d.anchors) expect(insideSolid(d, a.x, a.z), `anchor ${a.id}`).toBe(false);
      expect(insideSolid(d, d.spawn.x, d.spawn.z)).toBe(false);
    }
  });

  it("flags every invented person and has an opinion slot for each news item", () => {
    for (const npc of content.npcs) {
      expect(npc.historical).toBe(false);
      for (const n of content.news) expect(npc.opinions[n.id], `${npc.id} on ${n.id}`).toBeDefined();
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
    expect(w.apply({ type: "move", playerId: "p", x: start.x - 0.4, z: start.z, heading: 0 })).toEqual([]);
    expect(w.apply({ type: "move", playerId: "p", x: start.x - 60, z: start.z, heading: 0 })[0]).toMatchObject({ type: "rejected" });
    const curia = w.district.buildings.find((b) => b.id === "curia")!;
    w.state.players.p!.x = curia.x;
    w.state.players.p!.z = curia.z + curia.d / 2 + 1;
    w.step(0.1);
    expect(w.apply({ type: "move", playerId: "p", x: curia.x, z: curia.z, heading: 0 })[0]).toMatchObject({ type: "rejected" });
    expect(w.apply({ type: "move", playerId: "p", x: 9999, z: 0, heading: 0 })[0]).toMatchObject({ type: "rejected" });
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
    expect(w.npcsNear(v.x + 2, v.z, 6).map((n) => n.id)).toContain("vibia");
    expect(w.npcsNear(v.x + 60, v.z + 60, 6).map((n) => n.id)).not.toContain("vibia");
  });
});
