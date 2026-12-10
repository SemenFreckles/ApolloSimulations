import { chromium } from "playwright";
import { env } from "@apollo/config";

export interface BootResult {
  ok: boolean;
  /** Friendly reason when ok is false. */
  failure?: string;
  /** Uncaught exceptions and console errors seen while booting. */
  errors: string[];
  screenshot?: Buffer;
}

/**
 * Loads a build in headless Chromium to prove it boots, and captures the thumbnail.
 * The browser may only talk to the build's own origin: every other request is aborted.
 */
export async function bootAndCapture(url: string, portrait: boolean): Promise<BootResult> {
  const args = ["--mute-audio", "--autoplay-policy=no-user-gesture-required"];
  if (env().PLAY_HOST_RESOLVER_RULES) args.push(`--host-resolver-rules=${env().PLAY_HOST_RESOLVER_RULES}`);
  const browser = await chromium.launch({ args });
  const errors: string[] = [];
  try {
    const context = await browser.newContext({ viewport: portrait ? { width: 540, height: 960 } : { width: 1280, height: 720 }, serviceWorkers: "block" });
    const origin = new URL(url).origin;
    await context.route("**/*", (route) => {
      const u = route.request().url();
      return u.startsWith(origin + "/") || u.startsWith("data:") || u.startsWith("blob:") ? route.continue() : route.abort("blockedbyclient");
    });
    const page = await context.newPage();
    let crashed = false;
    page.on("crash", () => (crashed = true));
    page.on("pageerror", (e) => errors.push(`Uncaught: ${e.message}`.slice(0, 300)));
    page.on("console", (m) => m.type() === "error" && errors.push(`console.error: ${m.text()}`.slice(0, 300)));
    page.on("dialog", (d) => d.dismiss().catch(() => {}));

    let status = 0;
    try {
      const res = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
      status = res?.status() ?? 0;
    } catch (e) {
      return { ok: false, failure: "Your game didn't finish loading within 30 seconds.", errors: [...errors, String((e as Error).message).split("\n")[0]!] };
    }
    if (status >= 400) return { ok: false, failure: `The game's index.html failed to load (HTTP ${status}).`, errors };

    // Give the game a moment to draw its first frames.
    await page.waitForTimeout(2500);
    if (crashed) return { ok: false, failure: "Your game crashed the browser tab while starting up.", errors };
    const screenshot = await page.screenshot({ type: "jpeg", quality: 82 });
    return { ok: true, errors: errors.slice(0, 20), screenshot };
  } finally {
    await browser.close();
  }
}
