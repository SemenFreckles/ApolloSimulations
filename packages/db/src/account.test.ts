import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { DELETION_GRACE_DAYS, cancelDeletion, exportAccount, purgeAccount, purgeDue, requestDeletion } from "./account";
import { toggleInterest } from "./beta";
import { publishPrompt } from "./simprompt";
import { chart } from "./simrank";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT "deletedParentId" FROM "SimPrompt" LIMIT 1`; reachable = true; } catch { console.warn("[account.test] No migrated PostgreSQL: account deletion tests SKIPPED."); }

/**
 * The rule these tests prove: a published prompt can be DELETED, never EDITED, and deleting
 * an account does not take other people's work with it.
 */
describe.skipIf(!reachable)("account deletion and export", () => {
  const stamp = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const body = (n: string) => `A world used only to test account deletion, number ${n}. `.repeat(6);
  const u: Record<string, string> = {};
  const p: Record<string, string> = {};
  const user = async (key: string) => { u[key] = (await db.user.create({ data: { email: `${stamp}-${key}@test.local`, emailVerified: new Date(), birthDate: new Date("1990-03-05"), profile: { create: { username: `${stamp}_${key}`, displayName: key, bio: "bio" } } } })).id; };
  const publish = async (key: string, creator: string, parent?: string) => {
    p[key] = (await publishPrompt(db, { creatorId: u[creator]!, title: `${stamp} ${key}`, logline: "x", body: body(key), genre: "SPORTS", tags: [stamp], era: "", place: "", mode: "BOTH", rating: "EVERYONE", parentId: parent ? p[parent] : null })).id;
  };
  const get = (key: string) => db.simPrompt.findUnique({ where: { id: p[key]! } });

  beforeAll(async () => {
    for (const k of ["leaver", "stayer", "reader"]) await user(k);
    await publish("original", "leaver");
    await publish("ownRemix", "leaver", "original"); // the leaver remixed their own prompt
    await publish("theirRemix", "stayer", "original"); // someone else remixed it
    await publish("other", "stayer");
    await publish("leaverRemixOfOther", "leaver", "other");
    // The leaver's marks on someone else's prompt.
    await db.simPromptLike.createMany({ data: [{ userId: u.leaver!, promptId: p.other! }, { userId: u.reader!, promptId: p.other! }] });
    await db.simPromptComment.create({ data: { promptId: p.other!, authorId: u.leaver!, body: "from the leaver" } });
    await db.simPromptComment.create({ data: { promptId: p.other!, authorId: u.reader!, body: "from the reader" } });
    await db.simPrompt.update({ where: { id: p.other! }, data: { likeCount: 2, commentCount: 2 } });
    await toggleInterest(db, u.leaver!, p.other!);
    await toggleInterest(db, u.reader!, p.other!);
    await toggleInterest(db, u.reader!, p.original!);
    await db.simPromptDraft.create({ data: { ownerId: u.leaver!, title: "unfinished" } });
    await db.follow.create({ data: { followerId: u.reader!, followingId: u.leaver! } });
    await db.legalAcceptance.create({ data: { userId: u.leaver!, doc: "terms", version: "test" } });
  });
  afterAll(async () => {
    await db.simPrompt.deleteMany({ where: { tags: { has: stamp }, parentId: { not: null } } });
    await db.simPrompt.deleteMany({ where: { tags: { has: stamp } } });
    await db.user.deleteMany({ where: { email: { startsWith: `${stamp}-` } } });
    await db.$disconnect();
  });

  it("exports everything the person made as plain data", async () => {
    const data = (await exportAccount(db, u.leaver!))!;
    expect(data.account).toMatchObject({ email: `${stamp}-leaver@test.local`, dateOfBirth: "1990-03-05" });
    expect(data.account.legalAgreements).toHaveLength(1);
    expect(data.profile).toMatchObject({ username: `${stamp}_leaver`, bio: "bio" });
    expect(data.prompts.map((x) => x.title).sort()).toEqual([`${stamp} leaverRemixOfOther`, `${stamp} original`, `${stamp} ownRemix`]);
    expect(data.prompts.find((x) => x.title.endsWith("original"))!.body).toBe(body("original").trim());
    expect(data.drafts.map((d) => d.title)).toEqual(["unfinished"]);
    expect(data.comments.map((c) => c.body)).toEqual(["from the leaver"]);
    expect(data.likes).toHaveLength(1);
    expect(data.notifyMeWhenEnterable).toHaveLength(1);
    expect(data.followerCount).toBe(1);
    // Nobody else's content or identity is in it.
    const text = JSON.stringify(data);
    expect(text).not.toContain("from the reader");
    expect(text).not.toContain(`${stamp}-reader@test.local`);
    expect(text).not.toContain(`${stamp}-stayer@test.local`);
    expect(await exportAccount(db, "nobody")).toBeNull();
  });

  it("hides the account's prompts the moment deletion is asked for, and brings them back on cancel", async () => {
    const now = new Date();
    const when = await requestDeletion(db, u.leaver!, now);
    expect(when!.getTime()).toBe(now.getTime() + DELETION_GRACE_DAYS * 86400_000);
    expect(DELETION_GRACE_DAYS).toBe(14);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.leaver! } })).status).toBe("DELETING");
    // Charts and lists read only active accounts.
    const listed = async () => (await chart(db, "trending", { mature: false, genre: "SPORTS", take: 100 })).map((r) => r.id);
    expect(await listed()).not.toContain(p.original);
    expect(await listed()).toContain(p.other);
    // Asking twice changes nothing; nothing is erased during the grace period.
    expect(await requestDeletion(db, u.leaver!)).toBeNull();
    expect(await purgeDue(db, new Date(now.getTime() + 13 * 86400_000))).toEqual([]);
    expect(await get("original")).not.toBeNull();
    expect(await cancelDeletion(db, u.leaver!)).toBe(true);
    expect(await cancelDeletion(db, u.leaver!)).toBe(false);
    expect(await db.user.findUniqueOrThrow({ where: { id: u.leaver! } })).toMatchObject({ status: "ACTIVE", deleteAfter: null, deletionRequestedAt: null });
    expect(await listed()).toContain(p.original);
  });

  it("still refuses every edit: a remix cannot be cut loose from an original that exists", async () => {
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { parentId: null } })).rejects.toThrow(/immutable/);
    await expect(db.$executeRaw`UPDATE "SimPrompt" SET "parentId" = NULL WHERE "id" = ${p.theirRemix}`).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { parentId: p.other! } })).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { deletedParentId: "made-up" } })).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: p.original! }, data: { body: "edited" } })).rejects.toThrow(/immutable/);
    expect((await get("theirRemix"))!.parentId).toBe(p.original);
  });

  it("erases the account and its published prompts after the grace period", async () => {
    const now = new Date();
    await requestDeletion(db, u.leaver!, now);
    const before = (await get("theirRemix"))!;
    const done = await purgeDue(db, new Date(now.getTime() + 14 * 86400_000 + 1000));
    expect(done.filter((d) => d.userId === u.leaver)).toEqual([{ userId: u.leaver, prompts: 3, orphanedRemixes: 1, storageKeys: [] }]);
    // Deleted: the account, its prompts (including its own remixes), drafts, marks and agreements.
    expect(await db.user.findUnique({ where: { id: u.leaver! } })).toBeNull();
    expect(await db.profile.findUnique({ where: { username: `${stamp}_leaver` } })).toBeNull();
    for (const k of ["original", "ownRemix", "leaverRemixOfOther"]) expect(await get(k), k).toBeNull();
    expect(await db.simPromptDraft.count({ where: { ownerId: u.leaver! } })).toBe(0);
    expect(await db.simPromptComment.count({ where: { authorId: u.leaver! } })).toBe(0);
    expect(await db.legalAcceptance.count({ where: { userId: u.leaver! } })).toBe(0);
    expect(await db.enterInterest.count({ where: { promptId: p.original! } })).toBe(0);

    // Someone else's remix of a deleted prompt stays up, word for word, and remembers it was a remix.
    const after = (await get("theirRemix"))!;
    expect(after.parentId).toBeNull();
    expect(after.deletedParentId).toBe(p.original);
    expect({ ...after, parentId: before.parentId, deletedParentId: null }).toEqual(before);
    expect(after.contentHash).toBe(before.contentHash);

    // Other people's prompts keep only other people's marks.
    expect(await get("other")).toMatchObject({ likeCount: 1, commentCount: 1, wantCount: 1, remixCount: 0, status: "LIVE" });
    expect(await db.simPromptComment.findMany({ where: { promptId: p.other! }, select: { body: true } })).toEqual([{ body: "from the reader" }]);
    expect(await db.user.count({ where: { id: { in: [u.stayer!, u.reader!] } } })).toBe(2);
  });

  it("the remix that outlived its original is as locked as ever", async () => {
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { body: "edited" } })).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { deletedParentId: null } })).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: p.theirRemix! }, data: { parentId: p.other! } })).rejects.toThrow(/immutable/);
    expect(await purgeAccount(db, "nobody")).toBeNull();
  });
});
