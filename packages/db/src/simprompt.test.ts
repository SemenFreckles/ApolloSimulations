import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { LOCKED_COLUMNS, PublishError, approveHeldPrompt, normalizeFields, promptHash, publishDraft, publishPrompt, removePromptForPolicy, restorePrompt, setCommentsEnabled, softDeletePrompt, pinComment } from "./simprompt";

/**
 * These tests need a real PostgreSQL with the migrations applied (the guard is a trigger).
 * They are skipped, loudly, when no database answers at DATABASE_URL.
 */
process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try {
  await db.$queryRaw`SELECT 1 FROM "SimPrompt" LIMIT 1`;
  reachable = true;
} catch {
  console.warn("[simprompt.test] No migrated PostgreSQL at DATABASE_URL: immutability tests SKIPPED.");
}

const BODY = "# The Moment\n\nIt is a warm night in 1985 and the neon along Ocean Drive has just come on. ".repeat(4);
const fields = { title: "Test world", logline: "A test of permanence.", body: BODY, genre: "HISTORICAL" as const, tags: ["neon", "miami"], era: "1985", place: "Miami", mode: "BOTH" as const, rating: "TEEN" as const };
const stamp = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

describe("normalising and hashing", () => {
  it("gives the same hash for the same content and a different one for any change", () => {
    const base = { ...normalizeFields(fields), creatorId: "u1", parentId: null };
    expect(promptHash(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(promptHash({ ...base })).toBe(promptHash(base));
    for (const change of [{ title: "Test world!" }, { logline: "x" }, { body: BODY + "." }, { genre: "SCIFI" as const }, { tags: ["neon"] }, { era: "1986" }, { place: "Tampa" }, { mode: "PUBLIC" as const }, { rating: "MATURE" as const }, { creatorId: "u2" }, { parentId: "p0" }]) {
      expect(promptHash({ ...base, ...change }), JSON.stringify(change)).not.toBe(promptHash(base));
    }
  });
  it("trims, bounds and tidies what a creator typed", () => {
    const f = normalizeFields({ title: "  A   title \n", body: "a\r\nb", tags: "Neon Lights, neon lights, , Synth!", genre: "NOPE", mode: "x", rating: "y" });
    expect(f).toMatchObject({ title: "A title", body: "a\nb", tags: ["neon-lights", "synth"], genre: "OTHER", mode: "BOTH", rating: "EVERYONE" });
    expect(normalizeFields({ title: "x".repeat(500) }).title).toHaveLength(100);
  });
});

describe.skipIf(!reachable)("a published prompt cannot be changed by any path", () => {
  let creator = "";
  let admin = "";
  let promptId = "";
  let original: Awaited<ReturnType<typeof db.simPrompt.findUniqueOrThrow>>;

  beforeAll(async () => {
    const mk = (name: string, role: "USER" | "ADMIN") => db.user.create({ data: { email: `${stamp}-${name}@test.local`, role, emailVerified: new Date(), profile: { create: { username: `${stamp}_${name}`.slice(0, 24), displayName: name } } } });
    creator = (await mk("maker", "USER")).id;
    admin = (await mk("admin", "ADMIN")).id;
    await db.follow.create({ data: { followerId: admin, followingId: creator } });
    const draft = await db.simPromptDraft.create({ data: { ownerId: creator, ...fields } });
    promptId = (await publishDraft(db, draft.id, creator)).id;
    original = await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } });
  });

  afterAll(async () => {
    // Hard deletes are how test and seed data are cleared; the app itself only soft-deletes.
    await db.notification.deleteMany({ where: { OR: [{ userId: { in: [creator, admin] } }, { actorId: { in: [creator, admin] } }] } });
    await db.simPrompt.deleteMany({ where: { creatorId: { in: [creator, admin] }, parentId: { not: null } } });
    await db.simPrompt.deleteMany({ where: { creatorId: { in: [creator, admin] } } });
    await db.user.deleteMany({ where: { id: { in: [creator, admin] } } });
    await db.$disconnect();
  });

  const unchanged = async () => {
    const now = await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } });
    for (const col of LOCKED_COLUMNS) expect(now[col], col).toEqual(original[col]);
    expect(promptHash({ ...now, creatorId: now.creatorId, parentId: now.parentId })).toBe(now.contentHash);
  };

  it("publishes with a hash of its content, discards the draft and tells followers", async () => {
    expect(original.contentHash).toBe(promptHash({ ...normalizeFields(fields), creatorId: creator, parentId: null }));
    expect(await db.simPromptDraft.count({ where: { ownerId: creator } })).toBe(0);
    expect(await db.notification.count({ where: { userId: admin, type: "NEW_PROMPT", promptId } })).toBe(1);
  });

  it("refuses to publish something that is not a prompt yet", async () => {
    await expect(publishPrompt(db, { ...fields, body: "too short", creatorId: creator })).rejects.toBeInstanceOf(PublishError);
    await expect(publishPrompt(db, { ...fields, title: " ", creatorId: creator })).rejects.toBeInstanceOf(PublishError);
  });

  const attempts: Record<string, unknown> = {
    title: "Edited", logline: "Edited", body: BODY + " edited", genre: "SCIFI", tags: ["edited"], era: "2001", place: "Elsewhere",
    mode: "PUBLIC", rating: "EVERYONE", coverKey: "media/x.png", contentHash: "0".repeat(64), publishedAt: new Date(0),
  };

  it.each(Object.keys(attempts))("rejects an ORM update of %s", async (col) => {
    await expect(db.simPrompt.update({ where: { id: promptId }, data: { [col]: attempts[col] } as never })).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.updateMany({ where: { id: promptId }, data: { [col]: attempts[col] } as never })).rejects.toThrow(/immutable/);
    await unchanged();
  });

  it("rejects handing a prompt to another account, re-parenting it, or changing its id", async () => {
    await expect(db.simPrompt.update({ where: { id: promptId }, data: { creatorId: admin } })).rejects.toThrow(/immutable/);
    const other = await publishPrompt(db, { ...fields, title: "Other", creatorId: admin });
    await expect(db.simPrompt.update({ where: { id: promptId }, data: { parentId: other.id } })).rejects.toThrow(/immutable/);
    await expect(db.$executeRaw`UPDATE "SimPrompt" SET "id" = ${"hijack" + stamp} WHERE "id" = ${promptId}`).rejects.toThrow(/immutable/);
    await unchanged();
  });

  it("rejects direct SQL against every locked column, including a locked change smuggled in with an allowed one", async () => {
    for (const col of ["title", "logline", "body", "era", "place", "contentHash", "coverKey"]) {
      await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "${col}" = 'edited by sql' WHERE "id" = $1`, promptId), col).rejects.toThrow(/immutable/);
    }
    // The slug is the prompt's public address: it can never move either.
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "slug" = 'moved' WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    await expect(db.simPrompt.update({ where: { id: promptId }, data: { slug: "moved" } })).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "genre" = 'HORROR' WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "mode" = 'PRIVATE', "rating" = 'EVERYONE' WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "tags" = ARRAY['x'] WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "publishedAt" = now() WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "likeCount" = 5, "title" = 'sneaky' WHERE "id" = $1`, promptId)).rejects.toThrow(/immutable/);
    // A whole-table statement fails too, and changes nothing.
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "body" = "body" || ' ' WHERE "creatorId" = $1`, creator)).rejects.toThrow(/immutable/);
    await unchanged();
  });

  it("rejects an upsert that would rewrite it", async () => {
    await expect(db.simPrompt.upsert({ where: { id: promptId }, update: { title: "Upserted" }, create: { ...normalizeFields(fields), creatorId: creator, contentHash: "x", slug: "upserted-" + stamp } })).rejects.toThrow(/immutable/);
    await unchanged();
  });

  it("lets counters, comment settings and the pinned comment move", async () => {
    await db.simPrompt.update({ where: { id: promptId }, data: { likeCount: { increment: 1 }, viewCount: { increment: 3 } } });
    await setCommentsEnabled(db, promptId, creator, false);
    const comment = await db.simPromptComment.create({ data: { promptId, authorId: admin, body: "First" } });
    await pinComment(db, promptId, creator, comment.id);
    const now = await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } });
    expect(now).toMatchObject({ likeCount: 1, viewCount: 3, commentsEnabled: false, pinnedCommentId: comment.id });
    // Nobody but the creator can change those settings.
    await setCommentsEnabled(db, promptId, admin, true);
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).commentsEnabled).toBe(false);
    await unchanged();
  });

  it("credits a remix to its original for good", async () => {
    const copy = await db.simPromptDraft.create({ data: { ownerId: admin, ...fields, remixOfId: promptId } });
    await expect(publishDraft(db, copy.id, admin)).rejects.toThrow(/word for word/);
    await db.simPromptDraft.delete({ where: { id: copy.id } });
    const draft = await db.simPromptDraft.create({ data: { ownerId: admin, ...fields, title: "Test world, remixed", body: BODY + "\n\nNow it is winter.", remixOfId: promptId } });
    const remix = await publishDraft(db, draft.id, admin);
    expect(remix.parentId).toBe(promptId);
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).remixCount).toBe(1);
    expect(await db.notification.count({ where: { userId: creator, type: "PROMPT_REMIXED", promptId: remix.id } })).toBe(1);
    // Taking the remix down and bringing it back moves the original's count with it.
    await removePromptForPolicy(db, remix.id, "test");
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).remixCount).toBe(0);
    await restorePrompt(db, remix.id);
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).remixCount).toBe(1);
    await expect(db.simPrompt.update({ where: { id: remix.id }, data: { parentId: null } })).rejects.toThrow(/immutable/);
    await expect(db.$executeRawUnsafe(`UPDATE "SimPrompt" SET "parentId" = NULL WHERE "id" = $1`, remix.id)).rejects.toThrow(/immutable/);
  });

  it("moderator removal hides the prompt and alters nothing; restoring brings back the same text", async () => {
    const removed = await removePromptForPolicy(db, promptId, "test removal");
    expect(removed).toMatchObject({ status: "REMOVED", statusReason: "test removal" });
    await unchanged();
    await restorePrompt(db, promptId);
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).status).toBe("LIVE");
    await unchanged();
  });

  it("a held prompt is announced and counted only when a moderator approves it, unaltered", async () => {
    const draft = await db.simPromptDraft.create({ data: { ownerId: creator, ...fields, title: "Held world" } });
    const held = await publishDraft(db, draft.id, creator, { status: "HELD" });
    expect(held.status).toBe("HELD");
    expect(await db.notification.count({ where: { promptId: held.id } })).toBe(0);
    await expect(db.simPrompt.update({ where: { id: held.id }, data: { body: "changed while held" } })).rejects.toThrow(/immutable/);
    const live = await approveHeldPrompt(db, held.id);
    expect(live).toMatchObject({ status: "LIVE", contentHash: held.contentHash, body: held.body });
    expect(await db.notification.count({ where: { userId: admin, type: "NEW_PROMPT", promptId: held.id } })).toBe(1);
    expect(await approveHeldPrompt(db, held.id)).toBeNull();
  });

  it("only the creator can delete, the delete is soft, and the content is still intact underneath", async () => {
    expect(await softDeletePrompt(db, promptId, admin)).toBe(false);
    expect(await softDeletePrompt(db, promptId, creator)).toBe(true);
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: promptId } })).status).toBe("DELETED");
    // A deleted prompt cannot be brought back or taken over by a moderator action.
    expect(await removePromptForPolicy(db, promptId, "late")).toBeNull();
    await unchanged();
  });
});

describe("the application has no code that edits a published prompt", () => {
  const roots = ["apps/web/src", "packages/db/src", "packages/db/prisma"].map((r) => path.resolve(__dirname, "../../..", r));
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) files.push(full);
    }
  };
  roots.forEach(walk);
  const ALLOWED = new Set(["status", "statusReason", "commentsEnabled", "pinnedCommentId", "featured", "flagged", "premiereWon", "viewCount", "likeCount", "commentCount", "remixCount", "wantCount"]);

  it("every simPrompt update in the codebase writes only unlocked fields", () => {
    let seen = 0;
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/simPrompt\.(update|updateMany|upsert)\(\{[\s\S]*?data:\s*\{([\s\S]*?)\}\s*,?\s*\}\)/g)) {
        seen++;
        expect(m[1], file).not.toBe("upsert");
        const keys = [...m[2]!.matchAll(/(?:^|[,{\s])([A-Za-z]+)\s*:/g)].map((k) => k[1]!).filter((k) => !["increment", "decrement", "slice"].includes(k));
        for (const key of keys) expect(ALLOWED.has(key), `${path.relative(process.cwd(), file)} writes SimPrompt.${key}`).toBe(true);
      }
      // No raw SQL touches the table outside migrations.
      expect(/UPDATE\s+"?SimPrompt"?/i.test(src), `${file} has raw SQL against SimPrompt`).toBe(false);
    }
    expect(seen).toBeGreaterThan(3);
  });

  it("creates published prompts in exactly one place", () => {
    const creators = files.filter((f) => /simPrompt\.(create|createMany)\(/.test(readFileSync(f, "utf8"))).map((f) => path.basename(f));
    expect(creators).toEqual(["simprompt.ts"]);
  });
});
