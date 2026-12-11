/**
 * The time the competition runs on. Always the real time in production. In development,
 * WORLDS_TIME_TRAVEL_DAYS=20 pretends it is 20 days later, so the voting week and results of
 * a Monthly Premiere can be tried without waiting for the end of the month.
 */
export function worldsNow(): Date {
  const days = process.env.NODE_ENV === "production" ? 0 : Number(process.env.WORLDS_TIME_TRAVEL_DAYS ?? 0);
  return new Date(Date.now() + (Number.isFinite(days) ? days : 0) * 86400_000);
}
