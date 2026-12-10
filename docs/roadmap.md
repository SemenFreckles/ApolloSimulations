# APOLLO WORLDS — Roadmap

## Milestones

| | Scope | Status |
|---|---|---|
| **M1** | Walkable Forum, day/night on Roman seasonal hours, 5 talking NPCs, private mode | **Done** |
| **M2** | Subura street and Tiber docks, ~30 NPCs with routines and persistent memory, Historian's Notes everywhere, Guide, language toggle complete, soundscapes | Next |
| **M3** | Private-mode controls: skip to next event, saves, branching timeline browser, Witness / Live / Diverge / Study | |
| **M4** | Public mode: multiplayer, character creation, economy loop, scripted spine events, safety tools | |

## Specified but not yet built (stubbed or absent in M1)

World
- Subura and Emporium districts; walking between districts (the Forum's three exits exist as anchors).
- Ambient soundscape per district and positional audio.
- Simulated crowds. M1 passers-by are renderer scenery only.
- Interiors. All buildings are solid; none can be entered.
- Weather and seasons beyond day length.

People
- 25 more named NPCs; historical figures (Augustus, Livia, Ovid, Livy) at scheduled events.
- Persistent memory in PostgreSQL. M1 memory lives in the server process and is lost on restart.
- Ambient NPC-to-NPC chatter (the fast model is wired up, used so far only for memory summaries).
- NPC actions with consequences (the reply's `action` and `mood` are displayed, not simulated).
- The Guide following the player; in M1 Philo is a guide only in what he will explain.
- Greek or Latin *input* from the player is accepted as text but there is no speech input.

Private mode (Roma Mea)
- In-world scribe setup scene; M1 uses a menu page.
- Start date selection (31 BC to AD 14; the clock supports it, the UI does not), playing a historical figure.
- Skip to next event, saves, branches, timeline browser, Diverge consequences, Study mode.
- Invited companions (the room allows 8 seats; there is no invite flow).

Public mode (Roma Aeterna): all of it — shared world, character creation, proximity chat,
emotes, trading, jobs and prices, spine events, block/mute/report, newcomer protection, age gate.

Safety
- Done in M1: instant Exit (button and `/exit`), content-intensity setting passed to every NPC,
  hard rules in the NPC prompt (no sexual content, no glorified violence, honest depiction of
  slavery, conversation ends on abuse), player text isolated from instructions, rate limiting.
- Not yet: moderation of player-to-player text (no multiplayer yet), reporting, age gate.

Platform
- Authentication and linking to APOLLO accounts; saves need it.
- Database (Drizzle/Prisma + PostgreSQL) and Redis: not needed until M2 persistence and M4 scale.
- Deployment recipe for the Colyseus server.

## Historical points flagged as uncertain

These are shown in the Historian's Notes; listed here so they are not silently assumed.

- **Basilica Julia** burned (probably 14–12 BC) and was rededicated in AD 12 in the names of Gaius and Lucius. How far the rebuilding had got in 2 BC is unknown; it is shown as a building site.
- **Temple of Concord** was rebuilt by Tiberius (vowed 7 BC, dedicated AD 10); shown as a site under work. **Temple of Castor** is shown in its pre-Tiberian form (rededicated AD 6), whose appearance is only partly known.
- **Arch of Augustus**: whether the arch beside the Temple of Divus Julius is the Actian arch (29 BC) or the Parthian arch (19 BC), and whether it had one bay or three, is disputed. Drawn single-bay.
- **Mars Ultor dedication**: 12 May (Ovid, *Fasti*) or 1 August (Dio). The simulation uses 12 May.
- **Naumachia**: held for the dedication; the exact day is not recorded. 13 May is an assumption.
- **Julia's exile**: the year is attested, the date is not. 10 October is a placeholder marked "extrapolated".
- **Pater Patriae**: 5 February, attested (*Fasti Praenestini*; *Res Gestae* 35).
- **Rostra**: height and arrangement of the ships' rams are reconstructed.
- **Building colours** are plausible, not documented, for individual buildings; that Roman architecture was painted is certain.
- **Positions and footprints** follow the standard archaeological plans, simplified to rectangles and rounded to the metre. The Forum of Augustus's hemicycles are omitted in M1.
- **All ordinary people** (Philo, Vibia, Menekrates, Rufus, Fausta) are invented. Their names, trades, prices and circumstances are typical for their status, not attested individuals. Prices (bread about 2 asses) are extrapolated from Pompeian and literary evidence a few decades later.
- **Seasonal hours** use a simple solar model (no equation of time, no refraction); good to a few minutes.

## Upgrade path: photoreal and VR

The simulation, content and agent layer do not change. What changes is the client.

1. **Asset swap in the web client.** Replace `buildings.tsx` generators with authored glTF
   models keyed by `building.id`; keep footprints in `packages/content` as the collision and
   layout truth. Add PBR materials, baked lighting, proper figures with animation. No server
   change.
2. **Native client (Unreal or Unity).** A new app that speaks the same WebSocket protocol
   (see `docs/architecture.md` §5). Colyseus has client SDKs for both engines. The district
   JSON becomes the placement manifest; photogrammetry-grade assets are bound by id. Seasonal
   sun position comes from the same clock.
3. **VR.** Either WebXR in the R3F client (`@react-three/xr`: controllers for movement,
   voice or virtual keyboard for speech) or the native client's XR mode. Requirements to plan
   for: comfort locomotion, 72–90 fps budgets, speech-to-text for talking to NPCs and
   text-to-speech with period pronunciation for replies.
4. **Voice.** Speech in and out sits in the client and the agent layer's edge; the NPC reply
   schema already separates the original-language line from the English one.
5. **Scale.** Move per-NPC memory to PostgreSQL, put Redis behind Colyseus presence for
   multiple server processes, and shard public districts into rooms.
