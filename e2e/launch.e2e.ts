/**
 * End-to-end test of the launch path, in a real browser against a running site:
 *
 *   invite signup → draft → publish → like → comment → remix → share → notify-me → delete account
 *
 * Run the site first (`npm run dev`), then: `npm run e2e`
 *
 * It needs local development sign-in (ALLOW_DEV_LOGIN=true, never available in production)
 * and works with no external keys. It creates two throwaway accounts and two invite codes,
 * and removes everything it made when it finishes, pass or fail.
 *
 *   E2E_BASE_URL   the site to test (default http://localhost:3000)
 *   E2E_HEADED=1   show the browser
 */
import { chromium, type Page } from "playwright";
import { createInvites, prisma, purgeAccount } from "@apollo/db";

const BASE = (process.env.E2E_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const run = Date.now().toString(36).slice(-6);
const CREATOR = `e2e${run}a`, FAN = `e2e${run}b`, LABEL = `e2e ${run}`;
const TITLE = `Lighthouse Keepers ${run}`;
const BODY = [
  "## The moment", "It is the winter of 1904 and the lamp has gone out for the first time in forty years. The supply boat is nine days late, the sea is too high to launch the dinghy, and three keepers share one stove.",
  "## The place", "A granite tower on a rock two miles off a northern coast: a kitchen, a bunk room, an oil store, and one hundred and twelve steps to the lamp room. Gulls, salt, paraffin and wet wool.",
  "## The rules", "Nobody can leave until the boat comes. The log must be written every four hours. Whatever happens on the rock is told truthfully in the log, or not at all.",
].join("\n\n");

let step = 0, failed = false;
const done = (name: string) => console.log(`  ok  ${String(++step).padStart(2)}. ${name}`);
function expect(cond: unknown, what: string): asserts cond { if (!cond) throw new Error(`Expected ${what}`); }
const main = (p: Page) => p.locator("main").innerText();

async function signUp(page: Page, username: string, code: string) {
  await page.goto(`${BASE}/invite/${code}`);
  expect(page.url().startsWith(`${BASE}/signin`), "the invite link to lead to the sign-in page");
  const dev = page.locator('form:has(input[name="username"])');
  expect(await dev.count(), "local development sign-in on the sign-in page (set ALLOW_DEV_LOGIN=true and run the site in development mode)");
  await dev.locator('input[name="username"]').fill(username);
  await dev.locator("button").click();
  await page.waitForSelector("#w-invite");
  expect((await page.inputValue("#w-invite")) === code, "the invite code to be filled in from the link");
  await page.selectOption('select[name="day"]', "9");
  await page.selectOption('select[name="month"]', "4");
  await page.selectOption('select[name="year"]', "1991");
  await page.check('input[name="agree"]');
  await page.click('main form button[type="submit"]');
  await page.waitForSelector("#w-invite", { state: "detached" });
}

async function cleanUp() {
  const users = await prisma.user.findMany({ where: { profile: { username: { in: [CREATOR, FAN] } } }, select: { id: true } });
  // Remixes first, so their parents can go.
  for (const u of users.reverse()) await purgeAccount(prisma, u.id).catch(() => {});
  await prisma.inviteCode.deleteMany({ where: { label: LABEL } });
}

async function test() {
  const probe = await fetch(`${BASE}/s`).catch(() => null);
  expect(probe?.ok, `the site to be running at ${BASE} (start it with \`npm run dev\`)`);
  const [inviteA, inviteB] = await createInvites(prisma, { count: 2, maxUses: 1, label: LABEL });
  const browser = await chromium.launch({ headless: process.env.E2E_HEADED !== "1" });
  try {
    const context = () => browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    const creator = await (await context()).newPage(), fan = await (await context()).newPage(), visitor = await (await context()).newPage();
    for (const p of [creator, fan, visitor]) p.on("pageerror", (e) => { failed = true; console.error(`  page error on ${p.url()}: ${e.message}`); });

    // 1. Invite signup
    await signUp(creator, CREATOR, inviteA!.code);
    expect((await prisma.inviteCode.findUnique({ where: { id: inviteA!.id } }))?.uses === 1, "the invite code to be marked used");
    done("signed up with an invite code, date of birth and agreement to the terms");

    // 2. Draft
    await creator.goto(`${BASE}/s/new`);
    await creator.click('button:has-text("Start freeform")');
    await creator.waitForURL(/\/s\/drafts\/[^/]+$/);
    await creator.fill("#d-title", TITLE);
    await creator.fill("#d-logline", "Three keepers, one dark lamp, and a supply boat nine days late.");
    await creator.fill('textarea[aria-label="The prompt"]', BODY);
    await creator.fill("#d-era", "1904");
    await creator.fill("#d-place", "A rock lighthouse");
    done("wrote a draft");

    // 3. Publish
    await creator.click('button:has-text("Preview & publish")');
    await creator.waitForURL(/\/publish$/);
    expect(/can never be edited/.test(await main(creator)), "the publish screen to warn that publishing is permanent");
    await creator.check('input[name="confirm"]');
    await creator.click('button:has-text("Publish permanently")');
    await creator.waitForURL(/\/s\/[^/]+\?(published|held)=1/);
    const promptPath = new URL(creator.url()).pathname, slug = promptPath.split("/").pop()!;
    const prompt = await prisma.simPrompt.findUnique({ where: { slug } });
    expect(prompt?.status === "LIVE", `the prompt to be live (it is ${prompt?.status}; with a Claude key set, the automatic check may have held it)`);
    await visitor.goto(`${BASE}${promptPath}`);
    expect((await main(visitor)).includes(TITLE), "a signed-out visitor to see the published prompt");
    done(`published at ${promptPath}, visible to everyone`);
    const editable = await prisma.simPrompt.update({ where: { id: prompt.id }, data: { title: "Edited" } }).then(() => true, () => false);
    expect(!editable, "the database to refuse an edit to a published prompt");
    done("the published prompt cannot be edited");

    // 4. Like
    await signUp(fan, FAN, inviteB!.code);
    await fan.goto(`${BASE}${promptPath}`);
    await fan.waitForLoadState("networkidle");
    await fan.click('main button[aria-label^="Like."][aria-pressed="false"]');
    await fan.waitForSelector('main button[aria-label^="Like."][aria-pressed="true"]');
    done("a second invited account liked it");

    // 5. Comment
    await fan.fill('textarea[name="body"]', "I would take the middle watch.");
    await fan.click('button:has-text("Comment")');
    await fan.waitForSelector("text=I would take the middle watch.");
    done("commented");

    // 6. Remix
    await fan.click('main button:has-text("Remix")');
    await fan.waitForURL(/\/s\/drafts\/[^/]+$/);
    await fan.fill("#d-title", `${TITLE}, Summer`);
    await fan.locator('textarea[aria-label="The prompt"], textarea[id^="s-"]').first().press("End");
    await fan.locator('textarea[aria-label="The prompt"], textarea[id^="s-"]').first().pressSequentially(" In this version it is midsummer and the sea is flat calm.");
    await fan.click('button:has-text("Preview & publish")');
    await fan.waitForURL(/\/publish$/);
    await fan.check('input[name="confirm"]');
    await fan.click('button:has-text("Publish permanently")');
    await fan.waitForURL(/\/s\/[^/]+\?(published|held)=1/);
    const remixPath = new URL(fan.url()).pathname;
    expect(/Remixed from/.test(await main(fan)) && (await fan.locator(`main a[href="${promptPath}"]`).count()) > 0, "the remix to credit and link the original");
    done("remixed it; the remix credits the original");

    // 7. Share
    await fan.goto(`${BASE}${promptPath}`);
    await fan.click('main button:has-text("Share")');
    const links = await fan.locator('[role="group"][aria-label="Share"] a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(links.length === 3 && links.every((l) => l.includes(encodeURIComponent(`${BASE}${promptPath}`))), "share links for X, Reddit and WhatsApp carrying the prompt's address");
    await fan.click('[aria-label="Share"] button:has-text("Copy link")');
    await fan.waitForSelector("text=Link copied");
    expect((await fan.evaluate(() => navigator.clipboard.readText())) === `${BASE}${promptPath}`, "the copied link to be the prompt's address");
    const og = await visitor.locator('meta[property="og:image"]').first().getAttribute("content");
    const image = await fetch(og!);
    expect(og === `${BASE}/og/s/${slug}` && image.headers.get("content-type") === "image/png", "the prompt to have its own link-preview image");
    done("shared: link copied, share links and preview image present");

    // 8. Notify me
    await fan.keyboard.press("Escape");
    await fan.click('main button:has-text("Notify me")');
    await fan.waitForSelector("text=1 person wants to enter this world");
    done('"notify me when enterable" counted');

    // 9. Delete account
    await creator.goto(`${BASE}/settings`);
    await creator.click('summary:has-text("Delete my account")');
    await creator.fill("#del-confirm", CREATOR);
    await creator.check('input[name="understand"]');
    await creator.click('button:has-text("Delete my account")');
    await creator.waitForSelector("text=Your account is being deleted");
    const gone = await Promise.all([fetch(`${BASE}${promptPath}`), fetch(`${BASE}/@${CREATOR}`)]);
    expect(gone.every((r) => r.status === 404), "the deleted account's prompt and profile to be hidden at once");
    expect((await fetch(`${BASE}${remixPath}`)).status === 200, "the other person's remix to stay up");
    done("asked to delete the account: prompt and profile hidden immediately, the remix stays");

    const user = await prisma.user.findFirst({ where: { profile: { username: CREATOR } } });
    await purgeAccount(prisma, user!.id);
    await fan.goto(`${BASE}${remixPath}`);
    expect(/Remixed from a prompt that was deleted\./.test(await main(fan)), 'the remix to say "Remixed from a prompt that was deleted."');
    expect((await prisma.simPrompt.count({ where: { slug } })) === 0 && (await prisma.user.count({ where: { id: user!.id } })) === 0, "the account and its prompt to be erased");
    done("after the grace period: account and prompt erased, remix kept and marked");
  } finally {
    await browser.close();
  }
}

test()
  .then(() => { if (failed) throw new Error("A page raised a script error (see above)."); console.log(`\nEnd-to-end test PASSED (${step} steps).`); })
  .catch((e) => { console.error(`\nEnd-to-end test FAILED at step ${step + 1}: ${e instanceof Error ? e.message : e}`); process.exitCode = 1; })
  .finally(async () => { await cleanUp().catch((e) => console.error("Clean-up failed:", e)); await prisma.$disconnect(); process.exit(); });
