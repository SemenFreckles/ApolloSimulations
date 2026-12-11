import type { Appearance, Scene } from "@apollo/sim-core";

const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * The dated public events of 2 BC as they are staged: where the crowd gathers and what a
 * herald calls out. The events are historical; the staging is reconstruction, and each scene's
 * Historian's Note says which is which. Heralds' words are invented, in period form.
 */
export const scenes: Scene[] = [
  {
    eventId: "pater_patriae", district: "forum", hours: hours(3, 6), noteId: "scene_pater_patriae",
    description: "A crowd is packed in front of the Senate house. The Senate has just hailed Augustus as Father of his Country.",
    crowd: { x: -46, z: -18, r: 16, n: 120 },
    announcements: [
      { hora: 3, text: "The Senate, the equestrian order and the whole Roman people hail Caesar Augustus as Father of his Country!", original: "Senatus et equester ordo populusque Romanus universus Caesarem Augustum patrem patriae appellat!" },
      { hora: 5, text: "Caesar thanks the Conscript Fathers. Let the temples be opened and garlands hung." },
    ],
  },
  {
    eventId: "mars_ultor", district: "forum", hours: hours(2, 6), noteId: "scene_mars_ultor",
    description: "The new Forum of Augustus is full to the colonnades. The temple of Mars the Avenger is being dedicated.",
    crowd: { x: 40, z: -116, r: 19, n: 180 },
    announcements: [
      { hora: 2, text: "Keep holy silence! Caesar Augustus dedicates the temple he vowed to Mars the Avenger at Philippi.", original: "Favete linguis! Caesar Augustus aedem Marti Ultori, quam Philippis vovit, dedicat." },
      { hora: 4, text: "The standards given back by the Parthians are carried into the shrine." },
      { hora: 5, text: "Games in the Circus! Gaius and Lucius Caesar preside. Two hundred and sixty lions will be hunted." },
    ],
  },
  {
    eventId: "naumachia", district: "emporium", hours: hours(4, 9), noteId: "scene_naumachia",
    description: "Half the city is going over the river to the basin by the grove of the Caesars, for the battle of ships.",
    crowd: { x: -18, z: -70, r: 20, n: 150 },
    announcements: [
      { hora: 4, text: "Across the Tiber, to the grove of the Caesars! Thirty beaked ships, Persians against Athenians!", original: "Trans Tiberim, ad nemus Caesarum! Triginta naves rostratae, Persae contra Athenienses!" },
      { hora: 9, text: "It is over. The Athenians have the victory, as they had it before." },
    ],
  },
  {
    eventId: "julia_exile", district: "forum", hours: hours(3, 5), noteId: "scene_julia_exile",
    description: "People stand in knots outside the Senate house, talking low. The doors are shut. A letter from Augustus about his daughter is being read inside.",
    crowd: { x: -46, z: -20, r: 14, n: 70 },
    announcements: [
      { hora: 3, text: "The doors of the Senate house are closed. A letter from Caesar is being read to the Fathers." },
      { hora: 4, text: "Julia, daughter of Caesar, is sent from Rome to the island of Pandateria." },
    ],
  },
];

/** Who can be seen where during those events. Historical figures appear nowhere else. */
export const appearances: Appearance[] = [
  { eventId: "pater_patriae", npcId: "augustus", hours: hours(4, 5), at: "curia_steps", doing: "coming down the steps of the Senate house among his lictors, having just been named Father of his Country" },
  { eventId: "pater_patriae", npcId: "livy", hours: hours(3, 6), at: "comitium", doing: "standing at the edge of the crowd, watching closely, as a man does who means to write it down" },
  { eventId: "pater_patriae", npcId: "ovid", hours: hours(3, 6), at: "rostra_front", doing: "among the equestrians who joined in the acclamation, in high spirits" },

  { eventId: "mars_ultor", npcId: "augustus", hours: hours(2, 4), at: "mars_ultor_steps", doing: "at the altar before the temple steps, a fold of his toga over his head, dedicating the temple of Mars the Avenger" },
  { eventId: "mars_ultor", npcId: "livia", hours: hours(2, 4), at: "mars_ultor_steps", doing: "standing a little apart from the altar with the women of the household, watching the dedication" },
  { eventId: "mars_ultor", npcId: "livy", hours: hours(2, 6), at: "f_fa3", doing: "at the entrance to the square, reading the inscriptions under the statues of the great men" },
  { eventId: "mars_ultor", npcId: "ovid", hours: hours(2, 6), at: "f_fa2", doing: "on the way into the new forum, looking at the crowd more than at the temple" },
  { eventId: "mars_ultor", npcId: "vibia", hours: hours(2, 6), at: "f_fa1", doing: "selling bread to the crowd on the way into the new forum, as fast as she can hand it over" },

  { eventId: "naumachia", npcId: "ovid", hours: hours(4, 6), at: "quay_north", doing: "waiting with friends for a boat across to the naumachia, watching the crowd" },

  { eventId: "julia_exile", npcId: "livy", hours: hours(3, 5), at: "comitium", doing: "standing silent outside the Senate house" },
  { eventId: "julia_exile", npcId: "ovid", hours: hours(3, 5), at: "aemilia_shops_w", doing: "standing with other equestrians under the portico, saying very little" },
];
