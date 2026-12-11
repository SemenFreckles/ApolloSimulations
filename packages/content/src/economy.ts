import type { Good, Job } from "@apollo/sim-core";

/** What can be bought. Prices are in asses and are discussed in the "Money and prices" note. */
export const goods: Good[] = [
  { id: "bread", name: "a loaf of bread", basePrice: 2, food: 50, grain: true, certainty: "extrapolated" },
  { id: "wine", name: "a cup of wine and water", basePrice: 1, food: 10, certainty: "extrapolated" },
  { id: "stew", name: "a bowl of hot bean stew", basePrice: 1, food: 35, certainty: "extrapolated" },
  { id: "fish", name: "a piece of salt fish", basePrice: 2, food: 40, certainty: "extrapolated" },
];

/** Casual work. Short stints at roughly a denarius for a full day; see the "Work by the day" note. */
export const jobs: Job[] = [
  {
    id: "porter", employer: "egrilius", title: "Carry grain sacks off the barge",
    brief: "Four sacks from my barge at the quay to the measuring floor, where the measurer checks them. Eight asses when the fourth is down.",
    steps: [{ anchor: "quay_mid", label: "the barge at the middle of the quay, for a sack" }, { anchor: "measuring_floor", label: "the measuring floor in front of the warehouse" }],
    rounds: 4, pay: 8, certainty: "invented",
  },
  {
    id: "bread_round", employer: "felix", title: "Take the bread round",
    brief: "A basket of loaves to Nice's cookshop at the crossroads, and the empty basket back here. Twice. Five asses.",
    steps: [{ anchor: "thermopolium_counter", label: "Nice's cookshop at the crossroads" }, { anchor: "bakery_front", label: "the bakery on the Argiletum" }],
    rounds: 2, pay: 5, certainty: "invented",
  },
  {
    id: "water", employer: "nice", title: "Fetch water for the cookshop",
    brief: "Three jars from the fountain to my counter. It is not far and I pay three asses.",
    steps: [{ anchor: "fountain_side", label: "the street fountain" }, { anchor: "thermopolium_counter", label: "the cookshop counter" }],
    rounds: 3, pay: 3, certainty: "invented",
  },
];
