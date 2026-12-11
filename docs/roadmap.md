# APOLLO WORLDS — Roadmap

## Milestones

| | Scope | Status |
|---|---|---|
| **M1** | Walkable Forum, day/night on Roman seasonal hours, 5 talking NPCs, private mode | **Done** |
| **M2** | Subura street and Tiber docks joined to the Forum by road, 30 NPCs with routines and persistent per-player memory, Historian's Notes for everything, Guide, language toggle, soundscapes | **Done** |
| **M3** | Private-mode controls: start date and role, skip to next event, branching saves with rewind and comparison, Witness / Live / Diverge / Study | **Done** |
| **M4** | Public mode (*Roma Aeterna*): one shared city on its own calendar, character creation, speech and emotes between players, work-and-buy economy, staged spine events with Augustus, Livia, Ovid and Livy, block / report / newcomer protection / moderation | **Done** |

## Specified but not yet built (stubbed or absent after M4)

World
- The districts are joined at their roads, not by continuous streets: walking out along the
  Argiletum or the Vicus Tuscus places you where that road comes out. The streets between
  (and the Velabrum, Forum Boarium and Porta Trigemina on the way to the docks) are not modelled.
- Sound is synthesised in the browser (filtered noise and tones) as a placeholder for recorded
  ambience. Named people have no voices; positional audio covers workshops, fountains, the
  mill, the tavern and the river, not speech.
- Simulated crowds. Passers-by, and the crowd at a staged event, are renderer scenery only.
- The Emporium is one stretch of quay; the Subura is one street, a cross street and a small square.
- Interiors. All buildings are solid; none can be entered.
- Weather and seasons beyond day length.

People
- Historical figures: Augustus, Livia, Ovid and Livy appear only during the four staged events
  of 2 BC, and are offstage otherwise. There is no salutatio, no senators, no Julia, Gaius or
  Lucius, and no encounter outside those events. In the shared city Augustus and Livia cannot
  be addressed by ordinary people (attendants bar the way); since no player can yet hold
  equestrian rank there, that is everyone. In a private Rome anyone may speak to them.
- NPC-to-NPC conversation. People near you say things aloud (overheard lines, fast model), but
  they do not yet talk to each other or pass news between themselves.
- NPC actions with consequences (the reply's `action` and `mood` are displayed, not simulated).
  Buying and hiring are done with buttons beside the conversation, not by what is said: a seller
  knows today's price and will name it, but haggling does not change it.
- Memory is keyed by an anonymous browser key, not an account. Clearing site data makes you a stranger.
- The Guide appears behind you when called from anywhere (a private-world comfort setting). The
  simulation core also supports the stricter rule (ask him face to face) for the public mode.
- Greek or Latin *input* from the player is accepted as text but there is no speech input.

Private mode (Roma Mea)
- **Other years are thin.** Any date from 31 BC to AD 14 can be chosen and people know the right
  news for it, but the city is built for 2 BC and so is the cast. Outside 2 BC the buildings are
  not changed (the Forum of Augustus stands in 31 BC), and each person is told to adjust their age
  and circumstances, or to speak as a predecessor: that is invention, and the world says so.
- **Events are staged simply.** Four events of 2 BC have a crowd, a herald and the historical
  figures in place (see Spine events below). The other twenty-one dated events from Actium to
  AD 14 are still only heard about.
- **Diverge changes what people know, and whether an event is staged, but little else.** A
  change to history rewrites the list of events that people speak of as fact; a cancelled event
  loses its crowd and herald. It does not add people or buildings. Julia does not appear; a
  condemned man is not seen led away.
- **Changes in your own words need the language model.** Without credentials only the four
  prepared changes work. Projections from the model are validated for date and length but not
  fact-checked: they are labelled as reasoned guesses.
- **Witness and Live differ only in memory** (a witness is not remembered) until NPC actions
  have consequences. Study adds the guide, self-naming buildings and fuller explanations.
- Playing a historical figure: a role in your own words is accepted ("Livia", "a senator"), and
  people react to how you present yourself, but there are no scenes or powers written for it.
- The scribe at the gate is a framing on the setup page, not an in-world scene.
- Perspective switching (the same scene through another character's eyes).
- Scale (zooming out to a map of the empire).
- Authoring (adding your own characters, places or events).
- Invited companions (the room allows 8 seats; there is no invite flow) and persistent AI companions.
- Pain/injury limits: there is no injury in the simulation to limit.
- Sharing a world as a read-only replay, or importing a private character into the public world.
- Slow motion below real time. The speeds are pause, real time, ×30, ×120 and ×600.
- A new Rome clears what people remember of you (your saved moments keep their own copies).
  Worlds are not yet separate named things: one player has one tree of saved moments.

Public mode (Roma Aeterna)
- **One room, sixty seats.** The shared city is a single Colyseus room. A sixty-first player
  would start a second copy with its own clock. The spec's one continuous world for thousands
  needs district rooms, shared presence (Redis) and simulation level-of-detail. Not built.
- **The calendar.** One game day passes in 48 real minutes (×30), so 2 BC takes about twelve
  real days and the Season to AD 14 about six months; then it begins again. The spec's pace for
  a Season is not stated; this is a placeholder (`WORLDS_PUBLIC_TIMESCALE`). The clock is saved
  and catches up after a restart, but nothing is simulated while the server is down, and
  characters do not age. Years other than 2 BC are as thin as in the private mode.
- **Economy.** Three casual jobs, four foods, and bread that is dearer in weeks when the grain
  barges are "late" (a fixed pseudo-random pattern, not a supply chain). Hunger is shown but has
  no effect. No property, rent, businesses, credit and debt, inheritance, guild rules, wages
  that vary, or goods other than food. Giving coins or food to another player is the only
  exchange between players; there is no bargaining or contract.
- **Character.** Origin, legal status, trade, means, family and tunic colour. Trade and family
  are told to the people you speak to but have no mechanical effect, and the figure on screen
  differs only in colour. One character per browser. No aging, children, marriage or death.
- **Reputation.** People remember what you said to them, per person. They do not gossip about
  you to each other, and nothing records deeds or debts.
- **Politics, law, patronage, guilds, elections, courts, crime, combat, the arena, racing
  factions as clubs, festivals on the real calendar, theatre, travel to other cities:** none.
- **Elite roles** by earning or seasonal application: none. Everyone is an ordinary free person.
- **Player council** and published seasonal rules: none.

Spine events (both modes)
- Staged: Pater Patriae (5 February), the dedication of Mars Ultor (12 May), the naumachia
  (13 May; only the crowd going over the river, since the basin lay outside the modelled
  districts), the banishment of Julia (10 October; a crowd outside the closed Senate house).
- A staged event is a standing crowd (scenery), a herald's cries shown as captions, and the
  historical figures placed for certain hours. There is no procession, sacrifice, speech, games
  in the Circus or animation of any kind. Each has a Historian's Note saying what is recorded
  and what is staging.
- Players cannot affect them in the shared city (there is no mechanism by which they could; the
  rule is enforced by absence). In a private Rome in Diverge mode a cancelled event is not staged.

Safety
- Built: instant Exit (button, `/exit`, and "Leave now" in the Safety panel) in both modes;
  content-intensity setting, changeable at any time; hard rules in every NPC prompt (no sexual
  content, no glorified violence, honest depiction of slavery, conversation ends on abuse);
  player text isolated from instructions; rate limits. In the shared city: an 18+ declaration
  and rules of conduct that must be accepted on every entry; no character can be enslaved, and
  the only things one player can do to another are speak, gesture, and give coins or food;
  speech between players passes a word and contact-detail filter and then a language-model
  check, with refusals counted and three leading to a ten-minute mute; block, which removes
  each player from the other's sight and hearing and persists; report, which stores what was
  said nearby in the last ten minutes, blocks, and can leave in the same click; personal space
  (people within arm's reach fade from view); and a protected first half hour of play.
- **Age verification is a checkbox.** Real verification, and the separate all-ages server with
  content filters, are not built.
- **Nobody reads reports yet.** They are written to storage (`WorldsRecord`, or
  `.worlds-data/public/reports/`) and logged. There is no moderator view, no appeal, and no ban:
  the strongest automatic sanction is the temporary mute. A blocked player is not told; a muted
  one is.
- **Moderation depends on the language model.** Without Claude API credentials only the word
  and contact filter runs. With them, a slow or failed check lets the line through rather than
  holding conversation up. The model check has not been exercised in the build environment.
- **Newcomer protection is thin because there is little to protect from.** With no theft,
  combat or collision, protection today means personal space is always on and muted players are
  hidden. It will need real rules once players can affect each other more.
- Identity is an anonymous browser key. A blocked or muted person can return as someone new by
  clearing site data; real accounts are the fix.

Platform
- Authentication and linking to APOLLO accounts. Saves and memory hang on an anonymous browser key.
- PostgreSQL holds NPC memory when it is available (Prisma model `WorldsNpcMemory`); otherwise a
  local JSON file is used. The migration was written by hand and has not been run against a live
  database in the build environment: `npm run db:deploy` is the first real test of it. The same
  goes for saved moments (`WorldsSave`), which fall back to one JSON file per player, and for the
  shared city's characters, reports and clock (`WorldsRecord`), which fall back to files under
  `.worlds-data/public/`.
- Redis: not used. It is the first thing needed to run more than one server process.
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
- **All ordinary people** (all 30) are invented. Their names, trades, prices and circumstances are typical for their status, not attested individuals. Prices (bread about 2 asses) are extrapolated from Pompeian and literary evidence a few decades later.
- **Booksellers on the Argiletum** are attested by Martial, about ninety years later. Placing one there in 2 BC is an extrapolation.
- **Graffiti** texts are adapted from Pompeii and Herculaneum (buried AD 79). Nothing comparable survives from the Subura itself.
- **Racing factions**: Reds and Whites are thought to be the oldest; when Greens and Blues became prominent is debated. People here mention factions sparingly.
- **Thermopolium / popina**: the counter with sunken jars is drawn from Pompeii, Herculaneum and Ostia. "Thermopolium" is a rare literary word; Romans more likely said *popina* or *caupona*.
- **Insula height**: Augustus limited street-front height to 70 Roman feet (Strabo); the date of the rule within his reign is not known. Blocks are drawn at 4 to 6 storeys.
- **Porticus Aemilia**: the great vaulted building behind the Emporium is traditionally the Porticus Aemilia (193 / 174 BC); some scholars identify it as the *Navalia*, ship sheds. It is drawn as a warehouse and the note says so.
- **Quay and cranes**: the Augustan quay is reconstructed from later (mainly Trajanic) remains. Treadwheel cranes are known from Vitruvius and reliefs; their use at this quay is an inference.
- **River shipping**: seagoing grain ships unloaded at Puteoli or the Tiber mouth; cargo came up to Rome in towed barges. One small coastal ship is shown at the quay, which is plausible but not attested for this stretch.
- **Grain dole**: Augustus fixed the number of recipients at about 200,000 in 2 BC (*Res Gestae* 15, Dio); the month is unknown, so people speak of a recount "this year".
- **Ovid's *Ars Amatoria***: books 1–2 are usually dated to about 2 BC–AD 1 from internal references. The bookseller treats it as new; that is a scholarly inference.
- **Languages on the docks** (Greek, Aramaic, Punic, Egyptian speakers) are typical of the trade; the individuals are invented. Only Latin and Greek are rendered in the original; other speakers use Latin or Greek with the visitor.
- **The wider timeline** (Actium to the death of Augustus) carries a certainty grade for each date. Attested to the day: Actium, the fall of Alexandria, the triple triumph, the name Augustus, the deaths of Virgil and Horace, the Secular Games, the Ara Pacis, the deaths of Lucius and Gaius Caesar, the adoption and triumph of Tiberius, the death of Augustus. Year or season only, with a placeholder day: the deaths of Marcellus, Agrippa and Drusus, Tiberius's withdrawal to Rhodes, Gaius Caesar's coming of age and departure for the East, the founding of the vigiles, Ovid's exile, the Varian disaster. The return of the standards on 12 May 20 BC is the usual but debated date.
- **Prepared changes to history** are invention by definition. Each states what it rests on: for example, that Segestes did warn Varus (Tacitus, Velleius), and that Augustus's own adultery law makes a quiet outcome for Julia the least likely part of that scenario.
- **Historical figures' words are invented.** Their characters follow Suetonius, Dio, Tacitus, Seneca and Ovid's own poems; one line of Augustus (his reply on being named Pater Patriae) paraphrases Suetonius. Ages in 2 BC: Augustus 60 and Livia 56 are secure; Ovid 41 is secure; Livy's birth is 64 or 59 BC (Jerome), so "57" is one of two possibilities. That Livy was consulted on the inscriptions in the Forum of Augustus is a modern conjecture, given to him here as a remark.
- **Who was where.** That Augustus performed the dedication of Mars Ultor in person, that Livia watched, and that Ovid and Livy were in the crowd at any of these events is staging: plausible, not recorded (Ovid says he joined the acclamation as an equestrian, *Fasti* 2.128, which is the nearest thing to a record). At Julia's banishment Augustus is kept offstage because Suetonius says he stayed away.
- **Heralds' cries** are invented in period form. "Favete linguis" is the attested call for ritual silence; the rest is composed.
- **Prices and wages.** A loaf at 2 asses and wine at 1 as follow Pompeian graffiti of the first century AD; a denarius for a full day's labour is a common modern estimate resting partly on provincial evidence. The three jobs and their pay are invented to fit. When bread is dear and by how much is generated, not recorded; that late grain ships raised prices and tempers is well attested.
- **Character creation limits.** Native Egyptians being all but barred from Roman citizenship is well attested for the early Empire; a freeborn Egyptian citizen in 2 BC is therefore refused. Other provincial origins are allowed citizenship, which was real but rare: the form does not model how rare.
- **Freed slaves as citizens.** A slave formally freed by a citizen owner became a citizen. Informal manumission gave a weaker status, regulated by the *lex Junia*, whose date (17 BC or AD 19) is disputed. Player freedpeople are all treated as formally freed.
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
5. **Sound.** Replace the synthesised soundscape (`apps/worlds-web/src/lib/audio.ts`) with
   recorded ambience and voiced lines. The district data already says which bed plays where and
   where each positional source stands (`dressing.sound`).
6. **Scale.** Put Redis behind Colyseus presence for
   multiple server processes, and shard public districts into rooms.

## What would come next

In rough order of value against the specs: real accounts and a moderator view for reports;
district rooms with Redis so the shared city is not capped at sixty; player-run stalls (the
first real supply and demand); NPCs passing news and reputation between themselves; the
remaining twenty-one events staged; interiors; then the renderer upgrade above.
