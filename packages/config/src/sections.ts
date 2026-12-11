/**
 * The guided builder: a prompt written as eight sections. A guided draft stores the sections
 * and its body is always `composeSections(sections)`, so the published prompt is ordinary
 * markdown with one heading per section. No imports: used by the browser and the server.
 */
export const SIM_SECTIONS = [
  { id: "moment", title: "The Moment", ask: "When is it, exactly, and what is happening right now?", hint: "A year, a season, a day. What has just happened, what is about to. Why this moment and not a week earlier?" },
  { id: "place", title: "The Place", ask: "Where are we, and what is here?", hint: "The streets, rooms and landmarks someone could walk between. What is not here yet, or no longer." },
  { id: "life", title: "Daily Life", ask: "How do ordinary days work?", hint: "Work, food, money, how time is told, how people get around, what everyone takes for granted." },
  { id: "senses", title: "Sensory Details", ask: "What does it look, sound, smell and feel like?", hint: "Light, weather, noise, textures, tastes. The details a photograph would miss." },
  { id: "characters", title: "Characters", ask: "Who lives here?", hint: "A few named people with something to do and something they want. Invented people only, or public historical figures shown fairly." },
  { id: "rules", title: "Rules of the World", ask: "What can and cannot happen?", hint: "Technology, physics, magic and its costs, how accurate it must be, what the world will never do." },
  { id: "modes", title: "Public vs Private Experience", ask: "How is it different shared with others versus alone?", hint: "What many people do together here; what one person gets from having it to themselves." },
  { id: "safety", title: "Safety & Comfort", ask: "What keeps this a good place to be?", hint: "Content the world leaves out or keeps off-page, how intense it gets, how someone steps away." },
] as const;

export type SectionId = (typeof SIM_SECTIONS)[number]["id"];
export type Sections = Record<SectionId, string>;
export const SECTION_MAX = 6000;

export const emptySections = (): Sections => Object.fromEntries(SIM_SECTIONS.map((s) => [s.id, ""])) as Sections;

/** Accepts anything (stored JSON, form input) and returns clean sections, or null if it isn't sections. */
export function readSections(value: unknown): Sections | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = emptySections();
  for (const s of SIM_SECTIONS) {
    const v = (value as Record<string, unknown>)[s.id];
    if (typeof v === "string") out[s.id] = v.replace(/\r\n?/g, "\n").slice(0, SECTION_MAX);
  }
  return out;
}

/** The markdown body of a guided draft. Empty sections are left out. */
export function composeSections(sections: Sections): string {
  return SIM_SECTIONS.filter((s) => sections[s.id].trim()).map((s) => `## ${s.title}\n${sections[s.id].trim()}`).join("\n\n");
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]+/g, " ").trim();
const BY_TITLE = new Map<string, SectionId>(SIM_SECTIONS.flatMap((s) => [[norm(s.title), s.id], [norm(s.title.replace(/^The /, "")), s.id]]));

/**
 * Turns freeform markdown into sections. Text under a heading that names a section goes to
 * that section; everything else (with its own heading kept) stays with the section before it,
 * or The Moment if there is none, so no words are lost.
 */
export function splitSections(body: string): Sections {
  const out = emptySections();
  let current: SectionId = "moment";
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    const h = /^#{1,3}\s+(.*?)\s*#*$/.exec(line);
    const id = h ? BY_TITLE.get(norm(h[1]!)) : undefined;
    if (id) { current = id; continue; }
    out[current] += `${line}\n`;
  }
  for (const s of SIM_SECTIONS) out[s.id] = out[s.id].trim().slice(0, SECTION_MAX);
  return out;
}

/** Bracketed fill-in notes left over from a starter template, e.g. "[Name the year]". Markdown links don't count. */
export function leftoverNotes(body: string): string[] {
  return [...body.matchAll(/\[[^\]\n]{3,}\](?!\()/g)].map((m) => m[0]);
}

type TemplateGenre = "HISTORICAL" | "SCIFI" | "PARTY" | "FANTASY" | "OTHER";
export interface SimTemplate { id: string; label: string; blurb: string; genre: TemplateGenre; mode: "PUBLIC" | "PRIVATE" | "BOTH"; sections: Partial<Sections> }

/** Starter templates. Square-bracketed notes are prompts to the writer and must be replaced before publishing. */
export const SIM_TEMPLATES: SimTemplate[] = [
  {
    id: "historical", label: "Historical Era", blurb: "A real place at a real moment, as accurate as you can make it.", genre: "HISTORICAL", mode: "BOTH",
    sections: {
      moment: "[Name the exact year, season and, if you can, the day.] [What has just happened that everyone is talking about? What is about to happen that nobody knows yet?]",
      place: "- [The landmark everyone pictures, in the state it was really in at this date]\n- [A street or quarter where ordinary people live]\n- [Somewhere people gather: a market, a bathhouse, a tavern]\n\nNot here yet: [famous things that had not been built or invented at this date].",
      life: "[How is the day divided, and how do people tell the time?] [What do people eat, what does it cost, and what do they pay with?] [Who has power over whom, and how does it show in the street?]",
      senses: "[The light: sun, oil lamps, gas, neon?] [The background noise that never stops.] [Two smells, one pleasant and one not.] [What clothes and walls actually look like: worn, painted, patched.]",
      characters: "- **[Name]**, [age and trade], who [what they want today]\n- **[Name]**, [someone with a little power], who [what they are worried about]\n- **[A public historical figure]**, seen [where and how often], portrayed as the record describes them",
      rules: "Historical accuracy is the governing law: where the record is clear, follow it; where it is debated, [say which reading you choose]. No anachronisms. [Do real events happen on their real dates? Can a visitor change them?]",
      modes: "Shared: [what a crowd of visitors does together here]. Alone: [what one person gets from having it to themselves, such as pausing or choosing the day].",
      safety: "[The hard parts of this era (violence, slavery, disease, prejudice) are shown honestly and never glorified.] [What stays off-page.] [How someone steps away.]",
    },
  },
  {
    id: "future-city", label: "Futuristic City", blurb: "A city that does not exist yet, with rules that hold together.", genre: "SCIFI", mode: "BOTH",
    sections: {
      moment: "[The year, and how far that is from now.] [One sentence of how we got here.] [What is happening this week that makes it worth arriving now?]",
      place: "[Where is the city: on Earth, under the sea, in orbit, on another world?]\n\n- [The district with the view]\n- [Where the work gets done]\n- [Where people go when the shift ends]\n\n[What keeps everyone alive: air, water, power, and where each comes from.]",
      life: "[What do people do for work, and who decides?] [What is scarce here? What is free?] [How do people get around?] [What does an ordinary evening look like?]",
      senses: "[The quality of the light and where it comes from.] [The sound of the machinery you stop noticing.] [What the air tastes like.] [What you see when you look out or up.]",
      characters: "- **[Name]**, [their job], [what they are trying to fix]\n- **[Name]**, [newly arrived], [what surprises them]\n- **[Name]**, [someone who remembers how it used to be]",
      rules: "[The one or two technologies that make this place possible, and their limits.] [What is still impossible: faster-than-light travel? artificial gravity?] [How things go wrong here, and how fast.]",
      modes: "Shared: [what the city feels like full of other visitors]. Alone: [what changes when it is only you and the residents].",
      safety: "[How dangerous does it get, and can a visitor be hurt?] [What stays off-page.] [How someone steps away.]",
    },
  },
  {
    id: "party", label: "Party / Event", blurb: "One night, one room, a reason to be there.", genre: "PARTY", mode: "PUBLIC",
    sections: {
      moment: "[What is the occasion, and what time does it start?] [What happened earlier today that everyone will be talking about?] [When does it end, and how will people know?]",
      place: "[The venue in one sentence.]\n\n- [Where the music or the main event is]\n- [Where people go to talk]\n- [The spot with the best view of everything]",
      life: "[How do you get in?] [What is there to eat and drink?] [What is there to do besides stand around: a game, a dance floor, a contest?] [What is the high point of the night?]",
      senses: "[The music, and how loud.] [The lighting.] [What it smells like at the door and at the bar.] [What people are wearing.]",
      characters: "- **[The host]**, who [what they are anxious about]\n- **[Someone everybody knows]**, who [what they do every time]\n- **[Someone who should not be here]**",
      rules: "[What era and what technology?] [What does the event reward: dancing, wit, winning?] [What is never allowed to happen at this party?]",
      modes: "Built to be shared: [how many people it suits, and what strangers can do together]. [Does it also work as a private party for friends?]",
      safety: "[Is alcohol depicted, and how?] [How unwelcome attention is handled.] [How someone steps away.]",
    },
  },
  {
    id: "fantasy", label: "Fantasy Realm", blurb: "An invented world whose magic has rules and costs.", genre: "FANTASY", mode: "BOTH",
    sections: {
      moment: "[The age or the reign, and the season.] [What festival, journey or trouble is coming this week?] [Where does a newcomer start?]",
      place: "[The realm in one sentence.]\n\n- [The town or city you arrive in]\n- [A place people fear or revere]\n- [Somewhere warm with food]\n\n[What lies at the edge of the map.]",
      life: "[What do ordinary people do all day?] [What do they eat, trade and owe?] [Who is in charge, and do people like them?] [What does everyone believe that may not be true?]",
      senses: "[What the light is like, and whether the sky is ours.] [The sounds of the main street.] [What magic looks, sounds or smells like when it is used.]",
      characters: "- **[Name]**, [a craftsperson or teacher], who [what they will ask of you]\n- **[Name]**, [a rival or friend your own age]\n- **[Name]**, [someone with authority], who [what they are hiding or protecting]",
      rules: "[How does magic work, who can use it, and what does it cost?] [What can magic never do?] [Are there other peoples or creatures, and how do they get along?]",
      modes: "Shared: [what a company of visitors can do together]. Alone: [what a single apprentice, traveller or keeper experiences].",
      safety: "[How dark does it get?] [Is there combat, and how is it shown?] [What stays off-page.] [How someone steps away.]",
    },
  },
  { id: "blank", label: "Blank", blurb: "Eight empty sections, or one empty page.", genre: "OTHER", mode: "BOTH", sections: {} },
];
