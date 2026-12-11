import { absoluteDay, type Clock } from "./time";
import type { Good } from "./types";

/** How near a player must be to deal with someone or to reach a place of work, in metres. */
export const REACH = 6;
export const JOB_REACH = 4;

/**
 * How the grain supply stands in a given week: 1 when the barges are coming up the river as
 * usual, more when they are late. Deterministic, so every server and every test agrees, and
 * so a saved moment replays the same prices. A stand-in for a simulated supply chain.
 */
export function grainFactor(clock: { year: number; day: number }): 1 | 1.5 | 2 {
  const week = Math.floor(absoluteDay(clock) / 7);
  const h = ((week * 2654435761) >>> 0) % 10;
  return h === 0 ? 2 : h <= 2 ? 1.5 : 1;
}

/** Today's price in asses. */
export function priceOf(good: Good, clock: Clock): number {
  return Math.max(1, Math.round(good.basePrice * (good.grain ? grainFactor(clock) : 1)));
}

/** What people are saying about prices today, for NPC prompts and heralds. */
export function supplyNote(clock: Clock): string {
  const f = grainFactor(clock);
  return f === 2 ? "The grain barges from Ostia are badly overdue and bread costs double. People are angry about it."
    : f === 1.5 ? "The grain barges are late this week and bread has gone up by half."
    : "Grain is coming up the river as usual and bread is at its ordinary price.";
}

/** Coins as a Roman would count them: denarii, sestertii and asses. */
export function formatCoins(asses: number): string {
  const d = Math.floor(asses / 16);
  const s = Math.floor((asses % 16) / 4);
  const a = asses % 4;
  const parts = [d && `${d} ${d === 1 ? "denarius" : "denarii"}`, s && `${s} ${s === 1 ? "sestertius" : "sestertii"}`, (a || (!d && !s)) && `${a} ${a === 1 ? "as" : "asses"}`];
  return parts.filter(Boolean).join(", ");
}
