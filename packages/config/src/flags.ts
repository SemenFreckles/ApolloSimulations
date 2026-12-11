/**
 * Feature flags. Each is an environment variable that is on only when set to exactly "true".
 * Everything behind a flag stays in the codebase; while the flag is off its pages return 404,
 * its links are not rendered and its server actions and APIs refuse. An admin can switch a
 * flag on or off for one account (UserFlag rows), which wins over the environment.
 *
 * No imports: this file is loaded by every app.
 */
export const FLAGS = {
  ROME_SIM: { env: "FEATURE_ROME_SIM", label: "Rome, 2 BC prototype", description: "The walkable Rome simulation and its server.", perUser: true },
  GAME_UPLOADS: { env: "FEATURE_GAME_UPLOADS", label: "Game uploads", description: "The game publishing platform: upload, studio, game pages, play, game search.", perUser: true },
  PREMIERE: { env: "FEATURE_PREMIERE", label: "Monthly Premiere", description: "The monthly themed contest, voting, winner marks and the Hall of Fame.", perUser: true },
  VERSUS: { env: "FEATURE_VERSUS", label: "Versus", description: "Head-to-head matches and the Versus ranking chart.", perUser: true },
  PUBLIC_SIGNUP: { env: "FEATURE_PUBLIC_SIGNUP", label: "Public signup", description: "Anyone may create an account. While off, new accounts need an invite code.", perUser: false },
} as const;

export type FlagKey = keyof typeof FLAGS;
export const FLAG_KEYS = Object.keys(FLAGS) as FlagKey[];
export const isFlagKey = (k: string): k is FlagKey => k in FLAGS;

/** The flag's state from the environment, before any per-account override. */
export const flagDefault = (key: FlagKey): boolean => process.env[FLAGS[key].env] === "true";

/** The flag's state for one account. `overrides` are that account's UserFlag rows. */
export function flagOn(key: FlagKey, overrides?: ReadonlyArray<{ flag: string; enabled: boolean }> | null): boolean {
  const mine = FLAGS[key].perUser ? overrides?.find((o) => o.flag === key) : undefined;
  return mine ? mine.enabled : flagDefault(key);
}
