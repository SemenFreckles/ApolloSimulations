import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { flagOn, type FlagKey } from "@apollo/config";
import { getViewer, type Viewer } from "./session";

/** Whether a feature is on for this visitor: the environment flag, or their own override. */
export const featureOn = (flag: FlagKey, viewer: Pick<Viewer, "flags"> | null): boolean => flagOn(flag, viewer?.flags);

/**
 * For pages, layouts and server actions behind a flag: while the feature is off for this
 * visitor the request ends as a 404, exactly as if the feature did not exist.
 */
export async function requireFeature(flag: FlagKey): Promise<void> {
  if (!featureOn(flag, await getViewer())) notFound();
}

/** For API route handlers: a 404 response to return when the feature is off, else null. */
export async function featureOff(flag: FlagKey): Promise<NextResponse | null> {
  return featureOn(flag, await getViewer()) ? null : NextResponse.json({ error: "Not found" }, { status: 404 });
}
