import { readFileSync } from "node:fs";
import path from "node:path";
import { BRAND, OFFICIAL_USERNAME } from "@apollo/config";
import { ELO, contestWindow, eloUpdate, finalizeContest, monthKey, monthLabel, pairKey, prisma, publishPrompt, recordMatch } from "../src";

/**
 * Example content for Prompt Premieres.
 *
 *   npm run db:seed:worlds     adds the official Rome prompt, demo accounts and 20 example prompts
 *   npm run db:unseed:worlds   removes every demo account and example prompt again
 *
 * It also adds a finished Monthly Premiere for last month, an open one for this month, and
 * a few hundred Versus judgements from the demo readers, so the Hall of Fame and the Versus
 * Ranking chart are not empty. Demo readers also ask to enter the example worlds (Most Wanted).
 *
 * Everything removable is marked: example prompts have isSeed = true, demo accounts have
 * isDemo = true (the site labels them "Demo account") and use
 * the @seed.apollo.local email domain, and example Premieres have ids starting "seed-contest-". The official @apollo account and its Rome prompt are
 * real launch content and are kept by unseed.
 */
export const SEED_DOMAIN = "seed.apollo.local";

const creators = [
  { username: "marisol", displayName: "Marisol Vega", bio: "Cities at night. Mostly the 20th century, mostly too warm." },
  { username: "okafor", displayName: "T. Okafor", bio: "Hard sci-fi habitats. If the air recycler isn't specified, I'm not moving in." },
  { username: "wren", displayName: "Wren Ashdown", bio: "Small quiet worlds, and the occasional haunted one." },
  { username: "hoshi", displayName: "Hoshi Tanabe", bio: "History you can walk through. Edo first, everything else second." },
];
const audience = ["ada", "bruno", "cleo", "dmitri", "esme", "farid", "greta", "hugo", "ines", "jonah"];

type Seed = {
  by: string; title: string; logline: string; genre: "HISTORICAL" | "SCIFI" | "FANTASY" | "PARTY" | "HORROR" | "SPORTS" | "SLICE_OF_LIFE" | "MYSTERY" | "OTHER";
  era: string; place: string; mode: "PUBLIC" | "PRIVATE" | "BOTH"; rating?: "EVERYONE" | "TEEN" | "MATURE"; tags: string[];
  daysAgo: number; likes: number; views: number; remixOf?: string;
  moment: string; place_: string; life: string; senses: string; people: string; rules: string;
};

const body = (s: Seed) => [
  `## The moment\n${s.moment}`, `## The place\n${s.place_}`, `## Daily life\n${s.life}`, `## Sensory details\n${s.senses}`, `## Characters\n${s.people}`, `## Rules of the world\n${s.rules}`,
].join("\n\n");

const seeds: Seed[] = [
  {
    by: "marisol", title: "Miami, Summer of 1985", logline: "Neon, humidity and a city inventing itself overnight. Work the door at a club on Ocean Drive while the whole decade walks past you.",
    genre: "HISTORICAL", era: "1985", place: "Miami Beach, Florida", mode: "BOTH", rating: "TEEN", tags: ["neon", "nightlife", "1980s"], daysAgo: 19, likes: 10, views: 940,
    moment: "July 1985. South Beach is half derelict, half reborn: retirees on porches beside fashion shoots, pastel paint going up over cracked stucco. A TV crew is filming a cop show two streets away and everyone has an opinion about it.",
    place_: "- Ocean Drive from 5th to 15th: Art Deco hotels in various states of rescue\n- The club: one room, a mirrored bar, a sound system too big for it\n- Calle Ocho for coffee at 3am, the causeway at dawn\n- No South Pointe towers, no valet stands. Parking is easy and the beach is empty by day.",
    life: "Nights run 10pm to 5am. Rent is cheap, cash is everywhere, and nobody asks where it came from. Radio is the shared clock: the same twelve songs, all night. Payphones, pagers for the few, no mobile phones.",
    senses: "Wet heat that never lifts. Salt, sunscreen, cigarette smoke, Cuban coffee. Neon buzzing through rain. Bass you feel through the pavement before you hear it.",
    people: "- **Dolores**, 71, has lived in the hotel next door since 1958 and dislikes the noise but likes the company\n- **Rey**, the DJ, plays Italo imports nobody can find\n- **Ms. Aldana**, the owner, who knows exactly who is allowed in",
    rules: "Period-accurate technology, prices and music only. Real events of the summer happen on their dates. Crime exists at the edges but the story is the city, not the cartel.",
  },
  {
    by: "marisol", title: "The Blue Note Hour: Harlem, 1926", logline: "A basement jazz club on a Saturday night during Prohibition. You have a table, a password and until sunrise.",
    genre: "HISTORICAL", era: "1926", place: "Harlem, New York", mode: "PUBLIC", rating: "TEEN", tags: ["jazz", "prohibition", "1920s"], daysAgo: 16, likes: 9, views: 720,
    moment: "October 1926, the height of the Harlem Renaissance. Liquor is illegal and everywhere. The band that plays tonight will be famous in three years; tonight they are just very, very good.",
    place_: "A cellar off 133rd Street, down eleven steps behind an unmarked door. Forty seats, a piano that has been moved by hand, a kitchen serving fried chicken and yams until four.",
    life: "Rent parties upstairs, numbers runners on the corner, church in six hours. Musicians are paid in cash and supper. Poets, porters, schoolteachers and slumming downtown money share the same tables, not always comfortably.",
    senses: "Brass close enough to feel in your teeth. Gin in teacups. Pomade, perfume, coal smoke from the furnace. Low amber light and the scrape of chairs when the dancing starts.",
    people: "- **Miss Odessa Pryor**, who owns the room and the block's respect\n- **Lucius**, a trumpet player with one good suit\n- **A critic** from a downtown paper who does not understand what he is hearing yet",
    rules: "The music is played, never looped: sets differ every night. Segregation and its indignities are real and shown honestly, never played for entertainment. A raid is possible but rare.",
  },
  {
    by: "okafor", title: "Friday Night on Mars", logline: "The first proper party at Hellas Base: 140 people, one pressurised greenhouse, and a punch made from things that were never meant to be punch.",
    genre: "PARTY", era: "2087", place: "Hellas Planitia, Mars", mode: "PUBLIC", tags: ["mars", "party", "low-gravity"], daysAgo: 14, likes: 10, views: 1100,
    moment: "Sol 412 of the settlement. The second supply ship landed intact this morning, which means spare parts, new faces and the first fresh coffee in a year. The commander has declared the evening off.",
    place_: "The big greenhouse: 60 metres of tomato vines and grow lights dimmed to sunset colours, a dance floor cleared between hydroponic racks. Through the dome, a small pale sun going down over the basin rim.",
    life: "Everyone here has two jobs and no days off, so a party is an event. Water is rationed, so the showers were this morning. Gravity is 38% of Earth's: dancing is ambitious and spills fall slowly.",
    senses: "Tomato leaf and warm plastic. Recycled air with a trace of ozone. Music from someone's personal drive, played through the public address speakers. The quiet thump of the airlock every time someone comes in late.",
    people: "- **Commander Ilse Brandt**, attempting to relax\n- **Nnamdi**, the hydroponics lead, guarding his vines from dancers\n- **The six newcomers**, three days out of cryo-sleep and not yet used to walking",
    rules: "Physics is real: low gravity, thin air outside, 20-minute signal delay to Earth. No aliens, no artificial gravity. If the pressure alarm sounds, the party becomes a drill.",
  },
  {
    by: "hoshi", title: "Edo at the Hour of the Dog", logline: "Tokyo before it was Tokyo: one evening in the largest city on Earth, 1805, as the lanterns are lit along the Sumida.",
    genre: "HISTORICAL", era: "1805", place: "Edo (Tokyo), Japan", mode: "BOTH", tags: ["edo", "japan", "city-life"], daysAgo: 13, likes: 9, views: 800,
    moment: "Late summer, Bunka 2. The shogunate has kept the peace for two centuries. A million people live here, half of them samurai with little to do, the rest making the city the most inventive consumer culture in the world.",
    place_: "- Nihonbashi: the bridge every road is measured from, fish market at dawn\n- Ryogoku: fireworks over the river, sumo, sideshows\n- Yoshiwara is beyond the paddies and outside this prompt's walkable area\n- Wooden, low, dense. Fire watchtowers on every block.",
    life: "Time is told by temple bells in twelve unequal hours. Rice is salary; copper mon is pocket money. Eat standing: soba, tempura, nigiri sushi are all street food. Bathhouses are the neighbourhood's living room.",
    senses: "Cicadas, wooden clogs on packed earth, a samisen practised badly next door. Soy and charcoal. Indigo cloth, paper lanterns, and woodblock prints sold like newspapers.",
    people: "- **Okiku**, who runs a soba stall and hears everything\n- **A ronin** tutoring merchants' sons in calligraphy to pay rent\n- **Juzaburo**, a print publisher always one sheet ahead of the censors",
    rules: "Status is law: who bows to whom matters and is simulated. No anachronisms, no ninja theatrics. Fires happen; the neighbourhood brigade responds in period fashion.",
  },
  {
    by: "okafor", title: "Thalassa Deep: The City Under the Ridge", logline: "Forty thousand people live four kilometres down in the Pacific. The surface is a rumour and the sea outside is always night.",
    genre: "SCIFI", era: "2240", place: "Mid-Pacific Ridge, 4,100 m down", mode: "BOTH", tags: ["underwater", "city", "hard-sf"], daysAgo: 12, likes: 8, views: 640,
    moment: "Founding Day, year 96. Three generations have never seen the sun. Tonight the outer lamps will all be switched on at once, the one hour a year the city looks at the ocean.",
    place_: "Seven pressure spheres linked by transit tubes, anchored along a hydrothermal ridge that powers everything. The Promenade has the only large windows. The farms are kelp, shellfish and vat protein.",
    life: "Days follow an artificial 24-hour light cycle. Pressure doors close on a schedule everyone knows by heart. Work is assigned by guild: Hull, Farm, Current, Air. Leaving for the surface takes nine days of decompression and almost nobody does it.",
    senses: "A constant low hum. Air that is slightly too dry, tasting faintly of metal. Blue-white light. Condensation on every cold pipe. Beyond the glass, marine snow falling through the lamps.",
    people: "- **Hull-warden Sefa**, who walks the outer seals every shift\n- **Old Marguerite**, the last resident born on the surface\n- **A Current-guild apprentice** who wants to see weather",
    rules: "Pressure, oxygen and power budgets are real and visible. No sea monsters: the fauna is real deep-sea life. Emergencies are slow, procedural and frightening.",
  },
  {
    by: "hoshi", title: "Paris, the Morning After Austerlitz", logline: "News of the Emperor's greatest victory reaches the capital. Walk the streets as the bells start, and decide what you think of him.",
    genre: "HISTORICAL", era: "December 1805", place: "Paris, France", mode: "BOTH", tags: ["napoleonic", "paris", "empire"], daysAgo: 11, likes: 8, views: 560,
    moment: "The bulletin announcing Austerlitz has just been posted. The Empire is one year old. Half the city is delirious; the other half is counting sons who are with the army.",
    place_: "- Palais-Royal: arcades, cafes, gambling rooms, gossip\n- The Tuileries with the tricolour up\n- Faubourg Saint-Antoine: workshops and long memories of the Revolution\n- No boulevards yet: medieval streets, mud, open gutters, the half-built Arc du Carrousel.",
    life: "Bread price is politics. Newspapers are censored, so cafes are the news. The Revolutionary calendar is in its last weeks. Veterans, emigres who have crept back, and police informers all drink in the same rooms.",
    senses: "Bells from every parish. Woodsmoke, horse dung, roasting chestnuts. Candlelight on wet cobbles. Military bands rehearsing somewhere out of sight.",
    people: "- **Citoyenne Hortense Leroux**, cafe owner, republican, pragmatic\n- **A wounded lieutenant** home from Ulm\n- **Monsieur D.**, who listens for the Ministry of Police",
    rules: "Historical events hold to the record. People speak freely only when they trust you, and trust is earned. Violence is rare and has consequences.",
  },
  {
    by: "wren", title: "The Lighthouse Keeper's Year", logline: "One keeper, one lamp, one small island off the Hebrides in 1911. Nothing happens, beautifully, for twelve months.",
    genre: "SLICE_OF_LIFE", era: "1911", place: "Outer Hebrides, Scotland", mode: "PRIVATE", tags: ["cozy", "solitude", "sea"], daysAgo: 10, likes: 9, views: 610,
    moment: "You arrive on the relief boat in March with a trunk, a logbook and a year's posting. The previous keeper has left a kettle, a cat and a very precise set of notes.",
    place_: "A rock half a mile long. The tower, a cottage, a walled garden that grows kale and little else, a landing that is usable perhaps one day in three.",
    life: "Wind the clockwork every four hours through the night. Trim the wicks, polish the lens, log the weather. The supply boat comes fortnightly if the sea allows, with post, paraffin and newspapers ten days old.",
    senses: "Wind that never fully stops. Paraffin, peat smoke, wet wool. The lens turning overhead, sweeping light across the ceiling. Seals singing on the skerries at dusk.",
    people: "- **Mackerel**, the cat\n- **Mr. Tormod MacAskill**, the boatman, who says little and notices everything\n- **Letters** from whoever you choose to write to",
    rules: "Real time is available: the year can pass in a year. Weather is simulated from period records. There is no plot unless you bring one. The light must never go out.",
  },
  {
    by: "wren", title: "Hollowmere", logline: "A drowned village reappears in the reservoir every drought. This summer the water is lower than anyone remembers, and the church door is open.",
    genre: "HORROR", era: "1976", place: "Northern England", mode: "PRIVATE", rating: "TEEN", tags: ["folk-horror", "slow-burn", "1970s"], daysAgo: 9, likes: 7, views: 480,
    moment: "August 1976, the hottest summer on record. The reservoir has shrunk to cracked mud and the roofs of Hollowmere, flooded in 1935, are standing in the open air again.",
    place_: "A valley, a dam, a new village on the hill built for the people who were moved. Below, the old one: a street, a bridge, a church without a roof, all coated in grey silt.",
    life: "Hosepipe ban, standpipes in the street, the pub full by six. Day-trippers come to gawp at the ruins. The oldest residents do not go down there and do not say why.",
    senses: "Heat haze. The smell of drying mud and something older under it. Grasshoppers, then no grasshoppers. A bell that cannot be ringing, because it was taken out in 1934.",
    people: "- **Enid Sowerby**, 80, born in the old village\n- **The water board engineer**, who has noticed the level is still falling with the sluices shut\n- **Whoever you see** at the far end of the old street at dusk",
    rules: "Dread, not gore. Nothing is explained outright. The village is safe by daylight. The rating is Teen: no graphic violence, ever.",
  },
  {
    by: "okafor", title: "Ring Station Kestrel: Shift Change", logline: "A working day on a rotating station at Saturn, told from the cargo docks. The view is spectacular and nobody has time to look at it.",
    genre: "SCIFI", era: "2190", place: "Saturn orbit", mode: "PUBLIC", tags: ["space-station", "working-class", "hard-sf"], daysAgo: 8, likes: 7, views: 430,
    moment: "06:00 station time. A helium-3 tanker is four hours late and the dock crews of two shifts are both on the floor, arguing about whose problem it is.",
    place_: "A wheel 900 metres across, spinning for 0.8 g at the rim. Docks at the hub in free fall; canteens, bunks and a single park ring at the rim. Saturn fills the hub windows.",
    life: "Twelve-hour shifts, union rules, canteen noodles. Pay is good, there is nowhere to spend it. Everyone has a side trade: repairs, haircuts, a still.",
    senses: "Machine oil, coffee, cold metal. The lurch in your inner ear when you ride the spoke lift. Radio chatter in six languages. Ring-light, gold and banded, moving slowly across the floor.",
    people: "- **Dockmaster Adaeze Obi**, twenty years in, unflappable\n- **Pim**, a new loader on a first contract\n- **The tanker's pilot**, audibly exhausted on the radio",
    rules: "Orbital mechanics and spin gravity are real. No faster-than-light anything. Accidents come from fatigue and shortcuts, and the simulation lets you see them coming.",
  },
  {
    by: "hoshi", title: "The Night Market at Samarkand", logline: "A caravan city on the Silk Road in 1404, the week Timur's court receives the ambassadors of Castile.",
    genre: "HISTORICAL", era: "1404", place: "Samarkand", mode: "PUBLIC", tags: ["silk-road", "market", "medieval"], daysAgo: 8, likes: 7, views: 390,
    moment: "Autumn 1404. The conqueror is old and planning one more campaign. Envoys from Spain, China and Egypt are all in the city at once, and the bazaars have never been richer.",
    place_: "The Registan as an open market square, not yet the tiled monument it will become. The Bibi-Khanym mosque newly finished and already cracking. Gardens and pavilions outside the walls where the court feasts.",
    life: "Trade runs on credit, reputation and a dozen currencies. Persian is the language of culture, Chagatai Turkic of power. Caravans arrive dusty and leave heavier.",
    senses: "Melons, mutton fat, saffron. Dyed silk hanging in the lamplight. Camel bells. Calls to prayer layered over haggling.",
    people: "- **Ruy Gonzalez de Clavijo**, the Castilian ambassador, taking notes on everything\n- **Shirin**, a paper-maker's daughter who keeps the accounts\n- **A Chinese envoy** being kept waiting on purpose",
    rules: "Based on Clavijo's account and current scholarship. Timur's violence is part of the world's background and is not glorified. You are a visitor: the court is seen, rarely entered.",
  },
  {
    by: "wren", title: "The Tuesday Bakery", logline: "You have inherited a small bakery in a rainy seaside town. Open at six, sell out by noon, learn everyone's order.",
    genre: "SLICE_OF_LIFE", era: "Present day", place: "A town on the Brittany coast", mode: "BOTH", tags: ["cozy", "baking", "community"], daysAgo: 7, likes: 9, views: 700,
    moment: "The first Tuesday of October. The summer visitors have gone, the regulars are back, and the oven your aunt left you has opinions about temperature.",
    place_: "A shop the width of one window on a sloping street. Flour store, wood-fired oven, a counter with a brass bell. The harbour is two minutes downhill.",
    life: "Up at four. Dough has been proving overnight. The fishing boats come in at seven and their crews want something hot. School run at half eight, pensioners at ten, quiet by one.",
    senses: "Yeast, butter, woodsmoke. Rain on the awning. The crackle of crust cooling on the racks. Gulls arguing over the bins.",
    people: "- **Madame Le Goff**, one baguette, not too dark, every day since 1987\n- **Yann**, 9, sent with exact change and a note\n- **Corentin**, the fishmonger opposite, who trades mackerel for croissants",
    rules: "Baking is simulated properly: hydration, proof times and oven heat matter. There is no failure state, only better bread. Nothing bad happens here.",
  },
  {
    by: "marisol", title: "Studio Lights: A Game Show Taping, 1974", logline: "You are a contestant on a colour TV quiz show at the height of the format. The host is charming, the buzzer is sticky and the prize is a fondue set.",
    genre: "PARTY", era: "1974", place: "Burbank, California", mode: "PUBLIC", tags: ["game-show", "1970s", "multiplayer"], daysAgo: 6, likes: 6, views: 350,
    moment: "A Thursday afternoon double taping. The audience has been warmed up, the applause sign works, and the producer needs two episodes in the can by six.",
    place_: "Stage 4: orange shag carpet, a flashing scoreboard with real bulbs, three contestant podiums, a curtain concealing A Brand New Car.",
    life: "Rehearse your walk-on. Makeup, then a legal briefing about not looking at the cue cards. Each game is three rounds and a bonus. Other participants are fellow contestants or the studio audience.",
    senses: "Hot lights, hairspray, the band's brass stings. Floor managers counting down on their fingers. The thunk of a mechanical scoreboard.",
    people: "- **Chip Marlowe**, the host, never without a long thin microphone\n- **Doreen** in the booth, who really runs the show\n- **The returning champion**, eleven wins and visibly tired",
    rules: "Questions are 1974 general knowledge, fairly judged. The show must run to time. Hamming it up for the cameras is rewarded.",
  },
  {
    by: "wren", title: "The Glasswright's Guild of Vael", logline: "A canal city where weather is blown from glass and sold by the bottle. You are a first-year apprentice with a cracked pipe and a debt.",
    genre: "FANTASY", era: "The Ninth Tide", place: "Vael, the Lantern City", mode: "BOTH", tags: ["low-fantasy", "craft", "city"], daysAgo: 6, likes: 8, views: 520,
    moment: "The week before Lantern Night, when every guild floats its best work down the Grand Canal. Orders are stacked to the rafters and the masters are short-tempered.",
    place_: "A city of bridges and furnaces. The Glasswrights' Quarter glows at night. Bottled mornings are stacked in shop windows; a bottled storm costs a year's wages and must be kept in lead.",
    life: "Apprentices sweep, stoke and gather sand at low tide. You may blow glass only after the evening bell. Guild law is strict: selling unlicensed weather is the one unforgivable crime.",
    senses: "Furnace roar, hot sand, river mud. Bottles that hum faintly. Light bent into colours that do not have names yet.",
    people: "- **Master Ilvane Roake**, your teacher, who has not made a storm since the accident\n- **Tamsin**, a rival apprentice and probably a friend\n- **The Tide Assessor**, who inspects every bottle",
    rules: "Magic is a craft with costs and tolerances, never a shortcut. No chosen ones. The city has politics but no war.",
  },
  {
    by: "okafor", title: "Cup Final Day, Wembley 1966", logline: "Ninety thousand people, one afternoon in July. Stand on the terraces for the World Cup final and find out how it felt before anyone knew the score.",
    genre: "SPORTS", era: "30 July 1966", place: "London, England", mode: "PUBLIC", tags: ["football", "1960s", "crowd"], daysAgo: 5, likes: 7, views: 410,
    moment: "Kick-off is at three. It rained this morning and the pitch is heavy. Nobody around you has ever seen England in a final, and most of them queued overnight.",
    place_: "The old Wembley: twin towers, standing terraces, a greyhound track round the pitch. Olympic Way packed with rosette sellers and unofficial programmes.",
    life: "Tube to Wembley Park, a pie, a bottle of light ale. No replica shirts: suits, ties, rattles and rosettes. The match is experienced from one place in the crowd, with no replays.",
    senses: "Wet wool, tobacco, Bovril. A roar that arrives a half-second after the thing that caused it. A transistor radio two rows down giving a commentary you can barely hear.",
    people: "- **Arthur**, a bus driver next to you who has every statistic\n- **Two West German supporters** being treated with careful politeness\n- **A boy on his father's shoulders** who will tell this story for sixty years",
    rules: "The match plays out as it did, minute for minute. You cannot affect it. The point is the crowd.",
  },
  {
    by: "hoshi", title: "The Last Train from Kisaragi", logline: "A locked-compartment mystery on a snowbound sleeper train in 1934 Japan. One passenger is missing, and so is the stationmaster's ledger.",
    genre: "MYSTERY", era: "February 1934", place: "Tohoku Main Line, Japan", mode: "BOTH", rating: "TEEN", tags: ["whodunit", "train", "snow"], daysAgo: 5, likes: 8, views: 450,
    moment: "The night express has stopped between stations: an avalanche ahead, the telegraph down. Dawn is seven hours away and the conductor has just found compartment four empty and bolted from inside.",
    place_: "Seven carriages: third-class benches, a dining car, two sleepers, a mail van. Outside, snow to the window sills and a signal box with a lit lamp and nobody in it.",
    life: "Everyone aboard has a ticket, a reason to travel and something they would rather not discuss. The dining car is serving until the coal runs low. The conductor has authority; you only have curiosity.",
    senses: "Steam heat and cold glass. Coal smoke, green tea, wet overcoats. The tick of cooling metal. Absolute silence when you step down onto the snow.",
    people: "- **Conductor Hayashi**, by the book and frightened\n- **Mrs. Kuroda**, a widow travelling with too little luggage\n- **A medical student** with a very good memory",
    rules: "A fair mystery: every clue needed is findable, and the solution is fixed at the start of each session and differs between sessions. Any crime is off-page.",
  },
  {
    by: "marisol", title: "Carnival, Port of Spain, 1956", logline: "Two days when the whole island is in the road. Play mas, follow the steelband, and be home sometime on Wednesday.",
    genre: "PARTY", era: "1956", place: "Port of Spain, Trinidad", mode: "PUBLIC", tags: ["carnival", "music", "caribbean"], daysAgo: 4, likes: 7, views: 330,
    moment: "J'ouvert morning, 4am Monday. The year a young calypsonian called Sparrow will win the crown with a song about the Americans leaving. Steelbands are finally respectable enough to be on the main stage.",
    place_: "From the yards of Laventille down Frederick Street to the Queen's Park Savannah. Mas camps with half-finished costumes. Every veranda is a viewing stand.",
    life: "Bands have spent the year sewing and tuning. The route is long, the sun is fierce, rum is cheap. Rivalries between steelbands are real but tonight are fought with arrangement and volume.",
    senses: "Oil-drum pans ringing off the buildings. Mud and paint at J'ouvert, sequins by Tuesday. Corn soup, doubles, sweat, dust. A bass line you can hear four streets away.",
    people: "- **Miss Ivy**, who runs a mas camp from her front room\n- **Clive**, a tenor pan player with a new tune\n- **A colonial official** watching from a balcony, uneasy",
    rules: "The music and the winners follow the record of 1956. Colonial-era prejudice is depicted as it was and never endorsed. Everyone in the road is welcome.",
  },
  {
    by: "wren", title: "The Understudy", logline: "A haunted provincial theatre, the last week of a failing run. Every night after curtain, someone rehearses on the empty stage.",
    genre: "MYSTERY", era: "1953", place: "A seaside town, England", mode: "PRIVATE", rating: "TEEN", tags: ["theatre", "ghost-story", "backstage"], daysAgo: 3, likes: 6, views: 260,
    moment: "November, off season. The company is doing a drawing-room thriller to forty people a night. You have been hired as assistant stage manager, which means you lock up.",
    place_: "The Alhambra: 600 seats, peeling gilt, a fly tower full of pre-war scenery. Dressing rooms on three floors. A prop room nobody has catalogued since 1931.",
    life: "Call at six, curtain at half seven, notes after. Digs are a boarding house with rules. The actors are kind, superstitious and one bad review from unemployment.",
    senses: "Dust burning on the footlights. Greasepaint, damp velvet, gas fire. The ghost light, a single bulb on a stand. Footsteps above you in the flies.",
    people: "- **Dame Verity Calloway**, the lead, who has played this theatre before\n- **Bernard**, the stage door keeper since 1919\n- **The understudy**, listed in a 1931 programme and no other",
    rules: "Quiet and melancholy rather than frightening. The mystery can be solved from the theatre's own paperwork. Nobody is harmed.",
  },
  {
    by: "okafor", title: "Generation Ship Meridian: Harvest Festival", logline: "Deck nine is a wheat field under an artificial sky. Once a year the whole ship comes to cut it, and to argue about where they are going.",
    genre: "SCIFI", era: "Year 212 of the voyage", place: "Interstellar space", mode: "PUBLIC", tags: ["generation-ship", "festival", "community"], daysAgo: 3, likes: 6, views: 280,
    moment: "Harvest week. This year it coincides with the Turnover vote: whether to begin deceleration on schedule or continue to a farther, better star none of the living will see.",
    place_: "A cylinder eleven kilometres long. Deck nine: twelve hectares of wheat curving gently upward at both ends, a sun-line overhead. Villages built from the original cargo containers.",
    life: "Everyone works the harvest regardless of trade. Evenings are long tables, cider and debates. Six thousand people, all distantly related, all with a view.",
    senses: "Chaff in warm air. A sky that is visibly a ceiling. Hand scythes, because the founders thought it mattered. Fiddles.",
    people: "- **Speaker Oyelaran**, who must chair the vote and may not vote\n- **Grandmother Lise**, who remembers the last Turnover\n- **The Navigators**, three people who actually understand the numbers",
    rules: "No faster-than-light travel or contact with Earth. The vote's outcome depends on the people present. Hard limits on energy and mass are respected.",
  },
  {
    by: "wren", title: "Miami, Summer of 1985: The Morning Shift", logline: "The same street as the club, eight hours later. You run the breakfast counter where the night people and the day people overlap.",
    genre: "SLICE_OF_LIFE", era: "1985", place: "Miami Beach, Florida", mode: "BOTH", tags: ["1980s", "diner", "cozy"], daysAgo: 2, likes: 5, views: 190, remixOf: "Miami, Summer of 1985",
    moment: "6am, July 1985. The clubs have just emptied. The retirees from the porch hotels are arriving for their eggs as the DJs arrive for theirs.",
    place_: "A lunch counter on a corner of Ocean Drive: fourteen stools, a flat-top grill, a jukebox that plays a song behind whatever you select. Same block and same neighbours as the original prompt.",
    life: "Coffee first, always. Two eggs any style, Cuban toast, cafe con leche. The regulars do not overlap by choice and have learned to tolerate each other.",
    senses: "Bacon, bleach, sea air through the propped door. Sunrise coming in flat and pink across the counter. Sequins next to cardigans.",
    people: "- **Dolores**, 71, from the original, here every morning at 6:10\n- **Rey**, the DJ, asleep on stool nine\n- **Hector**, the grill cook, who has seen everything and comments on nothing",
    rules: "Shares the original's period accuracy. Nothing dramatic happens. The pleasure is in remembering orders and overhearing.",
  },
  {
    by: "hoshi", title: "Edo at the Hour of the Dog: Fire Watch", logline: "The same evening in 1805, seen from the watchtower. You are a neighbourhood fireman, and the wind has just changed.",
    genre: "HISTORICAL", era: "1805", place: "Edo (Tokyo), Japan", mode: "PUBLIC", rating: "TEEN", tags: ["edo", "japan", "firefighters"], daysAgo: 1, likes: 4, views: 120, remixOf: "Edo at the Hour of the Dog",
    moment: "The same late-summer night as the original. A cooking fire three blocks east has caught a paper screen. The bell is ringing the pattern that means close and spreading.",
    place_: "A ladder-tower above Nihonbashi's tiled and shingled roofs. Below, your brigade's standard, hooks, and hand pumps that will not be enough.",
    life: "Edo firemen do not put fires out; they pull buildings down ahead of them. Brigades compete to plant their standard on the roof at the fire's edge. It is dangerous, proud, tattooed work.",
    senses: "Sparks on a dry wind. Bells answering bells across the city. Wet cotton coats steaming. Roof tiles sliding.",
    people: "- **Kashira Genji**, the brigade chief\n- **The standard-bearer**, 19, on his first big fire\n- **Okiku**, from the original, carrying her stall's takings to the bridge",
    rules: "Period firefighting methods only. The fire's spread is simulated from wind and street layout. Danger is real but the depiction is never gratuitous.",
  },
];

const COMMENTS = [
  "This is the one I'd actually move into.", "The sensory section did it for me. I can smell this place.", "Finally a prompt where the rules are as interesting as the setting.",
  "I would last about four minutes here and I want to try anyway.", "The characters feel like people with somewhere to be.", "Saving this. The level of detail is exactly right.",
  "More worlds where nothing terrible happens, please.", "I didn't know I wanted this until now.",
];

const days = (n: number) => new Date(Date.now() - n * 86400_000 - 3600_000);

/** Demo accounts are marked so the site can label them and `db:unseed` can find them. The official account is not one. */
async function user(email: string, username: string, displayName: string, bio = "") {
  const isDemo = email.endsWith(`@${SEED_DOMAIN}`);
  const existing = await prisma.profile.findUnique({ where: { username } });
  if (existing) {
    if (isDemo) await prisma.user.updateMany({ where: { id: existing.userId, isDemo: false }, data: { isDemo: true } });
    return existing.userId;
  }
  return (await prisma.user.create({ data: { email, name: displayName, emailVerified: new Date(), isDemo, accessAt: new Date(), profile: { create: { username, displayName, bio } } } })).id;
}

async function seed() {
  // The official account and the Rome World Bible, republished verbatim as the first featured prompt.
  const official = await user("apollo@apollo.local", OFFICIAL_USERNAME, BRAND.short, `The official ${BRAND.short} account.`);
  const bible = readFileSync(path.resolve(__dirname, "../../../docs/world-bible.md"), "utf8").replace(/^#\s.*\n+/, "");
  const romeTitle = "Rome, 2 BC: The World Bible";
  let rome = await prisma.simPrompt.findFirst({ where: { creatorId: official, title: romeTitle } });
  if (!rome) {
    rome = await publishPrompt(prisma, {
      creatorId: official, title: romeTitle, featured: true, publishedAt: days(21),
      logline: "The city of Augustus at its height, specified as a fully simulated, historically exact world: a million people, painted marble, no Colosseum yet. The blueprint that started APOLLO WORLDS.",
      body: bible, genre: "HISTORICAL", tags: ["rome", "augustus", "world-bible", "ancient"], era: "2 BC", place: "Rome", mode: "BOTH", rating: "TEEN",
    });
    console.log(`Published the official prompt: ${romeTitle}`);
  }

  const ids = new Map<string, string>();
  for (const c of creators) ids.set(c.username, await user(`${c.username}@${SEED_DOMAIN}`, c.username, c.displayName, c.bio));
  const fans: string[] = [];
  for (const a of audience) fans.push(await user(`${a}@${SEED_DOMAIN}`, a, a.charAt(0).toUpperCase() + a.slice(1)));
  const everyone = [...fans, ...ids.values()];

  let made = 0;
  const byTitle = new Map<string, string>();
  for (const [n, s] of seeds.entries()) {
    const creatorId = ids.get(s.by)!;
    const existing = await prisma.simPrompt.findFirst({ where: { creatorId, title: s.title, isSeed: true } });
    if (existing) { byTitle.set(s.title, existing.id); continue; }
    const prompt = await publishPrompt(prisma, {
      creatorId, title: s.title, logline: s.logline, body: body(s), genre: s.genre, tags: s.tags, era: s.era, place: s.place, mode: s.mode,
      rating: s.rating ?? "EVERYONE", parentId: s.remixOf ? byTitle.get(s.remixOf) : null, isSeed: true, publishedAt: days(s.daysAgo),
    });
    byTitle.set(s.title, prompt.id);
    made++;

    // Engagement from the demo audience, so lists and (later) charts have something to rank.
    const likers = everyone.filter((u) => u !== creatorId).slice(n % 3, (n % 3) + s.likes);
    await prisma.simPromptLike.createMany({ data: likers.map((userId, i) => ({ userId, promptId: prompt.id, createdAt: days(Math.max(0, s.daysAgo - 1 - (i % 6))) })) });
    const talkers = likers.slice(0, 1 + (n % 4));
    let commentCount = 0;
    let first: string | null = null;
    for (const [i, authorId] of talkers.entries()) {
      const c = await prisma.simPromptComment.create({ data: { promptId: prompt.id, authorId, body: COMMENTS[(n + i) % COMMENTS.length]!, likeCount: 0, createdAt: days(Math.max(0, s.daysAgo - 1 - i)) } });
      first ??= c.id;
      commentCount++;
    }
    if (first && n % 2 === 0) {
      await prisma.simPromptComment.create({ data: { promptId: prompt.id, authorId: creatorId, parentId: first, body: "Thank you. That's exactly what I was hoping someone would say.", createdAt: days(Math.max(0, s.daysAgo - 2)) } });
      commentCount++;
    }
    const pinnedCommentId = n % 5 === 0 ? first : null;
    await prisma.simPrompt.update({ where: { id: prompt.id }, data: { likeCount: likers.length, commentCount, viewCount: s.views, pinnedCommentId } });
  }
  await seedInterest();
  console.log(`Seeded ${made} example prompts (${seeds.length - made} already present) from ${creators.length} demo creators, with ${audience.length} demo readers.`);
  await seedCompetition(fans);
  console.log(`Sign in with the dev login as: ${creators.map((c) => c.username).join(", ")}, ${audience[0]}, or ${OFFICIAL_USERNAME}.`);
}

/** A small deterministic generator, so every seeding produces the same matches. */
function rng(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

async function seedCompetition(fans: string[]) {
  const now = new Date();
  const thisMonth = monthKey(now);
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const lastMonth = monthKey(last);
  const pool = await prisma.simPrompt.findMany({ where: { isSeed: true, status: "LIVE", entry: null }, orderBy: { likeCount: "desc" }, select: { id: true, creatorId: true, publishedAt: true, likeCount: true } });
  const onePerCreator = (month: string, max: number) => {
    const w = contestWindow(month);
    const seen = new Set<string>();
    return pool.filter((p) => p.publishedAt >= w.start && p.publishedAt < w.end && !seen.has(p.creatorId) && !!seen.add(p.creatorId)).slice(0, max);
  };

  // Last month's Premiere: entered, voted on and finished, so there is a winner and a Hall of Fame.
  if (!(await prisma.contest.findUnique({ where: { month: lastMonth } }))) {
    const entrants = onePerCreator(lastMonth, 4);
    if (entrants.length >= 2) {
      const contest = await prisma.contest.create({ data: { id: `seed-contest-${lastMonth}`, month: lastMonth, theme: "Somewhere you would stay for just one night", description: "A world built around a single evening: one place, one night, and a reason to be there.", createdAt: last } });
      const entries = [];
      for (const p of entrants) entries.push(await prisma.contestEntry.create({ data: { contestId: contest.id, promptId: p.id, creatorId: p.creatorId, createdAt: p.publishedAt } }));
      // Ten readers, one vote each: 5, 3 and 2.
      const share = [5, 3, 2, 0];
      let voter = 0;
      for (const [i, e] of entries.entries()) for (let v = 0; v < share[i]! && voter < fans.length; v++) await prisma.contestVote.create({ data: { contestId: contest.id, userId: fans[voter++]!, entryId: e.id } });
      await finalizeContest(prisma, contest.id, now);
      console.log(`Seeded a finished Monthly Premiere for ${monthLabel(lastMonth)} with ${entries.length} entries.`);
    }
  }
  // This month's Premiere: open, with a few entries already in.
  if (!(await prisma.contest.findUnique({ where: { month: thisMonth } }))) {
    const contest = await prisma.contest.create({ data: { id: `seed-contest-${thisMonth}`, month: thisMonth, theme: "A world with a job for you", description: "Not a place to visit: a place that needs you. Give the newcomer work to do on their first morning." } });
    const entrants = onePerCreator(thisMonth, 3);
    for (const p of entrants) await prisma.contestEntry.create({ data: { contestId: contest.id, promptId: p.id, creatorId: p.creatorId } });
    console.log(`Seeded this month's Monthly Premiere (${monthLabel(thisMonth)}) with ${entrants.length} entries.`);
  }

  // Versus: each demo reader judges a spread of pairs. Better-liked worlds win more often, not always.
  if ((await prisma.versusMatch.count({ where: { userId: { in: fans } } })) === 0) {
    const all = await prisma.simPrompt.findMany({ where: { status: "LIVE", rating: { not: "MATURE" } }, select: { id: true, likeCount: true }, orderBy: { publishedAt: "asc" } });
    const next = rng(20260);
    let played = 0;
    for (const userId of fans) {
      const done = new Set<string>();
      for (let tries = 0; done.size < 18 && tries < 200; tries++) {
        const a = all[Math.floor(next() * all.length)]!, b = all[Math.floor(next() * all.length)]!;
        if (a.id === b.id || done.has(pairKey(a.id, b.id))) continue;
        done.add(pairKey(a.id, b.id));
        const aWins = next() < (a.likeCount + 3) / (a.likeCount + b.likeCount + 6);
        await recordMatch(prisma, { userId, winnerId: aWins ? a.id : b.id, loserId: aWins ? b.id : a.id });
        played++;
      }
    }
    console.log(`Seeded ${played} Versus judgements for the Versus Ranking chart.`);
  }
}

/** Rebuilds every Most Wanted rating from the judgements that are left. */
async function replayVersus() {
  await prisma.eloRating.deleteMany({});
  const table = new Map<string, { rating: number; matches: number; wins: number }>();
  const row = (id: string) => table.get(id) ?? table.set(id, { rating: ELO.start, matches: 0, wins: 0 }).get(id)!;
  for (const m of await prisma.versusMatch.findMany({ orderBy: { createdAt: "asc" } })) {
    const w = row(m.winnerId), l = row(m.loserId);
    const r = eloUpdate(w.rating, l.rating);
    w.rating = r.winner; l.rating = r.loser; w.matches++; l.matches++; w.wins++;
  }
  const live = new Set((await prisma.simPrompt.findMany({ where: { id: { in: [...table.keys()] } }, select: { id: true } })).map((p) => p.id));
  await prisma.eloRating.createMany({ data: [...table].filter(([id]) => live.has(id)).map(([promptId, v]) => ({ promptId, ...v })) });
}

/** Demo readers ask to enter the example worlds, so Most Wanted has something to rank. Roughly a third to a half of each prompt's likers. */
async function seedInterest() {
  const prompts = await prisma.simPrompt.findMany({ where: { isSeed: true, wantCount: 0 }, orderBy: { publishedAt: "asc" }, select: { id: true, likes: { select: { userId: true }, orderBy: { createdAt: "asc" } } } });
  for (const [n, p] of prompts.entries()) {
    const wanters = p.likes.filter((_, i) => (i + n) % (2 + (n % 2)) === 0);
    if (wanters.length === 0) continue;
    await prisma.enterInterest.createMany({ data: wanters.map((w) => ({ promptId: p.id, userId: w.userId })), skipDuplicates: true });
    await prisma.simPrompt.update({ where: { id: p.id }, data: { wantCount: wanters.length } });
  }
}

async function unseed() {
  const contests = await prisma.contest.deleteMany({ where: { id: { startsWith: "seed-contest-" } } });
  // Remixes point at their originals, so they go first.
  const removedIds = (await prisma.simPrompt.findMany({ where: { isSeed: true }, select: { id: true } })).map((p) => p.id);
  const remixes = await prisma.simPrompt.deleteMany({ where: { isSeed: true, parentId: { not: null } } });
  const originals = await prisma.simPrompt.deleteMany({ where: { isSeed: true } });
  const demo = await prisma.user.findMany({ where: { OR: [{ isDemo: true }, { email: { endsWith: `@${SEED_DOMAIN}` } }] }, select: { id: true, email: true, _count: { select: { simPrompts: true } } } });
  const kept = demo.filter((u) => u._count.simPrompts > 0);
  const gone = demo.filter((u) => u._count.simPrompts === 0).map((u) => u.id);
  await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: gone } }, { actorId: { in: gone } }] } });
  await prisma.user.deleteMany({ where: { id: { in: gone } } });
  // Judgements made by demo readers went with their accounts, as did any about example prompts.
  await prisma.versusMatch.deleteMany({ where: { OR: [{ winnerId: { in: removedIds } }, { loserId: { in: removedIds } }] } });
  await replayVersus();
  // Demo likes and comments on real prompts went with the accounts; put the counters right.
  for (const p of await prisma.simPrompt.findMany({ select: { id: true, _count: { select: { likes: true, comments: true, interests: true } } } })) {
    await prisma.simPrompt.update({ where: { id: p.id }, data: { likeCount: p._count.likes, commentCount: p._count.comments, wantCount: p._count.interests } });
  }
  console.log(`Removed ${remixes.count + originals.count} example prompts, ${contests.count} example Premieres and ${gone.length} demo accounts. The official @${OFFICIAL_USERNAME} account and its prompts were kept.`);
  for (const u of kept) console.warn(`Kept ${u.email}: it has published prompts that are not seed data.`);
}

(process.argv.includes("--remove") ? unseed() : seed())
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
