import { dayOfYear, type NewsItem } from "@apollo/sim-core";

/**
 * Prepared changes to history for Diverge mode. Each can only be chosen before the event it
 * alters. Everything in `events` is invention: a reasoned projection, flagged as non-historical
 * wherever it is shown. `basis` says what the projection rests on.
 */
export interface WhatIf {
  id: string;
  title: string;
  description: string;
  /** The historical event this must come before. */
  before: string;
  /** Historical events that no longer happen. */
  cancels: string[];
  immediate: string;
  basis: string;
  events: NewsItem[];
}

const alt = (id: string, year: number, month: number, dom: number, title: string, summary: string): NewsItem =>
  ({ id, title, year, day: dayOfYear(month, dom), dateCertainty: "invented", summary, historical: false });

export const whatifs: WhatIf[] = [
  {
    id: "julia_warned",
    title: "Julia is warned in time",
    description: "Someone close to Livia's household lets Julia know what her father is about to do. She leaves Rome before any letter is read to the Senate.",
    before: "julia_exile",
    cancels: ["julia_exile"],
    immediate: "Julia leaves the city quietly for a family estate in Campania with her mother Scribonia. No letter is read in the Senate. In Rome people notice only that her litter is no longer seen, and that certain young noblemen have found reasons to travel.",
    basis: "Augustus's own adultery law of 18 BC obliged a father to act; a quiet outcome is the least likely part of this projection. Scribonia did accompany Julia into exile.",
    events: [
      alt("alt_julia_withdraws", -1, 10, 10, "Julia has left Rome", "The daughter of Augustus has withdrawn to Campania, for her health it is said. Nothing has been announced. People say her father will not hear her name spoken."),
      alt("alt_iullus_posted", -1, 11, 20, "Iullus Antonius is sent abroad", "Iullus Antonius, the son of Mark Antony, is given a posting far from Rome at short notice. He lives. No one calls it exile aloud."),
    ],
  },
  {
    id: "naumachia_off",
    title: "The naumachia is called off",
    description: "The basin beside the Tiber fails to hold water in time, and the sea battle is abandoned.",
    before: "naumachia",
    cancels: ["naumachia"],
    immediate: "The great basin across the river is leaking into its own banks. Engineers are blamed; the dedication games go ahead in the Circus without the sea battle, and extra beast hunts are promised in its place.",
    basis: "The basin and its aqueduct (the Aqua Alsietina) were real and worked. The fate projected for the fighters follows ordinary Roman practice for condemned men.",
    events: [
      alt("alt_naumachia_off", -1, 5, 13, "No sea battle after all", "The naumachia is abandoned; the crowd that crossed the river is given beast hunts in the Circus instead. The three thousand condemned men and captives who were to fight are not spared by it: they are sent to the mines and the quarries."),
    ],
  },
  {
    id: "gaius_lives",
    title: "Gaius Caesar survives his wound",
    description: "The wound Gaius took at the parley in Armenia heals. He does not die at Limyra.",
    before: "gaius_dies",
    cancels: ["gaius_dies", "tiberius_adopted", "tiberius_triumph", "augustus_dies"],
    immediate: "Word comes from Lycia that Gaius Caesar is recovering and will sail for Italy when the sea opens. Augustus orders thanksgivings. Tiberius, lately back from Rhodes, keeps to his house.",
    basis: "Gaius was Augustus's chosen heir; with him alive there is no reason to adopt Tiberius. His character as ruler is unknown, so the projection stops at the succession.",
    events: [
      alt("alt_gaius_recovers", 4, 2, 21, "Gaius Caesar is recovering", "Gaius Caesar, wounded in Armenia, is out of danger at Limyra. Sacrifices of thanks are offered on the Capitol."),
      alt("alt_gaius_returns", 4, 9, 1, "Gaius Caesar returns to Rome", "Gaius enters the city to a welcome from the Senate and people. Augustus begins to share his powers with him. Tiberius is given an army on the Danube, well away from Rome."),
      alt("alt_gaius_succeeds", 14, 8, 19, "Augustus is dead; Gaius Caesar succeeds", "Augustus dies at Nola in his seventy-sixth year. His adopted son Gaius Caesar, aged thirty-three, takes his place without a contest."),
    ],
  },
  {
    id: "varus_listens",
    title: "Varus believes the warning",
    description: "The Cheruscan noble Segestes warns Varus that Arminius is plotting. This time Varus believes him.",
    before: "varus",
    cancels: ["varus"],
    immediate: "Varus arrests Arminius and the chiefs dining with him, and keeps his three legions on the military road instead of marching into the forest. There is a rising among the Cherusci, but no ambush.",
    basis: "Tacitus and Velleius both say Segestes warned Varus and was not believed. What Germany would have become is a guess; the projection keeps it modest.",
    events: [
      alt("alt_arminius_arrested", 9, 9, 25, "A conspiracy is uncovered in Germany", "Quinctilius Varus has seized Arminius of the Cherusci, an officer in Roman service, for plotting a rising. The legions are safe in their summer camp. In Rome it is barely noticed beside the victory in Pannonia."),
      alt("alt_germany_held", 11, 6, 1, "Germany is held, at a price", "After two summers of hard fighting the land between the Rhine and the Elbe is still garrisoned by Rome. It costs more than it yields, and the tax to pay the soldiers is no lighter."),
    ],
  },
];
