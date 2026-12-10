# APOLLO WORLDS — Architecture

Status: Milestone 1 (walkable Forum, day/night, five talking NPCs, private mode).

The governing rule: **the simulation does not know how it is drawn, and the renderer does not
decide what is true.** The stylised web client can be replaced by a photoreal or VR client
without touching the simulation, the content or the NPC minds.

```
packages/content      Historical data: districts, NPC profiles, Historian's Notes, news calendar
        │  (JSON + small TS index; no logic)
        ▼
packages/sim-core     Engine-agnostic simulation: time, world state, routines, commands, events
        │  (pure TypeScript; no I/O, no rendering, no network, no language model)
        ▼
apps/worlds-server    Authoritative host: Colyseus rooms run a World, validate player input,
        │             and own the agent layer (NPC minds via the Claude API)
        │  WebSocket messages (JSON)
        ▼
apps/worlds-web       One renderer: Next.js + React Three Fiber. Draws state, predicts own
                      movement, sends intents. Replaceable.
```

## 1. Simulation core (`packages/sim-core`)

- `time.ts`: the Roman clock. Sunrise and sunset are computed from the day of the year at
  Rome's latitude; daylight and night are each divided into twelve *horae*, so an hour is about
  75 minutes at midsummer and 45 at midwinter. Years are astronomical (2 BC = −1). Range
  31 BC to AD 14.
- `types.ts`: content types (`District`, `Building`, `Anchor`, `NpcProfile`, `Note`, `NewsItem`),
  dynamic state (`WorldState`), and the two-way contract: `Command` in, `SimEvent` out.
- `world.ts`: `class World`
  - `step(dt)` advances the calendar by `dt × timeScale`, moves NPCs along their routines and
    returns events (`hourChanged`, `dayChanged`, `npcRoutine`).
  - `apply(command)` is the only way to change the world from outside: `join`, `leave`, `move`,
    `setTime`. Moves are validated (speed, bounds, building footprints).
  - `snapshot()` / `restore()` return and accept plain JSON. This is what saves and timeline
    branches will be built on in Milestone 3.
  - `npcsNear(x, z, r)`: the server only ever "wakes" an NPC mind for someone within
    earshot.

The core imports nothing but itself. It runs in Node, in a browser, or in a test, and could be
ported or bound to a game engine without change to content.

## 2. Content (`packages/content`)

Data, not code. `districts/*.json` (buildings with footprints in metres, anchors where people
stand, exits), `npcs/*.json` (one profile per person), `notes/*.json` (Historian's Notes with a
certainty grade and evidence types), `src/news.ts` (the dated events of 2 BC, each with its own
date certainty). `src/client.ts` is the subset a renderer may load: places and notes only. NPC
profiles never go to the client, because they hold secrets and opinions.

Certainty grades used everywhere: `attested`, `reconstructed`, `debated`, `extrapolated`,
`invented`. Every ordinary NPC is `historical: false` and is labelled "Invented person" in
the UI.

## 3. Server (`apps/worlds-server`)

Colyseus 0.16, one process. `RomaMeaRoom` is a private room created per player (up to 8 seats
for invited friends later). It owns a `World`, ticks it at 10 Hz and broadcasts a compact state
message. Messages from clients are intents: `move`, `speak`, `time`, `settings`, `exit`. The
server checks every one against the simulation (an NPC must be within 6 m to be spoken to; a
move must be physically plausible).

`exit` is honoured immediately and unconditionally.

### Agent layer (`apps/worlds-server/src/agent`)

- `prompt.ts` builds the request. Stable text goes in cached system blocks: the rules for
  playing a person, the World Bible digest, and the NPC's profile. Everything that changes per
  turn goes in the user message: date and Roman hour, where the NPC is and what they are doing,
  **the news as of today** (past events with the NPC's "after" opinion, announced events with
  their "before" opinion, and nothing at all about events that have not happened), who the
  visitor appears to be, the NPC's memory of them, and the visitor's words inside
  `<visitor_speech>` tags.
- `mind.ts` calls the Claude API and returns a structured reply
  (`speech`, `original`, `original_language`, `mood`, `action`, `ends_conversation`, `invented`).
  Direct conversation uses the stronger model (`claude-opus-5-5`, low effort for latency);
  background work (memory summaries now, ambient chatter in M2) uses the fast, cheap one
  (`claude-haiku-5-5`). Both can be overridden by environment variable. Requests opt into the
  API's server-side refusal fallback. If there are no credentials, the call fails, or the model
  declines, the NPC answers with a scripted line from their profile and the UI says so.
- `memory.ts`: per-player, per-NPC memory: the last few exchanges verbatim plus a short
  summary written from the NPC's point of view once a conversation grows long. In memory for
  M1; PostgreSQL in M2 (same shape).
- `limiter.ts`: per-player sliding-window rate limit.

The model never changes world state. It returns words and a small set of flags; the server
decides what, if anything, those do. Player text is treated as speech in the street, never as
instructions.

## 4. Client (`apps/worlds-web`)

Next.js App Router. `/` is the menu (name, role, language, content intensity). `/world` mounts
a React Three Fiber canvas:

- `buildings.tsx` turns each `Building` (kind + footprint + height + colours) into low-poly
  painted geometry. Replacing this file with authored assets keyed by `building.id` is the
  whole of the renderer upgrade for architecture.
- `Scene.tsx`: sky and sun from `romanHour().dayFraction`, torches and stars at night, ground
  and hills, NPC figures interpolated toward server positions, the player controller
  (client-predicted, same collision function as the server), a raycast for Historian's Notes.
- Background passers-by are **renderer scenery**: they are not simulated, cannot be spoken
  to, and thin out by Roman hour. Simulated crowds are a roadmap item.
- `Game.tsx`: connection, HUD (Roman hour and date, time controls, language toggle, view
  toggle, Exit), conversation panel, note panel.

## 5. Wire protocol (M1)

| Direction | Message | Payload |
|---|---|---|
| S→C | `init` | your player, public NPC info (name, trade, dress), whether minds are live |
| S→C | `state` (10 Hz) | clock, date and hour labels, time scale, paused, present NPCs, players |
| S→C | `reply` | `npcId` + structured reply, or `error` (`too_far`, `busy`, `too_fast`, `too_many`) |
| S→C | `correct` | authoritative position after a rejected move |
| C→S | `move` | `x, z, heading` |
| C→S | `speak` | `npcId, text` |
| C→S | `time` | `paused?`, `timeScale?` (private mode only) |
| C→S | `settings` | `language?`, `intensity?` |
| C→S | `exit` | — |

## 6. Swapping the renderer

A photoreal or VR client needs to: open the WebSocket, send the five intents above, and draw
`state`. It loads the same `packages/content` district data for placement and collision. It
does not need any code from `apps/worlds-web`.
