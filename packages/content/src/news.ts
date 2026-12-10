import { dayOfYear, type NewsItem } from "@apollo/sim-core";

/** The events of 2 BC that the city talks about. Dates carry their own certainty. */
export const news: NewsItem[] = [
  {
    id: "pater_patriae", title: "Augustus is named Pater Patriae", year: -1, day: dayOfYear(2, 5), dateCertainty: "attested",
    summary: "On the Nones of February the Senate, the equestrian order and the people hailed Augustus as Father of his Country. Valerius Messalla Corvinus spoke for the Senate; Augustus is said to have wept.",
  },
  {
    id: "mars_ultor", title: "Dedication of the Forum of Augustus and Temple of Mars Ultor", year: -1, day: dayOfYear(5, 12), expectedFromDay: dayOfYear(1, 10), dateCertainty: "debated",
    summary: "The new forum and the temple vowed forty years ago at Philippi are dedicated, with games in the Circus and beast hunts. Gaius and Lucius Caesar take part.",
  },
  {
    id: "naumachia", title: "The naumachia across the Tiber", year: -1, day: dayOfYear(5, 13), expectedFromDay: dayOfYear(1, 10), dateCertainty: "debated",
    summary: "A sea battle of 'Persians and Athenians' is staged in a basin dug beside the Tiber, some 1,800 by 1,200 Roman feet, with thirty large warships and about three thousand fighters besides rowers. The fighters are condemned men and captives; many die.",
  },
  {
    id: "julia_exile", title: "Julia is banished", year: -1, day: dayOfYear(10, 10), dateCertainty: "extrapolated",
    summary: "Augustus denounces his daughter Julia to the Senate by letter for adultery and sends her to the island of Pandateria. Iullus Antonius, son of Mark Antony, dies; other noblemen are exiled. Her mother Scribonia goes with her.",
  },
];
