import { NextResponse } from "next/server";
import { ROUTES, env, flagOn, romeEnabled, signRomePass } from "@apollo/config";
import { getViewer } from "@/lib/session";

/**
 * The only door to the hidden Rome prototype. With the feature flag on it simply forwards.
 * With it off, an account an admin has switched it on for is forwarded with a signed,
 * short-lived pass; everyone else lands on the hub.
 */
export async function GET() {
  const rome = (process.env.WORLDS_ROME_URL ?? "http://localhost:3100").replace(/\/$/, "");
  if (romeEnabled()) return NextResponse.redirect(rome);
  const viewer = await getViewer();
  if (viewer && flagOn("ROME_SIM", viewer.flags)) {
    return NextResponse.redirect(`${rome}/?pass=${encodeURIComponent(await signRomePass(viewer.id))}`);
  }
  return NextResponse.redirect(`${env().APP_URL}${ROUTES.hub}`);
}
