import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { emailWanted } from "@apollo/config";
import { collectDigests, unsubscribe, unsubscribeLink, unsubscribeTokenOk } from "./digest";
import { publishPrompt } from "./simprompt";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
process.env.AUTH_SECRET ??= "test-secret";
process.env.APP_URL = "https://example.test";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT "emailedAt" FROM "Notification" LIMIT 1`; reachable = true; } catch { console.warn("[digest.test] No migrated PostgreSQL: email digest tests SKIPPED."); }

const TAG = `dg${Date.now().toString(36)}`;
const BODY = "# The Moment\n\n" + "A long quiet evening on the terrace above the harbour, with lamps and argument. ".repeat(5);
async function user(name: string, email: string) {
  return db.user.create({ data: { email, emailVerified: new Date(), profile: { create: { username: `${TAG}${name}`, displayName: name } } } });
}
async function wipe() {
  const users = await db.user.findMany({ where: { profile: { username: { startsWith: TAG } } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  await db.simPrompt.deleteMany({ where: { creatorId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

describe.skipIf(!reachable)("notification emails", () => {
  beforeAll(wipe);
  afterAll(async () => { await wipe(); await db.$disconnect(); });

  it("unsubscribe links are signed per account and kind", () => {
    const url = new URL(unsubscribeLink("user1", "comments"));
    expect(url.origin + url.pathname).toBe("https://example.test/unsubscribe");
    const t = url.searchParams.get("t")!;
    expect(unsubscribeTokenOk("user1", "comments", t)).toBe(true);
    expect(unsubscribeTokenOk("user2", "comments", t)).toBe(false);
    expect(unsubscribeTokenOk("user1", "likes", t)).toBe(false);
    expect(unsubscribeTokenOk("user1", "all", t)).toBe(false);
    expect(unsubscribeTokenOk("user1", "nonsense", t)).toBe(false);
  });

  it("preferences: everything on by default, moderation always on", () => {
    expect(emailWanted({}, "comments")).toBe(true);
    expect(emailWanted({ comments: false }, "comments")).toBe(false);
    expect(emailWanted({ comments: false }, "likes")).toBe(true);
    expect(emailWanted({ all: false }, "likes")).toBe(false);
    expect(emailWanted({ all: false, moderation: false }, "moderation")).toBe(true);
  });

  it("gathers unread notifications into one email each, once, respecting preferences", async () => {
    const ann = await user("ann", `${TAG}ann@mail.apollo-test.dev`), bob = await user("bob", `${TAG}bob@mail.apollo-test.dev`), local = await user("loc", `${TAG}loc@dev.local`);
    const p = await publishPrompt(db, { creatorId: ann.id, title: "Terrace Evening", logline: "Lamps and argument above the harbour.", body: BODY, genre: "HISTORICAL", tags: [], era: "1900", place: "A terrace", mode: "PUBLIC", rating: "EVERYONE" });
    const old = new Date(Date.now() - 3600_000), now = new Date();
    const note = (userId: string, type: string, extra: object = {}) => db.notification.create({ data: { userId, type, actorId: bob.id, promptId: p.id, createdAt: old, ...extra } });
    await note(ann.id, "PROMPT_COMMENT");
    await note(ann.id, "PROMPT_LIKE_MILESTONE", { actorId: null, data: { count: 10 } });
    await note(ann.id, "NEW_FOLLOWER", { promptId: null });
    await note(ann.id, "PROMPT_REPLY", { readAt: now });            // already read: not emailed
    await note(ann.id, "PROMPT_COMMENT", { createdAt: now });        // too new: waits
    await note(local.id, "PROMPT_COMMENT");                          // undeliverable address
    await unsubscribe(db, bob.id, "comments");
    await note(bob.id, "PROMPT_COMMENT", { actorId: ann.id });       // switched off
    await note(bob.id, "PROMPT_REMOVED", { actorId: null });         // always sent

    const mine = (await collectDigests(db, now)).filter((d) => [ann.id, bob.id, local.id].includes(d.userId));
    expect(mine.map((d) => d.to).sort()).toEqual([ann.email, bob.email].sort());
    const a = mine.find((d) => d.userId === ann.id)!;
    expect(a.count).toBe(3);
    expect(a.subject).toBe("3 new notifications on APOLLO Simulations");
    expect(a.text).toContain('bob commented on "Terrace Evening"');
    expect(a.text).toContain(`https://example.test/s/${p.slug}`);
    expect(a.text).toContain('"Terrace Evening" reached 10 likes');
    expect(a.text).toContain(`bob started following you\n  https://example.test/@${TAG}bob`);
    expect(a.text).not.toContain("replied");
    expect(a.text).toContain("Stop all optional emails: https://example.test/unsubscribe?");
    expect(a.unsubscribeUrl).toContain("https://example.test/api/unsubscribe?");
    const b = mine.find((d) => d.userId === bob.id)!;
    expect(b.count).toBe(1);
    expect(b.subject).toBe('"Terrace Evening" was removed by a moderator');
    expect(b.text).not.toContain("commented");

    // A second run sends nothing again; the too-new one goes out once it has aged.
    expect((await collectDigests(db, now)).filter((d) => d.userId === ann.id)).toEqual([]);
    const later = (await collectDigests(db, new Date(now.getTime() + 3600_000))).filter((d) => d.userId === ann.id);
    expect(later.length).toBe(1);
    expect(later[0]!.count).toBe(1);
  });
});
