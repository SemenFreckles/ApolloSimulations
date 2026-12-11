"use client";

import { Client, type Room } from "colyseus.js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TIME_SCALES, type Certainty, type Clock } from "@apollo/sim-core";
import { CONDUCT, EMOTES, TUNICS, districtById, districts, goods, noteById } from "@apollo/content/src/client";
import { Soundscape } from "@/lib/audio";
import type { CompareSide, DivergeResult, Live, Me, NpcLive, NpcPublic, OtherLive, SceneInfo, Social, TimelineState } from "@/lib/live";
import { MODES, loadSettings, playerKey, saveSettings, type Settings } from "@/lib/settings";
import Timeline from "./Timeline";
import Scene, { type SceneHandle } from "./Scene";

const SERVER = process.env.NEXT_PUBLIC_WORLDS_SERVER || "ws://localhost:2567";
const start = districts[0]!;

/** Notes about customs and conditions rather than a single building, listed under "About this place". */
const PLACE_NOTES: Record<string, string[]> = {
  forum: ["seasonal_hours", "dress", "invented_people", "historical_figures", "scene_pater_patriae", "scene_mars_ultor", "scene_julia_exile"],
  subura: ["streets", "invented_people", "prices", "day_labour"],
  emporium: ["tiber", "annona", "dock_labour", "prices", "day_labour", "scene_naumachia"],
};

/** Roads out of each district that lead to another one: where they are and where they go. */
const ROADS = districts.flatMap((d) =>
  d.anchors.filter((a) => a.to).map((a) => ({ from: d.id, x: a.x, z: a.z, to: districts.find((o) => o.anchors.some((b) => b.id === a.to))?.name ?? "" })),
);

interface Bark { text: string; original?: string | null; lang?: string | null; until: number }

interface Line {
  who: "you" | "npc" | "system";
  text: string;
  original?: string | null;
  lang?: string | null;
  action?: string | null;
  scripted?: boolean;
  invented?: boolean;
}

const CERTAINTY: Record<Certainty, { label: string; tone: string }> = {
  attested: { label: "Attested in ancient sources", tone: "bg-emerald-900/70 text-emerald-200" },
  reconstructed: { label: "Reconstructed from evidence", tone: "bg-sky-900/70 text-sky-200" },
  debated: { label: "Debated by scholars", tone: "bg-amber-900/70 text-amber-200" },
  extrapolated: { label: "Extrapolated: a reasoned guess", tone: "bg-orange-900/70 text-orange-200" },
  invented: { label: "Invented for the simulation", tone: "bg-rose-900/70 text-rose-200" },
};

const ERRORS: Record<string, string> = {
  too_far: "They are too far away to hear you.",
  busy: "Wait for them to answer.",
  too_fast: "Give them a moment.",
  too_many: "You have talked a great deal. Walk for a while and try again in a few minutes.",
  barred: "Lictors and attendants keep the crowd back. Someone of your standing does not simply walk up and speak to them.",
};

interface Said { id: string; name: string; text: string; mine: boolean; at: number }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const SPEED_LABEL: Record<number, string> = { 1: "Real time", 30: "×30", 120: "×120", 600: "×600" };

export default function Game() {
  const router = useRouter();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<"connecting" | "ready" | "failed" | "closed">("connecting");
  const [npcs, setNpcs] = useState<NpcPublic[]>([]);
  const [modelLive, setModelLive] = useState(true);
  const [hud, setHud] = useState({ date: "", hour: "", timeScale: 30, paused: false });
  const [near, setNear] = useState<string | null>(null);
  const [talkTo, setTalkTo] = useState<string | null>(null);
  const [logs, setLogs] = useState<Record<string, Line[]>>({});
  const [waiting, setWaiting] = useState(false);
  const [draft, setDraft] = useState("");
  const [noteId, setNoteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [thirdPerson, setThirdPerson] = useState(false);
  const [help, setHelp] = useState(true);
  const [districtId, setDistrictId] = useState(start.id);
  const [guide, setGuide] = useState<string | null>(null);
  const [barks, setBarks] = useState<Record<string, Bark>>({});
  const [placeOpen, setPlaceOpen] = useState(false);
  const [road, setRoad] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const district = districtById(districtId);
  const [timeline, setTimeline] = useState<TimelineState | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [comparison, setComparison] = useState<{ a: CompareSide | null; b: CompareSide | null } | null>(null);
  const [divergeResult, setDivergeResult] = useState<DivergeResult | null>(null);
  const [working, setWorking] = useState(false);
  const [year, setYear] = useState(-1);
  const [refused, setRefused] = useState<string | null>(null);
  const [looking, setLooking] = useState<string | null>(null);
  const mode = timeline?.mode ?? "live";
  // ── getting by, and other people (Milestone 4) ──
  const [me, setMe] = useState<Me | null>(null);
  const [others, setOthers] = useState<OtherLive[]>([]);
  const [social, setSocial] = useState<Social | null>(null);
  const [sceneInfo, setSceneInfo] = useState<SceneInfo | null>(null);
  const [herald, setHerald] = useState<{ text: string; original: string | null; until: number } | null>(null);
  const [chat, setChat] = useState<Said[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [nearPlayer, setNearPlayer] = useState<string | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [reportText, setReportText] = useState<string | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [character, setCharacter] = useState<{ name: string; card: string; returning: boolean } | null>(null);
  const isPublic = settings?.world === "public";
  const chatInput = useRef<HTMLInputElement>(null);
  const otherLabels = useRef(new Map<string, HTMLDivElement>());

  const room = useRef<Room | null>(null);
  const left = useRef(false);
  const scene = useRef<SceneHandle | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLDivElement>());
  const live = useRef<Live>({
    clock: { year: -1, day: 98, minute: 420 } as Clock,
    npcs: new Map<string, NpcLive>(),
    others: new Map<string, OtherLive>(),
    hidden: new Set<string>(),
    player: { x: start.spawn.x, z: start.spawn.z, heading: start.spawn.heading, pitch: 0 },
    keys: new Set<string>(),
    thirdPerson: false,
    frozen: false,
    correction: null,
    district: start.id,
    audio: null,
    study: false,
  });

  // Development aid: lets a test script read and steer the player without a mouse.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __worlds?: Live }).__worlds = live.current;
  }, []);

  const exit = useCallback(() => {
    // Instant exit: no confirmation. Leave the room and go straight to the menu.
    try {
      left.current = true;
      void room.current?.leave();
    } catch {}
    document.exitPointerLock?.();
    router.push("/");
  }, [router]);

  // ── connection ────────────────────────────────────────────────
  useEffect(() => {
    const s = loadSettings();
    if (!s) {
      router.replace("/");
      return;
    }
    setSettings(s);
    let cancelled = false;
    let joined: Room | null = null;
    left.current = false;
    const client = new Client(SERVER);
    // While Rome is hidden, the server asks for the internal pass the web app was given.
    const pass = /(?:^|; )rome_pass=([^;]+)/.exec(document.cookie)?.[1];
    const joining = s.world === "public"
      ? client.joinOrCreate("roma_aeterna", { pass, key: playerKey(), character: s.character, adult: s.adult, agreed: s.agreed, fresh: s.fresh, language: s.language, intensity: s.intensity })
      : client.create("roma_mea", { ...s, pass, date: { year: s.year, month: s.month, day: s.day }, key: playerKey() });
    joining
      .then((r) => {
        if (cancelled) return void r.leave();
        joined = r;
        room.current = r;
        const enter = (id: string) => {
          live.current.district = id;
          live.current.npcs = new Map();
          setDistrictId(id);
        };
        r.onMessage("init", (m: { you: { district: string; x: number; z: number; heading: number }; npcs: NpcPublic[]; live: boolean; resumed: string | null; character?: { name: string; card: string; returning: boolean } }) => {
          Object.assign(live.current.player, { x: m.you.x, z: m.you.z, heading: m.you.heading });
          enter(m.you.district);
          if (m.character) {
            setCharacter(m.character);
            localStorage.setItem("worlds.hasCharacter", "1");
            // The character now lives on the server: never overwrite it by accident on a reload.
            saveSettings({ ...s, fresh: false });
            setToast(m.character.returning ? `Welcome back, ${m.character.name}.` : `You step off the boat at the Tiber docks, ${m.character.name}. Ask around for work.`);
          } else localStorage.setItem("worlds.hasWorld", "1");
          if (s.resume) setToast(m.resumed ? `You are back where you left off: ${m.resumed}.` : "No saved moment was found, so this is a new Rome.");
          setNpcs(m.npcs);
          setModelLive(m.live);
          setStatus("ready");
        });
        r.onMessage("state", (m: { clock: Clock; date: string; hour: string; timeScale: number; paused: boolean; district: string; guide: string | null; npcs: NpcLive[]; players: OtherLive[]; me: Me; scene: SceneInfo | null; social?: Social }) => {
          live.current.clock = m.clock;
          if (m.district === live.current.district) {
            live.current.npcs = new Map(m.npcs.map((n) => [n.id, n]));
            live.current.others = new Map(m.players.map((o) => [o.id, o]));
            live.current.hidden = new Set(Object.entries(m.social?.near ?? {}).filter(([, v]) => v.shy).map(([id]) => id));
            const who = m.players.map((o) => ({ id: o.id, name: o.name, color: o.color, card: o.card }));
            setOthers((old) => (same(old.map((o) => ({ id: o.id, name: o.name, color: o.color, card: o.card })), who) ? old : m.players));
          }
          setMe((old) => (same(old, m.me) ? old : m.me));
          setSocial((old) => (same(old, m.social ?? null) ? old : m.social ?? null));
          setSceneInfo((old) => (same(old, m.scene) ? old : m.scene));
          setGuide(m.guide);
          setYear(m.clock.year);
          setHud((h) => (h.date === m.date && h.hour === m.hour && h.timeScale === m.timeScale && h.paused === m.paused ? h : { date: m.date, hour: m.hour, timeScale: m.timeScale, paused: m.paused }));
        });
        r.onMessage("correct", (m: { district: string; x: number; z: number }) => {
          if (m.district !== live.current.district) enter(m.district);
          live.current.correction = { x: m.x, z: m.z };
        });
        // Walking out along a road: the server moves us to where that road comes out.
        r.onMessage("travel", (m: { district: string; x: number; z: number; heading: number; by: string }) => {
          Object.assign(live.current.player, { x: m.x, z: m.z, heading: m.heading, pitch: 0 });
          live.current.correction = null;
          enter(m.district);
          setTalkTo(null);
          setNoteId(null);
          setToast(`You follow ${m.by || "the road"} and come out in ${districtById(m.district).name}.`);
        });
        // A saved moment was restored: we stand where we stood then.
        r.onMessage("restored", (m: { district: string; x: number; z: number; heading: number; name: string; date: string }) => {
          Object.assign(live.current.player, { x: m.x, z: m.z, heading: m.heading, pitch: 0 });
          live.current.correction = null;
          enter(m.district);
          setTalkTo(null);
          setLogs({});
          setBarks({});
          setTimelineOpen(false);
          setToast(`You are back at “${m.name}”, ${m.date}. The city is as it was.`);
        });
        r.onMessage("timeline", (m: TimelineState) => setTimeline(m));
        r.onMessage("notice", (m: { text: string }) => setToast(m.text));
        r.onMessage("announce", (m: { text: string; original: string | null }) => setHerald({ ...m, until: Date.now() + 14000 }));
        r.onMessage("said", (m: { id: string; name: string; text: string; mine: boolean }) => setChat((c) => [...c.slice(-40), { ...m, at: Date.now() }]));
        r.onMessage("comparison", (m: { a: CompareSide | null; b: CompareSide | null }) => setComparison(m));
        r.onMessage("diverged", (m: DivergeResult) => {
          setWorking(false);
          setDivergeResult(m);
        });
        // Something said nearby, not to us.
        r.onMessage("bark", (m: { npcId: string; speech: string; original?: string | null; original_language?: string | null }) => {
          setBarks((b) => ({ ...b, [m.npcId]: { text: m.speech, original: m.original, lang: m.original_language, until: Date.now() + 7000 } }));
        });
        r.onMessage("event", () => {});
        r.onMessage("reply", (m: { npcId: string; error?: string; speech?: string; original?: string | null; original_language?: string | null; action?: string | null; source?: string; invented?: boolean; live?: boolean; ends_conversation?: boolean }) => {
          setWaiting(false);
          if (typeof m.live === "boolean") setModelLive(m.live);
          const line: Line = m.error
            ? { who: "system", text: ERRORS[m.error] ?? "They do not answer." }
            : { who: "npc", text: m.speech ?? "", original: m.original, lang: m.original_language, action: m.action, scripted: m.source === "scripted", invented: m.invented };
          setLogs((l) => ({ ...l, [m.npcId]: [...(l[m.npcId] ?? []), line, ...(m.ends_conversation ? [{ who: "system" as const, text: "They turn away. The conversation is over for now." }] : [])] }));
        });
        r.onLeave(() => !cancelled && setStatus((st) => (st === "ready" ? "closed" : st)));
      })
      .catch((err: { message?: string; code?: number }) => {
        if (cancelled) return;
        // The shared city turned us away at the gate (rules not accepted, or an implausible character): say why.
        if (s.world === "public" && err?.message && typeof err.code === "number" && err.code >= 4200) setRefused(err.message);
        setStatus("failed");
      });
    return () => {
      cancelled = true;
      // Exit has already left: do not close the socket twice.
      if (!left.current) void joined?.leave();
    };
  }, [router]);

  // ── panels freeze movement and release the mouse ──────────────
  const panelOpen = !!talkTo || !!noteId || placeOpen || timelineOpen || safetyOpen || !!card;
  useEffect(() => {
    live.current.frozen = !!talkTo || timelineOpen || safetyOpen || !!card;
    if (panelOpen) document.exitPointerLock?.();
    if (talkTo) setTimeout(() => input.current?.focus(), 30);
  }, [talkTo, panelOpen, timelineOpen, safetyOpen, card]);
  useEffect(() => {
    live.current.thirdPerson = thirdPerson;
  }, [thirdPerson]);
  useEffect(() => {
    live.current.study = mode === "study";
  }, [mode]);
  // A new meeting, as far as that person's memory is concerned.
  useEffect(() => {
    if (talkTo) room.current?.send("approach", { npcId: talkTo });
  }, [talkTo]);

  // ── sound: browsers only allow it after a click or key press ──
  useEffect(() => {
    const begin = () => {
      if (!live.current.audio) {
        const a = new Soundscape();
        a.setDistrict(districtById(live.current.district).dressing.sound);
        live.current.audio = a;
      }
      live.current.audio.resume();
    };
    window.addEventListener("pointerdown", begin);
    window.addEventListener("keydown", begin);
    return () => {
      window.removeEventListener("pointerdown", begin);
      window.removeEventListener("keydown", begin);
      live.current.audio?.dispose();
      live.current.audio = null;
    };
  }, []);
  useEffect(() => {
    live.current.audio?.setDistrict(district.dressing.sound);
  }, [district]);
  useEffect(() => {
    live.current.audio?.setMuted(muted);
  }, [muted]);

  // ── slow housekeeping: fade overheard lines, notice a road out ─
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setBarks((b) => (Object.values(b).some((x) => x.until < now) ? Object.fromEntries(Object.entries(b).filter(([, x]) => x.until >= now)) : b));
      setHerald((h) => (h && h.until < now ? null : h));
      setChat((c) => (c.some((x) => now - x.at > 120_000) ? c.filter((x) => now - x.at <= 120_000) : c));
      const p = live.current.player;
      const r = ROADS.find((x) => x.from === live.current.district && Math.hypot(x.x - p.x, x.z - p.z) < 14);
      setRoad(r?.to ?? null);
      // Study mode: whatever you are looking at names itself.
      setLooking(live.current.study ? scene.current?.inspect() ?? null : null);
    }, 400);
    return () => clearInterval(t);
  }, []);

  const toggleGuide = useCallback((npcId: string, on: boolean) => {
    room.current?.send("guide", { npcId, on });
    setToast(on ? "Philo, a Greek teacher, comes to walk with you. Press E beside him to ask about what you see." : "Philo nods and goes back to his own day.");
  }, []);
  useEffect(() => {
    void logEnd.current?.scrollIntoView({ block: "end" });
  }, [logs, waiting, talkTo]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), Math.min(9000, 2600 + toast.length * 35));
    return () => clearTimeout(t);
  }, [toast]);

  // Walking away ends the conversation.
  useEffect(() => {
    if (talkTo && near !== talkTo) setTalkTo(null);
  }, [near, talkTo]);

  // ── keyboard ──────────────────────────────────────────────────
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName);
      if (e.key === "Escape") {
        setTalkTo(null);
        setNoteId(null);
        setPlaceOpen(false);
        setTimelineOpen(false);
        setSkipOpen(false);
        setSafetyOpen(false);
        setCard(null);
        setReportText(null);
        setHelp(false);
        (document.activeElement as HTMLElement | null)?.blur?.();
        return;
      }
      if (typing) return;
      const k = e.key.toLowerCase();
      live.current.keys.add(k);
      if (k.startsWith("arrow") || k === " ") e.preventDefault();
      if (k === "e" && near && !talkTo) {
        e.preventDefault();
        setHelp(false);
        setNoteId(null);
        setTalkTo(near);
      } else if (k === "enter" && isPublic && !talkTo) {
        e.preventDefault();
        document.exitPointerLock?.();
        chatInput.current?.focus();
      } else if (k === "f" && nearPlayer && !talkTo) {
        setCard(nearPlayer);
      } else if (k === "n") {
        const id = scene.current?.inspect() ?? null;
        if (id && noteById(id)) setNoteId(id);
        else setToast("Nothing here has a note. Look at a building and press N.");
      } else if (k === "g") {
        const philo = npcs.find((n) => n.guide);
        if (guide) toggleGuide(guide, false);
        else if (philo) toggleGuide(philo.id, true);
      } else if (k === "b") setPlaceOpen((o) => !o);
      else if (k === "t" && !isPublic) {
        setNoteId(null);
        setPlaceOpen(false);
        setTalkTo(null);
        setTimelineOpen((o) => !o);
      }
      else if (k === "m") setMuted((m) => !m);
      else if (k === "v") setThirdPerson((t) => !t);
      else if (k === "h") setHelp((h) => !h);
    };
    const up = (e: KeyboardEvent) => live.current.keys.delete(e.key.toLowerCase());
    const blur = () => live.current.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [near, talkTo, guide, npcs, toggleGuide, isPublic, nearPlayer]);

  const say = () => {
    const text = draft.trim();
    if (!text || !talkTo || waiting) return;
    setDraft("");
    if (text.toLowerCase() === "/exit") return exit();
    setLogs((l) => ({ ...l, [talkTo]: [...(l[talkTo] ?? []), { who: "you", text }] }));
    setWaiting(true);
    room.current?.send("speak", { npcId: talkTo, text });
  };

  const updateSetting = (patch: Partial<Settings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
    room.current?.send("settings", patch);
  };

  const onMove = useCallback((x: number, z: number, heading: number) => room.current?.send("move", { district: live.current.district, x, z, heading }), []);

  const placeNotes = useMemo(() => {
    const ids = [...(PLACE_NOTES[district.id] ?? []), ...district.buildings.map((b) => b.noteId)];
    return [...new Set(ids)].map((id) => noteById(id ?? undefined)).filter((n) => !!n);
  }, [district]);

  if (status === "failed" || status === "closed") {
    return (
      <main className="mx-auto max-w-lg px-6 py-24">
        <h1 className="font-serif text-3xl">{refused ? "You were not admitted" : status === "failed" ? "The world server can't be reached" : "You have left Rome"}</h1>
        {refused && <p className="mt-3 text-dim">{refused}</p>}
        {status === "failed" && !refused && (
          <p className="mt-3 text-dim">
            Nothing answered at <code className="text-parchment">{SERVER}</code>. Start it with <code className="text-parchment">npm run worlds:dev</code> and try again.
          </p>
        )}
        <button onClick={() => router.push("/")} className="mt-6 rounded bg-ochre px-4 py-2 font-semibold text-night">Back to the menu</button>
      </main>
    );
  }

  const npc = npcs.find((n) => n.id === talkTo);
  const nearNpc = npcs.find((n) => n.id === near);
  const lookNote = noteById(looking ?? undefined);
  const send = (type: string, payload?: unknown) => room.current?.send(type, payload);
  const skip = (to: string) => {
    setSkipOpen(false);
    setTalkTo(null);
    send("skip", { to });
  };
  const note = noteById(noteId ?? undefined);
  const log = talkTo ? logs[talkTo] ?? [] : [];
  const selfColor = TUNICS.find((t) => t.id === settings?.character?.tunic)?.color ?? "#7c8a6a";
  const jobAnchor = me?.job ? district.anchors.find((a) => a.id === me.job!.anchor) : undefined;
  const cardPlayer = others.find((o) => o.id === card);
  const nearOther = others.find((o) => o.id === nearPlayer);
  const speech = (id: string) => chat.filter((c) => c.id === id && Date.now() - c.at < 8000).at(-1);
  const sayAloud = () => {
    const text = chatDraft.trim();
    if (!text) return;
    setChatDraft("");
    if (text.toLowerCase() === "/exit") return exit();
    send("say", { text });
    // Back to walking: the keys should move you again without a click.
    chatInput.current?.blur();
  };

  return (
    <div className="fixed inset-0 select-none overflow-hidden">
      {status === "ready" && (
        <Scene
          live={live} district={district} npcs={npcs} onNear={setNear} onMove={onMove} handle={scene} labels={labels}
          others={others} onNearPlayer={setNearPlayer} otherLabels={otherLabels} gathering={sceneInfo?.crowd ?? null}
          marker={jobAnchor ? { x: jobAnchor.x, z: jobAnchor.z } : null} selfColor={selfColor}
        />
      )}
      {/* real people: names in white, with what they have just said or done */}
      {others.map((o) => {
        const line = speech(o.id);
        const emote = EMOTES.find((e) => e.id === social?.near[o.id]?.e);
        return (
          <div key={o.id} ref={(el) => { if (el) otherLabels.current.set(o.id, el); else otherLabels.current.delete(o.id); }} style={{ display: "none" }} className="pointer-events-none absolute left-0 top-0 max-w-64 rounded bg-white/90 px-2 py-0.5 text-center text-xs font-semibold text-night">
            {o.name}{social?.near[o.id]?.newcomer && <span className="ml-1 font-normal text-night/60">· newly arrived</span>}
            {emote && <span className="block font-normal italic">{emote.text}</span>}
            {line && <span className="block whitespace-normal font-normal">“{line.text}”</span>}
          </div>
        );
      })}
      {npcs.map((n) => (
        <div key={n.id} ref={(el) => { if (el) labels.current.set(n.id, el); }} style={{ display: "none" }} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded bg-black/55 px-2 py-0.5 text-xs">
          {barks[n.id] ? (
            <div className="max-w-64 whitespace-normal text-center">
              <span className="text-dim">{n.name}</span>
              {barks[n.id]!.original && <span className="block font-serif italic text-ochre" lang={barks[n.id]!.lang === "greek" ? "el" : "la"}>{barks[n.id]!.original}</span>}
              <span className="block text-parchment">“{barks[n.id]!.text}”</span>
            </div>
          ) : n.name}
        </div>
      ))}
      {status === "connecting" && <p className="p-8 text-dim">Entering Rome…</p>}

      {/* crosshair */}
      {!thirdPerson && !panelOpen && <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70" />}

      {/* date and hour */}
      <button onClick={() => setNoteId("seasonal_hours")} className="absolute left-4 top-4 rounded-lg border border-edge bg-panel/85 px-4 py-2 text-left backdrop-blur hover:border-ochre" title="How Roman hours work">
        <div className="font-serif text-lg leading-tight">{hud.hour || "…"}</div>
        <div className="text-xs text-dim">{hud.date} · {district.name}</div>
      </button>

      {/* controls: Exit is always here, always one click */}
      <div className="absolute left-72 right-4 top-4 flex flex-wrap items-center justify-end gap-2">
        {isPublic && <span className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm text-dim backdrop-blur" title="The shared city keeps its own time for everyone. Nobody can pause, skip or change it.">Roma Aeterna · shared city · {others.length + 1} here</span>}
        {!isPublic && <div className="flex overflow-hidden rounded-lg border border-edge bg-panel/85 text-sm backdrop-blur">
          <button onClick={() => room.current?.send("time", { paused: !hud.paused })} className={`px-3 py-2 ${hud.paused ? "bg-ochre text-night" : "hover:bg-edge"}`}>
            {hud.paused ? "Resume" : "Pause"}
          </button>
          {TIME_SCALES.filter((t) => t > 0).map((t) => (
            <button key={t} onClick={() => room.current?.send("time", { timeScale: t, paused: false })} className={`border-l border-edge px-3 py-2 ${!hud.paused && hud.timeScale === t ? "bg-edge text-ochre" : "hover:bg-edge"}`}>
              {SPEED_LABEL[t]}
            </button>
          ))}
        </div>}
        {!isPublic && <div className="relative">
          <button onClick={() => setSkipOpen((o) => !o)} className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre" aria-expanded={skipOpen}>Skip to…</button>
          {skipOpen && (
            <div className="absolute right-0 top-full z-10 mt-1 w-72 rounded-lg border border-edge bg-panel p-1 text-left text-sm shadow-xl">
              <button disabled={!timeline?.next} onClick={() => skip("event")} className="block w-full rounded px-3 py-2 text-left hover:bg-edge disabled:opacity-40">
                The next event
                <span className="block text-xs text-dim">{timeline?.next ? `${timeline.next.title}, ${timeline.next.date}` : "Nothing more is recorded"}</span>
              </button>
              <button onClick={() => skip("dusk")} className="block w-full rounded px-3 py-2 text-left hover:bg-edge">Dusk today</button>
              <button onClick={() => skip("dawn")} className="block w-full rounded px-3 py-2 text-left hover:bg-edge">Tomorrow morning</button>
              <p className="px-3 py-2 text-xs text-dim">Your place is saved first, so any skip can be undone from the Timeline.</p>
            </div>
          )}
        </div>}
        {!isPublic && <select
          value={mode} onChange={(e) => send("mode", { mode: e.target.value })} title={MODES.find((m) => m.id === mode)?.blurb} aria-label="How history behaves"
          className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre"
        >
          {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>}
        {!isPublic && <button onClick={() => { setNoteId(null); setPlaceOpen(false); setTalkTo(null); setTimelineOpen((o) => !o); }} className={`rounded-lg border px-3 py-2 text-sm backdrop-blur hover:border-ochre ${timelineOpen ? "border-ochre bg-edge text-ochre" : "border-edge bg-panel/85"}`} title="Saved moments, events and changing history (T)">
          Timeline
        </button>}
        <button onClick={() => updateSetting({ language: settings?.language === "english" ? "original" : "english" })} className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre" title="Language people speak in">
          {settings?.language === "original" ? "Latin / Greek + English" : "English"}
        </button>
        <button onClick={() => setPlaceOpen((o) => !o)} className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre" title="Historian's Notes for this district (B)">
          About this place
        </button>
        <button onClick={() => { const philo = npcs.find((n) => n.guide); if (guide) toggleGuide(guide, false); else if (philo) toggleGuide(philo.id, true); }} className={`rounded-lg border px-3 py-2 text-sm backdrop-blur hover:border-ochre ${guide ? "border-ochre bg-edge text-ochre" : "border-edge bg-panel/85"}`} title="A companion who explains customs when asked (G)">
          {guide ? "Guide on" : "Guide off"}
        </button>
        <button onClick={() => setMuted((m) => !m)} className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre" title="Ambient sound (M)">
          {muted ? "Sound off" : "Sound on"}
        </button>
        <button onClick={() => setThirdPerson((t) => !t)} className="rounded-lg border border-edge bg-panel/85 px-3 py-2 text-sm backdrop-blur hover:border-ochre">
          {thirdPerson ? "Third person" : "First person"}
        </button>
        <button onClick={() => { setTalkTo(null); setSafetyOpen((o) => !o); }} className={`rounded-lg border px-3 py-2 text-sm backdrop-blur hover:border-ochre ${safetyOpen ? "border-ochre bg-edge text-ochre" : "border-edge bg-panel/85"}`} title="Comfort settings, personal space, blocking and reporting">
          Safety
        </button>
        <button onClick={exit} className="rounded-lg bg-cinnabar px-4 py-2 text-sm font-semibold text-white hover:brightness-110">Exit</button>
      </div>


      {/* standing notices: what is not historical about this world */}
      {status === "ready" && (
        <div className="absolute left-4 top-[4.75rem] w-64 space-y-1 text-xs">
          {me && (
            <div className="rounded-lg border border-edge bg-panel/85 px-3 py-2 backdrop-blur" data-testid="purse">
              <div className="flex items-baseline justify-between gap-2">
                <button onClick={() => setNoteId("prices")} className="text-sm hover:text-ochre" title="Money and prices">Purse: <b>{me.coins}</b></button>
                <span className={me.fed < 25 ? "text-amber-300" : "text-dim"} title="Eat something you have bought to fill up">{me.fed < 25 ? "Hungry" : me.fed < 60 ? "Peckish" : "Fed"}</span>
              </div>
              {Object.entries(me.inventory).map(([id, n]) => {
                const g = goods.find((x) => x.id === id);
                return g ? (
                  <button key={id} onClick={() => send("eat", { good: id })} className="mt-1 mr-1 rounded border border-edge px-2 py-0.5 hover:border-ochre">
                    {g.food ? "Eat" : "Use"} {g.name.replace(/^an? /, "")}{n > 1 ? ` (${n})` : ""}
                  </button>
                ) : null;
              })}
              {me.job && (
                <div className="mt-2 border-t border-edge pt-2">
                  <p><b className="text-ochre">Work:</b> {me.job.title} <span className="text-dim">({me.job.round} of {me.job.rounds})</span></p>
                  <p className="text-dim">Go to {me.job.next}.{jobAnchor ? " Look for the marker." : " It is in another district."}</p>
                  <button onClick={() => send("quitJob")} className="mt-1 text-dim underline hover:text-parchment">Give it up</button>
                </div>
              )}
            </div>
          )}
          {!modelLive && (
            <div className="rounded border border-amber-700/60 bg-amber-950/80 px-3 py-1.5 text-amber-200">
              No Claude API credentials on the server: people answer with a few scripted lines. Set ANTHROPIC_API_KEY and restart the server for real conversation.
            </div>
          )}
          {(timeline?.divergences.length ?? 0) > 0 && (
            <button onClick={() => setTimelineOpen(true)} className="block w-full rounded border border-rose-800/60 bg-rose-950/80 px-3 py-1.5 text-left text-rose-100">
              Not historical: this world has left the record ({timeline!.divergences.length} {timeline!.divergences.length === 1 ? "change" : "changes"}).
            </button>
          )}
          {year !== -1 && (
            <div className="rounded border border-amber-700/60 bg-amber-950/80 px-3 py-1.5 text-amber-200">
              The buildings and people are modelled for 2 BC. At this date their ages and circumstances are adjusted by guesswork, and the city is not rebuilt.
            </div>
          )}
        </div>
      )}

      {/* Study mode: the thing at the centre of the view names itself */}
      {mode === "study" && lookNote && !panelOpen && (
        <button onClick={() => setNoteId(lookNote.id)} className="absolute left-1/2 top-[56%] -translate-x-1/2 rounded-lg border border-edge bg-panel/90 px-3 py-1.5 text-center text-sm hover:border-ochre">
          <span className="font-serif">{lookNote.title}</span>
          <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] ${CERTAINTY[lookNote.certainty].tone}`}>{lookNote.certainty}</span>
          <span className="block text-xs text-dim">N to read the note</span>
        </button>
      )}

      {/* a staged public event: what is going on, and how much of it is known */}
      {sceneInfo && !panelOpen && (
        <div className="absolute left-1/2 top-[7.5rem] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border border-ochre/60 bg-panel/90 px-4 py-2 text-center text-sm backdrop-blur" data-testid="scene">
          {sceneInfo.description}
          {sceneInfo.noteId && <button onClick={() => setNoteId(sceneInfo.noteId)} className="ml-2 rounded bg-amber-900/70 px-1.5 py-0.5 text-[11px] text-amber-200">What is known</button>}
        </div>
      )}
      {herald && (
        <div className="pointer-events-none absolute left-1/2 top-[12rem] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 rounded bg-black/70 px-4 py-2 text-center">
          <span className="block text-[11px] uppercase tracking-widest text-dim">A herald cries</span>
          {herald.original && <span className="block font-serif italic text-ochre" lang="la">{herald.original}</span>}
          <span className="font-serif text-base">{herald.text}</span>
        </div>
      )}

      {/* Safety: always one click away, in either kind of Rome */}
      {safetyOpen && (
        <aside className="absolute right-4 top-[7.5rem] max-h-[calc(100vh-9rem)] w-[min(26rem,calc(100vw-2rem))] select-text overflow-y-auto rounded-lg border border-edge bg-panel/95 p-4 text-sm shadow-xl backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-xl leading-tight">Safety and comfort</h2>
            <button onClick={() => setSafetyOpen(false)} className="text-dim hover:text-parchment" aria-label="Close">✕</button>
          </div>
          <button onClick={exit} className="mt-3 w-full rounded bg-cinnabar px-4 py-2 font-semibold text-white hover:brightness-110">Leave now</button>
          <p className="mt-1 text-xs text-dim">Exit is instant, with no confirmation, and is always in the top corner. Typing /exit works too. {isPublic ? "Your character and purse are kept." : "Your place is saved."}</p>
          <label className="mt-4 block">
            <span className="text-dim">Content intensity</span>
            <select value={settings?.intensity} onChange={(e) => updateSetting({ intensity: e.target.value as Settings["intensity"] })} className="mt-1 w-full rounded border border-edge bg-night px-3 py-2">
              <option value="standard">Standard: hard subjects spoken of plainly</option>
              <option value="gentle">Gentle: hard subjects mentioned briefly</option>
            </select>
          </label>
          {isPublic && social && (
            <>
              <label className="mt-4 flex items-start gap-3 rounded border border-edge px-3 py-2">
                <input type="checkbox" checked={social.bubble || social.protectedFor > 0} disabled={social.protectedFor > 0} onChange={(e) => send("bubble", { on: e.target.checked })} className="mt-1 h-4 w-4 accent-[var(--color-ochre)]" />
                <span>Personal space<span className="block text-xs text-dim">Anyone who comes within arm&apos;s reach of you fades from view until they step back.</span></span>
              </label>
              {social.protectedFor > 0 && <p className="mt-2 rounded border border-emerald-800/60 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">You are newly arrived and protected for about {social.protectedFor} more minutes of play: personal space stays on, and people muted for their behaviour cannot appear to you.</p>}
              {social.muted && <p className="mt-2 rounded border border-amber-700/60 bg-amber-950/80 px-3 py-2 text-xs text-amber-200">You are muted for a while because of earlier messages.</p>}
              <h3 className="mt-4 font-serif text-base">People near you</h3>
              {others.length === 0 && <p className="text-xs text-dim">No other players are in this district.</p>}
              <ul className="mt-1 space-y-1">
                {others.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 rounded border border-edge px-2 py-1">
                    <span>{o.name} <span className="text-xs text-dim">{o.card}</span></span>
                    <span className="flex shrink-0 gap-1">
                      <button onClick={() => send("block", { id: o.id })} className="rounded border border-edge px-2 py-0.5 text-xs hover:border-ochre">Block</button>
                      <button onClick={() => { setSafetyOpen(false); setCard(o.id); setReportText(""); }} className="rounded border border-cinnabar/70 px-2 py-0.5 text-xs text-rose-200 hover:bg-cinnabar hover:text-white">Report</button>
                    </span>
                  </li>
                ))}
              </ul>
              {social.blocked.length > 0 && (
                <>
                  <h3 className="mt-4 font-serif text-base">Blocked</h3>
                  <ul className="mt-1 space-y-1">
                    {social.blocked.map((b) => (
                      <li key={b.pid} className="flex items-center justify-between gap-2 rounded border border-edge px-2 py-1">
                        <span>{b.name}</span>
                        <button onClick={() => send("unblock", { pid: b.pid })} className="rounded border border-edge px-2 py-0.5 text-xs hover:border-ochre">Unblock</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <h3 className="mt-4 font-serif text-base">Rules of conduct</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-dim">{CONDUCT.map((c) => <li key={c}>{c}</li>)}</ul>
            </>
          )}
        </aside>
      )}

      {/* another player: who they are, and what you can do */}
      {cardPlayer && (
        <aside className="absolute bottom-4 left-1/2 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 select-text rounded-lg border border-edge bg-panel/95 p-4 text-sm shadow-xl backdrop-blur" data-testid="player-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-serif text-lg leading-tight">{cardPlayer.name}</div>
              <div className="text-xs text-dim">{cardPlayer.card} · a real person</div>
            </div>
            <button onClick={() => { setCard(null); setReportText(null); }} className="text-dim hover:text-parchment" aria-label="Close">Esc ✕</button>
          </div>
          {reportText === null ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {[1, 4].map((n) => <button key={n} disabled={(me?.purse ?? 0) < n} onClick={() => send("give", { to: cardPlayer.id, coins: n })} className="rounded border border-edge px-2 py-1 hover:border-ochre disabled:opacity-40">Give {n === 1 ? "an as" : "a sestertius"}</button>)}
              {Object.keys(me?.inventory ?? {}).map((id) => <button key={id} onClick={() => send("give", { to: cardPlayer.id, good: id })} className="rounded border border-edge px-2 py-1 hover:border-ochre">Give {goods.find((g) => g.id === id)?.name}</button>)}
              <button onClick={() => { send("block", { id: cardPlayer.id }); setCard(null); }} className="rounded border border-edge px-2 py-1 hover:border-ochre">Block</button>
              <button onClick={() => setReportText("")} className="rounded border border-cinnabar/70 px-2 py-1 text-rose-200 hover:bg-cinnabar hover:text-white">Report…</button>
            </div>
          ) : (
            <form className="mt-3 space-y-2" onSubmit={(e) => e.preventDefault()}>
              <textarea value={reportText} onChange={(e) => setReportText(e.target.value)} maxLength={500} rows={3} placeholder="What happened? (optional)" className="w-full rounded border border-edge bg-night px-3 py-2 outline-none focus:border-ochre" />
              <p className="text-xs text-dim">The report includes what was said near you in the last ten minutes. {cardPlayer.name} will be blocked and is not told who reported them.</p>
              <div className="flex gap-2">
                <button onClick={() => { send("report", { id: cardPlayer.id, reason: reportText }); setCard(null); setReportText(null); }} className="rounded border border-cinnabar/70 px-3 py-1.5 text-rose-200 hover:bg-cinnabar hover:text-white">Report and block</button>
                <button onClick={() => { left.current = true; send("report", { id: cardPlayer.id, reason: reportText, exit: true }); document.exitPointerLock?.(); router.push("/"); }} className="rounded bg-cinnabar px-3 py-1.5 font-semibold text-white hover:brightness-110">Report and leave now</button>
              </div>
            </form>
          )}
        </aside>
      )}
      {nearOther && !talkTo && !card && !nearNpc && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-edge bg-panel/90 px-4 py-2 text-sm">
          <b className="text-ochre">F</b> — {nearOther.name} · <b className="text-ochre">Enter</b> — speak aloud
        </div>
      )}

      {/* speech between players: heard by anyone within a dozen paces */}
      {isPublic && status === "ready" && !talkTo && !card && !safetyOpen && (
        <div className="absolute bottom-6 right-4 w-80 rounded-lg border border-edge bg-panel/90 text-sm backdrop-blur" data-testid="chat">
          {chat.length > 0 && (
            <div className="max-h-40 space-y-1 overflow-y-auto px-3 pt-2">
              {chat.slice(-8).map((c, i) => <p key={i} className="select-text"><b className={c.mine ? "text-dim" : "text-white"}>{c.mine ? "You" : c.name}:</b> {c.text}</p>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); sayAloud(); }} className="flex gap-2 p-2">
            <input ref={chatInput} value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} maxLength={200} placeholder="Say aloud to people nearby (Enter)" disabled={social?.muted} className="min-w-0 flex-1 rounded border border-edge bg-night px-2 py-1.5 outline-none focus:border-ochre disabled:opacity-50" />
            <button disabled={!chatDraft.trim()} className="rounded bg-ochre px-3 py-1.5 font-semibold text-night disabled:opacity-40">Say</button>
          </form>
          <div className="flex flex-wrap gap-1 border-t border-edge px-2 py-1.5">
            {EMOTES.map((e) => <button key={e.id} onClick={() => send("emote", { id: e.id })} className="rounded border border-edge px-2 py-0.5 text-xs hover:border-ochre">{e.label}</button>)}
          </div>
        </div>
      )}

      {timelineOpen && timeline && (
        <Timeline
          t={timeline} comparison={comparison} result={divergeResult} working={working}
          onClose={() => setTimelineOpen(false)}
          onSave={(name) => send("save", { name })}
          onLoad={(id) => send("load", { id })}
          onDelete={(id) => send("deleteSave", { id })}
          onCompare={(a, b) => send("compare", { a, b })}
          onClearComparison={() => setComparison(null)}
          onDiverge={(change) => { setWorking(true); setDivergeResult(null); send("diverge", change); }}
          onMode={(m) => send("mode", { mode: m })}
        />
      )}

      {help && status === "ready" && !panelOpen && (
        <div className="absolute bottom-6 left-4 max-w-sm rounded-lg border border-edge bg-panel/90 p-4 text-sm backdrop-blur">
          <p className="font-serif text-base">Finding your way</p>
          {isPublic && <p className="mt-1 text-xs text-dim">Names in <b className="rounded bg-white/90 px-1 text-night">white</b> are real people. Everyone else is simulated.</p>}
          <ul className="mt-2 space-y-1 text-dim">
            <li><b className="text-parchment">Click</b> the view to look around with the mouse</li>
            <li><b className="text-parchment">W A S D</b> or arrow keys to walk, <b className="text-parchment">Shift</b> to hurry</li>
            <li><b className="text-parchment">E</b> speak to someone nearby</li>
            <li><b className="text-parchment">N</b> Historian&apos;s Note for the building you are looking at</li>
            {isPublic ? <li><b className="text-parchment">Enter</b> speak aloud · <b className="text-parchment">F</b> another player&apos;s card</li> : <li><b className="text-parchment">G</b> call or dismiss Philo, your guide</li>}
            {isPublic ? <li>Ask people for work; buy food from those who sell it</li> : <li><b className="text-parchment">T</b> timeline: save, go back, change history</li>}
            <li><b className="text-parchment">B</b> about this place · <b className="text-parchment">M</b> sound</li>
            <li><b className="text-parchment">V</b> first / third person · <b className="text-parchment">H</b> hide this</li>
            <li>Walk out along a road to reach the Subura or the Tiber docks</li>
          </ul>
        </div>
      )}

      {nearNpc && !talkTo && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-edge bg-panel/90 px-4 py-2 text-sm">
          <b className="text-ochre">E</b> — speak to {nearNpc.name}
        </div>
      )}
      {guide && !talkTo && (
        <div className={`absolute right-4 flex items-center gap-3 rounded-lg border border-edge bg-panel/90 px-3 py-2 text-sm ${isPublic ? "bottom-64" : "bottom-6"}`}>
          <span>{npcs.find((n) => n.id === guide)?.name ?? "Your guide"} is walking with you</span>
          <button onClick={() => toggleGuide(guide, false)} className="rounded border border-edge px-2 py-0.5 text-xs hover:border-ochre">Dismiss (G)</button>
        </div>
      )}
      {road && !panelOpen && !sceneInfo && (
        <div className="pointer-events-none absolute left-1/2 top-[7.5rem] -translate-x-1/2 rounded-full border border-edge bg-panel/90 px-4 py-1.5 text-sm">
          This road leads to <b className="text-ochre">{road}</b>. Keep walking to follow it.
        </div>
      )}
      {/* overheard speech as a caption too, so it is not lost when the speaker is out of view */}
      {!talkTo && Object.entries(barks).slice(-1).map(([id, b]) => (
        <div key={id} className="pointer-events-none absolute bottom-40 left-1/2 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 rounded bg-black/60 px-4 py-2 text-center text-sm">
          <span className="text-dim">{npcs.find((n) => n.id === id)?.name}, nearby: </span>
          {b.original && <span className="font-serif italic text-ochre" lang={b.lang === "greek" ? "el" : "la"}>{b.original} </span>}
          <span>“{b.text}”</span>
        </div>
      ))}
      {toast && <div className="pointer-events-none absolute bottom-56 left-1/2 -translate-x-1/2 rounded bg-black/70 px-3 py-1.5 text-sm">{toast}</div>}

      {/* conversation */}
      {npc && (
        <div className="absolute bottom-4 left-1/2 w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 select-text rounded-lg border border-edge bg-panel/95 shadow-xl backdrop-blur">
          <div className="flex items-start justify-between gap-3 border-b border-edge px-4 py-3">
            <div>
              <div className="font-serif text-lg leading-tight">{npc.name}</div>
              <div className="text-xs text-dim">{npc.trade}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {npc.guide && (
                <button onClick={() => { toggleGuide(npc.id, guide !== npc.id); setTalkTo(null); }} className="rounded border border-ochre/60 px-2 py-0.5 text-xs text-ochre hover:bg-ochre hover:text-night">
                  {guide === npc.id ? "Dismiss guide" : "Walk with me"}
                </button>
              )}
              {npc.historical && (
                <button onClick={() => setNoteId("historical_figures")} className={`rounded px-2 py-0.5 text-xs ${CERTAINTY.extrapolated.tone}`} title="A real person; the words are invented">
                  Historical figure
                </button>
              )}
              {!npc.historical && (
                <button onClick={() => setNoteId("invented_people")} className={`rounded px-2 py-0.5 text-xs ${CERTAINTY.invented.tone}`} title="Why this person is invented">
                  Invented person
                </button>
              )}
              <button onClick={() => setTalkTo(null)} className="rounded px-2 py-0.5 text-sm text-dim hover:text-parchment" aria-label="End conversation">Esc ✕</button>
            </div>
          </div>
          {(npc.sells.length > 0 || npc.hires) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-edge px-4 py-2 text-sm" data-testid="dealings">
              {npc.sells.map((id) => {
                const g = goods.find((x) => x.id === id);
                const price = me?.prices[id] ?? g?.basePrice ?? 0;
                return g ? (
                  <button key={id} disabled={(me?.purse ?? 0) < price} onClick={() => send("buy", { npcId: npc.id, good: id })} className="rounded border border-edge px-2 py-1 hover:border-ochre disabled:opacity-40" title={(me?.purse ?? 0) < price ? "You cannot afford it" : ""}>
                    Buy {g.name} · {price} {price === 1 ? "as" : "asses"}
                  </button>
                ) : null;
              })}
              {npc.hires && !me?.job && <button onClick={() => send("takeJob", { npcId: npc.id })} className="rounded border border-ochre/60 px-2 py-1 text-ochre hover:bg-ochre hover:text-night">Ask for work: {npc.hires.toLowerCase()}</button>}
              <span className="text-xs text-dim">You have {me?.coins ?? "nothing"}.</span>
            </div>
          )}
          <div className="max-h-56 space-y-2 overflow-y-auto px-4 py-3 text-sm">
            {log.length === 0 && <p className="text-dim">{live.current.npcs.get(npc.id)?.doing ? `${npc.name} is ${live.current.npcs.get(npc.id)!.doing}.` : ""} Say something.</p>}
            {log.map((l, i) =>
              l.who === "you" ? (
                <p key={i} className="text-dim"><span className="text-parchment/70">You:</span> {l.text}</p>
              ) : l.who === "system" ? (
                <p key={i} className="italic text-amber-200/80">{l.text}</p>
              ) : (
                <div key={i}>
                  {l.action && <p className="text-xs italic text-dim">{l.action}</p>}
                  {l.original && <p className="font-serif text-base italic text-ochre" lang={l.lang === "greek" ? "el" : "la"}>{l.original}</p>}
                  <p className={l.original ? "text-dim" : "text-parchment"}>{l.text}</p>
                  {(l.scripted || l.invented) && (
                    <p className="mt-0.5 text-[11px] text-dim/80">
                      {l.scripted ? "Scripted line (language model unavailable)" : "Contains an invented everyday detail"}
                    </p>
                  )}
                </div>
              ),
            )}
            {waiting && <p className="text-dim">…</p>}
            <div ref={logEnd} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); say(); }} className="flex gap-2 border-t border-edge p-3">
            <input
              ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={400}
              placeholder={`Speak to ${npc.name.split(" ")[0]}…  (type /exit to leave the world)`}
              className="min-w-0 flex-1 rounded border border-edge bg-night px-3 py-2 text-sm outline-none focus:border-ochre"
            />
            <button disabled={waiting || !draft.trim()} className="rounded bg-ochre px-4 py-2 text-sm font-semibold text-night disabled:opacity-40">Say</button>
          </form>
        </div>
      )}

      {/* every note for this district, so nothing depends on finding the right wall to look at */}
      {placeOpen && !note && (
        <aside className="absolute right-4 top-[7.5rem] max-h-[calc(100vh-9rem)] w-[min(24rem,calc(100vw-2rem))] select-text overflow-y-auto rounded-lg border border-edge bg-panel/95 p-4 shadow-xl backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-dim">Historian&apos;s Notes</p>
              <h2 className="font-serif text-xl leading-tight">{district.name}</h2>
            </div>
            <button onClick={() => setPlaceOpen(false)} className="text-dim hover:text-parchment" aria-label="Close list">✕</button>
          </div>
          <ul className="mt-3 space-y-1">
            {placeNotes.map((n) => (
              <li key={n.id}>
                <button onClick={() => setNoteId(n.id)} className="flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-edge">
                  <span>{n.title}</span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${CERTAINTY[n.certainty].tone}`}>{n.certainty}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {/* Historian's Note */}
      {note && (
        <aside className="absolute right-4 top-[7.5rem] w-[min(24rem,calc(100vw-2rem))] select-text rounded-lg border border-edge bg-panel/95 p-4 shadow-xl backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-dim">Historian&apos;s Note</p>
              <h2 className="font-serif text-xl leading-tight">{note.title}</h2>
            </div>
            <button onClick={() => setNoteId(null)} className="text-dim hover:text-parchment" aria-label="Close note">✕</button>
          </div>
          <span className={`mt-2 inline-block rounded px-2 py-0.5 text-xs ${CERTAINTY[note.certainty].tone}`}>{CERTAINTY[note.certainty].label}</span>
          <p className="mt-3 text-sm leading-relaxed">{note.text}</p>
          <p className="mt-3 text-xs text-dim">Evidence: {note.sources.join(" · ")}</p>
        </aside>
      )}
    </div>
  );
}
