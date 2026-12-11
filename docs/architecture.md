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
  - A world holds several districts. Each has a graph of walking paths between its anchors;
    NPCs take the shortest route along it and never cut through buildings. An exit anchor with
    `to` is a road into another district: NPCs route across districts along these, and a player
    who walks to one is moved to where the road comes out (`playerTravelled`). Exits without
    `to` lead off the map, which is where people go when their routine takes them home.
  - `apply(command)` is the only way to change the world from outside: `join`, `leave`, `move`,
    `guide`, `setTime`. Moves are validated (district, speed, bounds, building footprints).
  - A guide NPC can be told to follow a player; he drops his routine until dismissed.
  - `jump` moves the calendar at once and settles everyone where their routine has them
    (skip to an event, to dusk, to tomorrow). `place` puts a player at a position, for
    restoring a saved moment. `nextEvent()` and `morningOf()` in `time.ts` find where to land.
  - `snapshot()` / `restore()` return and accept plain JSON. This is what saves and timeline
    branches will be built on in Milestone 3.
  - `npcsNear(district, x, z, r)`: the server only ever "wakes" an NPC mind for someone within
    earshot.

The core imports nothing but itself. It runs in Node, in a browser, or in a test, and could be
ported or bound to a game engine without change to content.

## 2. Content (`packages/content`)

Data, not code. `districts/*.json` (buildings with footprints in metres, anchors where people
stand, exits, the path graph, and `dressing`: hints for whoever draws or voices the place, such
as ground colours, where background crowds mill, torches and sound sources; the simulation
ignores them), `npcs/*.json` (one profile per person), `notes/*.json` (Historian's Notes with a
certainty grade and evidence types), `src/news.ts` (the dated events of 2 BC, each with its own
date certainty). `src/client.ts` is the subset a renderer may load: places and notes only. NPC
profiles never go to the client, because they hold secrets and opinions.

Certainty grades used everywhere: `attested`, `reconstructed`, `debated`, `extrapolated`,
`invented`. Every ordinary NPC is `historical: false` and is labelled "Invented person" in
the UI.

## 3. Server (`apps/worlds-server`)

Colyseus 0.16, one process, two kinds of room on one base class. `RomaRoom` (`base.ts`) is what
every Rome has in common: the simulation, walking, talking to people, overhearing them, buying,
working and the staged events. `RomaMeaRoom` (`room.ts`) is a private room created per player
and adds time controls, saves and changing history. `RomaAeternaRoom` (`public.ts`) is the one
shared city and adds characters, speech between players, and the safety tools (§8). Each owns a `World`, ticks it at 10 Hz and broadcasts a compact state
message. Messages from clients are intents: `move`, `speak`, `approach`, `guide`, `time`, `settings`,
`exit`. Each client is sent only the district it is standing in. The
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
  background work uses the fast, cheap one (`claude-haiku-5-5`): memory summaries, and
  **overheard lines**. Every 14 seconds or so the nearest standing person within 9 m says
  something to no one in particular. Three lines are generated per person per Roman hour and
  cached, so a busy street costs one small request per person per hour, not one per passer-by. Both can be overridden by environment variable. Requests opt into the
  API's server-side refusal fallback. If there are no credentials, the call fails, or the model
  declines, the NPC answers with a scripted line from their profile and the UI says so.
- `memory.ts`: per-player, per-NPC memory: the last few exchanges verbatim plus a short
  summary written from the NPC's point of view once a conversation grows long, and a count of
  meetings. Stored in PostgreSQL (`WorldsNpcMemory`, in `packages/db`) when `DATABASE_URL`
  points at a database with the migration applied; otherwise in a JSON file under
  `.worlds-data/`. Either way people remember you after a server restart.
- When Philo is guiding, his prompt also lists the buildings around the two of you, so he can
  explain what you are looking at.
- `limiter.ts`: per-player sliding-window rate limit.

The model never changes world state. It returns words and a small set of flags; the server
decides what, if anything, those do. Player text is treated as speech in the street, never as
instructions.

## 4. Client (`apps/worlds-web`)

Next.js App Router. `/` is the setup page (name, role or one in your own words, date, mode, language, content intensity, guide), with "Return to your Rome" when a world exists. `/world` mounts
a React Three Fiber canvas:

- `buildings.tsx` turns each `Building` (kind + footprint + height + colours) into low-poly
  painted geometry. Replacing this file with authored assets keyed by `building.id` is the
  whole of the renderer upgrade for architecture.
- `Scene.tsx`: sky and sun from `romanHour().dayFraction`, torches and stars at night, ground
  from the district's `dressing`, NPC figures interpolated toward server positions, the player controller
  (client-predicted, same collision function as the server), a raycast for Historian's Notes.
- Background passers-by are **renderer scenery**: they are not simulated, cannot be spoken
  to, and thin out by Roman hour. Simulated crowds are a roadmap item.
- `lib/audio.ts`: a WebAudio soundscape synthesised in the browser. A crowd bed per district
  that follows the Roman hour, the river at the docks, crickets at night, and positional
  sources (hammers, fountains, the mill, the fullers, the tavern) that pan and fade as you move.
  A placeholder for recorded sound, owned entirely by the renderer.
- `Game.tsx`: connection, HUD (Roman hour and date, time controls, language toggle, guide,
  sound and view toggles, Exit), conversation panel, overheard-speech captions, note panel and
  the per-district list of notes.

## 5. Wire protocol (M2)

| Direction | Message | Payload |
|---|---|---|
| S→C | `init` | your player, public NPC info (name, trade, dress), whether minds are live |
| S→C | `state` (10 Hz) | clock, date and hour labels, time scale, paused, your district, your guide, NPCs and players in that district |
| S→C | `reply` | `npcId` + structured reply, or `error` (`too_far`, `busy`, `too_fast`, `too_many`) |
| S→C | `correct` | authoritative district and position after a rejected move |
| S→C | `travel` | you followed a road: new district, position, heading, the road's name |
| S→C | `bark` | `npcId` + a line someone nearby said aloud |
| C→S | `move` | `district, x, z, heading` |
| C→S | `speak` | `npcId, text` |
| C→S | `approach` | `npcId`: you have turned to someone (a new meeting, for their memory) |
| C→S | `guide` | `npcId, on` |
| C→S | `time` | `paused?`, `timeScale?` (private mode only) |
| C→S | `settings` | `language?`, `intensity?` |
| C→S | `exit` | — |

Added in M4, both modes: C→S `buy {npcId, good}`, `eat {good}`, `takeJob {npcId}`, `quitJob`;
S→C `notice {text}` for what has just happened to you, `announce {text, original}` for a
herald's cry; and `state` now carries `me` (purse, inventory, hunger, work in hand, today's
prices) and `scene` (the staged event in your district, with where its crowd stands). Shared
city only: C→S `say {text}`, `emote {id}`, `give {to, coins?, good?}`, `block {id}`,
`unblock {pid}`, `report {id, reason, exit?}`, `bubble {on}`; S→C `said {id, name, text}`; and
`state.social` (who near you is gesturing, faded or newly arrived; your block list).

## 6. Swapping the renderer

A photoreal or VR client needs to: open the WebSocket, send the intents above, and draw
`state`. It loads the same `packages/content` district data for placement and collision. It
does not need any code from `apps/worlds-web`.

## 7. Private-world controls (M3)

All of this lives in `apps/worlds-server` (`room.ts`, `saves.ts`); the client only shows it.

- **A world's history is data.** Each room holds a `timeline`: the list of dated events people
  can know about. It starts as the recorded events from `packages/content/src/news.ts`
  (Actium to the death of Augustus, each date graded for certainty) and is what the NPC prompt
  is built from, so what people say always follows the room's own history.
- **Modes** are a property of the room: `witness` (people answer but keep no memory of you;
  history cannot be changed), `live` (people remember you; history holds), `diverge` (history
  can be changed), `study` (the guide comes, people explain more, and the client names whatever
  you look at). The owner can switch at any time.
- **Saved moments** (`saves.ts`). A save holds the `World.snapshot()`, where the player stood,
  the room's timeline and changes, and a copy of everything each person remembered about the
  player. Each save records the save it descends from, so saves form a tree: returning to one
  and saving again starts a branch. Restoring puts all of it back, including the memories, so
  people forget what came after. Stored in PostgreSQL (`WorldsSave`) when available, otherwise
  one JSON file per player under `.worlds-data/saves/`. Automatic checkpoints are taken on
  leaving, before every skip and before every change to history; the eight most recent are
  kept, and deleting a save re-attaches its children to its parent.
- **Diverge.** A change is either one of the prepared scenarios in
  `packages/content/src/whatifs.ts` (each says what it rests on) or a sentence in the player's
  own words. The latter goes to the stronger model with the world digest, who the player is,
  recent events and what is still to come; it returns a structured projection: a headline, what
  happens in the next days, which recorded events no longer happen, and up to five dated new
  events. The server validates dates, strips markup, caps lengths, and writes the result into
  the timeline with `historical: false`. The model never touches world state. Every projected
  event is labelled "Not historical" wherever it is shown, and the world as it was is saved
  first so the two histories can be compared.
- **Comparison** reads two saves and returns, for each: who you were, the changes made, how its
  future differs from the record, and who remembered you.

| Direction | Message | Payload |
|---|---|---|
| S→C | `timeline` | mode, saved moments (tree by `parentId`), events with certainty and past/today/future, cancelled events, changes made, prepared changes still possible, next event |
| S→C | `restored` | where you stand after returning to a saved moment |
| S→C | `diverged` | the projection, or why the change was refused |
| S→C | `comparison` | two saved moments side by side |
| S→C | `notice` | a short line for the player |
| C→S | `mode` | `mode` |
| C→S | `skip` | `to`: `event`, `dusk` or `dawn` |
| C→S | `save` / `load` / `deleteSave` | `name` / `id` / `id` |
| C→S | `compare` | `a`, `b` |
| C→S | `diverge` | `option` (a prepared change) or `text` |

Join options added: `mode`, `date {year, month, day}`, `roleText`, `guide`, `resume`.

## 8. Getting by, staged events and the shared city (M4)

**Economy lives in the simulation core.** `PlayerState` has a purse (in asses), an inventory,
hunger and the job in hand. Commands `buy`, `eat`, `takeJob`, `quitJob` and `give` are checked
by `World.apply` like a move is: you must be within reach of the seller, they must sell it, you
must have the coins. A job is a list of places to walk between; `World` advances it when a
`move` brings the worker to the next one and pays at the end, once per game day per employer.
Goods, jobs and who sells or hires are content (`packages/content/src/economy.ts`, and `sells` /
`hires` on NPC profiles). Prices come from `priceOf(good, clock)`: bread follows a deterministic
weekly grain factor, so every server and every restored save agrees on today's price. The NPC
prompt is given the same facts (what they sell and for how much, the work they offer, whether
this visitor is working for them), so what people say matches what the buttons do.

**Staged events are content too** (`src/spine.ts`). A `Scene` ties a dated event to a district,
hours, a crowd position and a herald's cries. An `Appearance` puts one person at one anchor for
certain hours of that event and overrides their routine, which is how historical figures, whose
routine is otherwise "offstage", come to be standing in the Forum. Both are looked up against
the room's own timeline, so an event that a private world has cancelled is not staged. The
crowd itself is drawn by the renderer from the scene's numbers; the simulation does not track it.

**The shared city** is one `roma_aeterna` room that everyone joins. Nobody owns it and it has
no time controls. Its clock is written to storage every thirty seconds; on start the server
adds the real time that has passed, so the calendar has moved on while it was down. A
character (`Character` in `public.ts`) is created once from validated choices
(`packages/content/src/characters.ts`, shared with the client's form) and kept by the browser's
secret key: purse, inventory, place in the city, block list, strikes. Other players only ever
see a session id and, in reports and block lists, a separate public id, never the key. People
of the city remember a character under `pub:<key>`, apart from any private Rome.

**What one player can do to another is a short list by construction:** speak within twelve
metres, gesture, and give coins or food. There is no command that takes, moves, binds or
harms. Speech goes through `moderation.ts` (a word and contact-detail filter) and then
`Minds.moderate` (the fast model, structured verdict, four-second limit, fail-open); refusals
are counted on the character. `canSee` is the single place that decides whether one player
exists for another: a block in either direction removes them from `state.players`, from
speech delivery and from gifts. Reports store the recent speech heard near the reporter,
including lines that were refused. Records go to PostgreSQL (`WorldsRecord`) or to files under
`.worlds-data/public/` (`records.ts`).
