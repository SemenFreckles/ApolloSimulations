import { dayOfYear, type NewsItem } from "@apollo/sim-core";

/** The events of 2 BC that the city talks about. Dates carry their own certainty. */
const year2bc: NewsItem[] = [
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

const ev = (id: string, year: number, month: number, dom: number, dateCertainty: NewsItem["dateCertainty"], title: string, summary: string): NewsItem =>
  ({ id, title, year, day: dayOfYear(month, dom), dateCertainty, summary });

/**
 * The spine of the reign outside 2 BC, from Actium to the death of Augustus. Years are
 * astronomical (31 BC = -30). Where only the year or season is known, the day is a placeholder
 * and the certainty says so.
 */
const reign: NewsItem[] = [
  ev("actium", -30, 9, 2, "attested", "The battle of Actium", "Off the coast of Epirus the fleet of Caesar's heir, commanded by Agrippa, defeats Antony and Cleopatra, who escape to Egypt. The news reaches Rome some weeks later."),
  ev("alexandria", -29, 8, 1, "attested", "Alexandria falls; Antony and Cleopatra are dead", "Caesar's heir takes Alexandria. Antony has killed himself; Cleopatra follows within days. Egypt becomes a possession of the Roman people, and its grain begins to come to Rome."),
  ev("triple_triumph", -28, 8, 13, "attested", "The triple triumph", "Over three days Caesar celebrates triumphs for Illyricum, Actium and Egypt. The doors of Janus have been closed; the Temple of Divus Julius in the Forum is dedicated a few days later."),
  ev("augustus_named", -26, 1, 16, "attested", "The Senate names him Augustus", "Three days after he offered to lay down his powers, the Senate votes Caesar the name Augustus, a civic crown over his door and a golden shield in the Senate house."),
  ev("marcellus_dies", -22, 10, 1, "extrapolated", "Marcellus is dead", "Marcellus, nephew and son-in-law of Augustus and the hope of the house, dies at Baiae in his twentieth year. Augustus himself was gravely ill earlier in the year. The day is not recorded; only the season."),
  ev("standards", -19, 5, 12, "debated", "The Parthians give back the standards", "The eagles lost by Crassus and Antony are handed over to Tiberius without a battle. In Rome it is celebrated as a victory. The year is certain; the day usually given is 12 May."),
  ev("virgil_dies", -18, 9, 21, "attested", "The poet Virgil is dead", "Virgil dies at Brundisium on his way back from Greece, leaving his poem on Aeneas unfinished. Augustus orders it published against the poet's wish."),
  ev("secular_games", -16, 6, 1, "attested", "The Secular Games", "For three nights and days from the night of 31 May, sacrifices and games mark a new age. A hymn by Horace is sung by twenty-seven boys and twenty-seven girls. No one alive has seen such games, and no one will see them again."),
  ev("agrippa_dies", -11, 3, 20, "extrapolated", "Agrippa is dead", "Marcus Agrippa, the general, builder of aqueducts and baths, and son-in-law of Augustus, dies in Campania. Augustus gives the funeral speech. Earlier this month Augustus became pontifex maximus. March is attested for the death; the day is not."),
  ev("ara_pacis", -8, 1, 30, "attested", "The Altar of Augustan Peace is dedicated", "On Livia's birthday the altar voted four years ago is dedicated on the Field of Mars, with the magistrates, priests and Vestals appointed to sacrifice there each year."),
  ev("drusus_dies", -8, 9, 14, "extrapolated", "Drusus is dead in Germany", "Drusus, the younger stepson of Augustus, dies after a fall from his horse on campaign beyond the Rhine. His brother Tiberius walks before the body all the way to Rome. The month is attested; the day is approximate."),
  ev("horace_dies", -7, 11, 27, "attested", "The poet Horace is dead", "Horace dies within weeks of his patron Maecenas, and is buried beside him on the Esquiline."),
  ev("tiberius_rhodes", -5, 6, 1, "extrapolated", "Tiberius leaves Rome for Rhodes", "Tiberius, just granted tribunician power, withdraws to Rhodes against the wishes of Augustus and his mother Livia, leaving his wife Julia in Rome. Why is much discussed. Only the year is known."),
  ev("gaius_toga", -4, 1, 1, "extrapolated", "Gaius Caesar comes of age", "Augustus takes the consulship to bring his adopted son Gaius into public life. The equestrians hail the boy as leader of the youth, and he is marked out for a consulship five years on. The day within the year is not known."),
  ...year2bc,
  ev("gaius_east", 0, 1, 29, "extrapolated", "Gaius Caesar sets out for the East", "Gaius Caesar, aged about nineteen, leaves with an army and advisers to settle Armenia and deal with the Parthians. The year is attested; the day is not."),
  ev("lucius_dies", 2, 8, 20, "attested", "Lucius Caesar is dead", "Lucius, the younger adopted son of Augustus, dies of a sudden illness at Massilia on his way to the armies in Spain. Tiberius has just been allowed back from Rhodes."),
  ev("gaius_dies", 4, 2, 21, "attested", "Gaius Caesar is dead", "Gaius, wounded at a parley in Armenia, dies at Limyra in Lycia on the way home. Augustus has now outlived both the sons he adopted."),
  ev("tiberius_adopted", 4, 6, 26, "attested", "Augustus adopts Tiberius", "Augustus adopts Tiberius, and with him Agrippa Postumus. Tiberius is made to adopt his nephew Germanicus first. Augustus says he does it for the sake of the state."),
  ev("vigiles", 6, 6, 1, "extrapolated", "Famine and fire; the night watch is founded", "After a year of grain shortage and bad fires, Augustus forms seven cohorts of freedmen as a standing night watch, and sets up a military treasury funded by a new inheritance tax. Only the year is attested."),
  ev("ovid_exiled", 8, 11, 15, "extrapolated", "Ovid is sent to Tomis", "The poet Ovid is ordered by Augustus to Tomis on the Black Sea, for 'a poem and a mistake' he never explains. Augustus's granddaughter Julia is banished the same year. Ovid left late in the year; the day is unknown."),
  ev("varus", 9, 9, 25, "extrapolated", "Three legions are lost in Germany", "Quinctilius Varus and three legions are destroyed in the forests beyond the Rhine by Arminius. In Rome there is fear of an invasion; Augustus is said to cry out for his legions. September is likely; the day is not recorded."),
  ev("tiberius_triumph", 12, 10, 23, "attested", "Tiberius triumphs", "Tiberius celebrates his triumph over Pannonia and Dalmatia, getting down from the chariot to kneel before Augustus."),
  ev("augustus_dies", 14, 8, 19, "attested", "Augustus is dead", "Augustus dies at Nola in his seventy-sixth year, in the room where his father died. Tiberius succeeds. The Senate will declare the dead man a god."),
];

/** Everything the city can talk about, in order. */
export const news: NewsItem[] = reign;
