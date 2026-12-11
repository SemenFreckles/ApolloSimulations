/**
 * Roman time. The civil day runs from sunrise to sunset in twelve equal horae, the night in
 * twelve more (grouped into four vigiliae), so an "hour" is ~75 modern minutes at midsummer in
 * Rome and ~45 at midwinter.
 */

/** Astronomical year numbering: 2 BC = -1, 1 BC = 0, AD 1 = 1. */
export interface Clock {
  year: number;
  /** Day of year, 0 = 1 January. Leap days are ignored in this prototype. */
  day: number;
  /** Minutes since local midnight (0-1439.99). */
  minute: number;
}

export const ROME_LATITUDE = 41.9;
export const MIN_YEAR = -30; // 31 BC, Actium
export const MAX_YEAR = 14; // AD 14, death of Augustus

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ORDINALS = ["prima", "secunda", "tertia", "quarta", "quinta", "sexta", "septima", "octava", "nona", "decima", "undecima", "duodecima"];

export function dayOfYear(month: number, dayOfMonth: number): number {
  let d = dayOfMonth - 1;
  for (let m = 0; m < month - 1; m++) d += MONTH_DAYS[m]!;
  return d;
}

export function monthAndDay(day: number): { month: number; dayOfMonth: number } {
  let d = ((day % 365) + 365) % 365;
  for (let m = 0; m < 12; m++) {
    if (d < MONTH_DAYS[m]!) return { month: m + 1, dayOfMonth: d + 1 };
    d -= MONTH_DAYS[m]!;
  }
  return { month: 12, dayOfMonth: 31 };
}

/** Sunrise and sunset in minutes after midnight (local solar time) for a day of the year. */
export function sunTimes(day: number, latitude = ROME_LATITUDE): { sunrise: number; sunset: number } {
  const rad = Math.PI / 180;
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10));
  const cosH = -Math.tan(latitude * rad) * Math.tan(declination * rad);
  const halfDay = (Math.acos(Math.max(-1, Math.min(1, cosH))) / rad / 15) * 60; // minutes
  return { sunrise: 720 - halfDay, sunset: 720 + halfDay };
}

export interface RomanHour {
  period: "day" | "night";
  /** 1-12 within the period. */
  hora: number;
  /** 0-23: day hours are 0-11, night hours 12-23. Used to index routines. */
  slot: number;
  /** Night watch 1-4 (night only). */
  vigilia?: number;
  label: string;
  /** Length of one hora in modern minutes on this day. */
  hourLength: number;
  /** 0 at sunrise, 1 at sunset; <0 or >1 at night. */
  dayFraction: number;
}

export function romanHour(clock: Clock): RomanHour {
  const { sunrise, sunset } = sunTimes(clock.day);
  const dayLen = sunset - sunrise;
  const dayFraction = (clock.minute - sunrise) / dayLen;
  if (clock.minute >= sunrise && clock.minute < sunset) {
    const hourLength = dayLen / 12;
    const hora = Math.min(12, Math.floor((clock.minute - sunrise) / hourLength) + 1);
    return { period: "day", hora, slot: hora - 1, label: `hora ${ORDINALS[hora - 1]}`, hourLength, dayFraction };
  }
  const nightLen = 1440 - dayLen;
  const hourLength = nightLen / 12;
  const sinceSunset = clock.minute >= sunset ? clock.minute - sunset : clock.minute + 1440 - sunset;
  const hora = Math.min(12, Math.floor(sinceSunset / hourLength) + 1);
  const vigilia = Math.ceil(hora / 3);
  return { period: "night", hora, slot: 11 + hora, vigilia, label: `vigilia ${ORDINALS[vigilia - 1]} (hora noctis ${ORDINALS[hora - 1]})`, hourLength, dayFraction };
}

export function advance(clock: Clock, minutes: number): Clock {
  let minute = clock.minute + minutes;
  let day = clock.day;
  let year = clock.year;
  while (minute >= 1440) {
    minute -= 1440;
    day += 1;
    if (day >= 365) {
      day = 0;
      year += 1;
    }
  }
  return { year, day, minute };
}

/** Absolute day count, for comparing dates across years. */
export const absoluteDay = (c: { year: number; day: number }) => c.year * 365 + c.day;

export function formatYear(year: number): string {
  // Varronian reckoning: 753 BC = year 1 ab urbe condita.
  const auc = year + 753;
  return year <= 0 ? `${1 - year} BC (${auc} AUC)` : `AD ${year} (${auc} AUC)`;
}

export function formatDate(clock: Clock): string {
  const { month, dayOfMonth } = monthAndDay(clock.day);
  return `${dayOfMonth} ${MONTHS[month - 1]} ${formatYear(clock.year)}`;
}

export function season(day: number): "winter" | "spring" | "summer" | "autumn" {
  if (day < 59 || day >= 334) return "winter";
  if (day < 151) return "spring";
  if (day < 243) return "summer";
  return "autumn";
}

/** A little after sunrise on a given day: when the city is up and about its business. */
export function morningOf(year: number, day: number): Clock {
  return { year, day, minute: sunTimes(day).sunrise + 60 };
}

/** The first dated event after today, if any: what "skip to the next significant event" lands on. */
export function nextEvent<T extends { year: number; day: number }>(clock: Clock, events: T[]): T | undefined {
  const today = absoluteDay(clock);
  return events.filter((e) => absoluteDay(e) > today).sort((a, b) => absoluteDay(a) - absoluteDay(b))[0];
}
