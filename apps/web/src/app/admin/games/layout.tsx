import { requireFeature } from "@/lib/flags";

/** Everything under this folder is part of a feature that can be switched off. */
export default async function Gate({ children }: { children: React.ReactNode }) {
  await requireFeature("GAME_UPLOADS");
  return children;
}
