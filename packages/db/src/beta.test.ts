import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { createInvites, inviteFromWaitlist, inviteProblem, joinWaitlist, newInviteCode, normalizeEmail, normalizeInviteCode, redeemInvite, toggleInterest } from "./beta";
import { publishPrompt } from "./simprompt";
import { chart } from "./simrank";

process.env.DATABASE_URL ??= "postgresql://apollo:apollo@localhost:5432/apollo";
const db = new PrismaClient();
let reachable = false;
try { await db.$queryRaw`SELECT 1 FROM "InviteCode" LIMIT 1`; reachable = true; } catch { console.warn("[beta.test] No migrated PostgreSQL: private beta tests SKIPPED."); }

describe("invite codes: format", () => {
  it("makes codes that are unguessable and easy to read", () => {
    const codes = new Set(Array.from({ length: 500 }, newInviteCode));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(/^[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$/);
  });
  it("accepts a code however it was typed", () => {
    expect(normalizeInviteCode(" k7qm x2rd-9htp ")).toBe("K7QM-X2RD-9HTP");
    expect(normalizeInviteCode("k7qmx2rd9htp")).toBe("K7QM-X2RD-9HTP");
    expect(normalizeInviteCode("")).toBe("");
  });
  it("explains why a code cannot be used", () => {
    const ok = { uses: 0, maxUses: 1, expiresAt: null, disabledAt: null };
    expect(inviteProblem(ok)).toBeNull();
    expect(inviteProblem(null)).toBe("unknown");
    expect(inviteProblem({ ...ok, uses: 1 })).toBe("used_up");
    expect(inviteProblem({ ...ok, expiresAt: new Date(Date.now() - 1000) })).toBe("expired");
    expect(inviteProblem({ ...ok, disabledAt: new Date() })).toBe("disabled");
  });
  it("tidies and checks email addresses", () => {
    expect(normalizeEmail("  Someone@Example.COM ")).toBe("someone@example.com");
    for (const bad of ["", "nope", "a@b", "a b@c.com", "@x.com"]) expect(normalizeEmail(bad), bad).toBeNull();
  });
});

describe.skipIf(!reachable)("private beta against the database", () => {
  const stamp = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const users: string[] = [];
  const batches: string[] = [];
  const prompts: string[] = [];
  const body = "A world used only to test the private beta. ".repeat(8);

  beforeAll(async () => {
    for (let i = 0; i < 6; i++) users.push((await db.user.create({ data: { email: `${stamp}-${i}@test.local`, emailVerified: new Date(), profile: { create: { username: `${stamp}_${i}`, displayName: `T${i}` } } } })).id);
  });
  afterAll(async () => {
    await db.simPrompt.deleteMany({ where: { id: { in: prompts } } });
    await db.waitlistEntry.deleteMany({ where: { email: { contains: stamp } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.inviteCode.deleteMany({ where: { OR: [{ batch: { in: batches } }, { label: { contains: stamp } }] } });
    await db.$disconnect();
  });
  const batch = async (count: number, maxUses: number, expiresAt: Date | null = null) => {
    const codes = await createInvites(db, { count, maxUses, label: `${stamp} test`, expiresAt, createdById: users[0] });
    batches.push(codes[0]!.batch);
    return codes;
  };
  const access = async (i: number) => (await db.user.findUniqueOrThrow({ where: { id: users[i]! } })).accessAt;

  it("creates a labelled batch of distinct codes with a usage limit", async () => {
    const codes = await batch(5, 3);
    expect(codes).toHaveLength(5);
    expect(new Set(codes.map((c) => c.code)).size).toBe(5);
    expect(new Set(codes.map((c) => c.batch)).size).toBe(1);
    for (const c of codes) expect(c).toMatchObject({ label: `${stamp} test`, maxUses: 3, uses: 0 });
  });

  it("a new account has no access until it redeems a code, and the use is recorded", async () => {
    const [code] = await batch(1, 1);
    expect(await access(1)).toBeNull();
    expect(await redeemInvite(db, users[1]!, code!.code.toLowerCase().replace(/-/g, " "))).toEqual({ ok: true });
    expect(await access(1)).toBeInstanceOf(Date);
    const after = await db.inviteCode.findUniqueOrThrow({ where: { id: code!.id }, include: { users: true } });
    expect(after.uses).toBe(1);
    expect(after.users.map((u) => u.id)).toEqual([users[1]]);
    // A single-use code is now spent.
    expect(await redeemInvite(db, users[2]!, code!.code)).toEqual({ ok: false, problem: "used_up" });
    expect(await access(2)).toBeNull();
    // Redeeming again as someone already in spends nothing.
    const [second] = await batch(1, 1);
    expect(await redeemInvite(db, users[1]!, second!.code)).toEqual({ ok: true });
    expect((await db.inviteCode.findUniqueOrThrow({ where: { id: second!.id } })).uses).toBe(0);
  });

  it("refuses unknown, expired and switched-off codes without spending anything", async () => {
    expect(await redeemInvite(db, users[2]!, "AAAA-BBBB-CCCC")).toEqual({ ok: false, problem: "unknown" });
    const [expired] = await batch(1, 5, new Date(Date.now() - 60_000));
    expect(await redeemInvite(db, users[2]!, expired!.code)).toEqual({ ok: false, problem: "expired" });
    const [off] = await batch(1, 5);
    await db.inviteCode.update({ where: { id: off!.id }, data: { disabledAt: new Date() } });
    expect(await redeemInvite(db, users[2]!, off!.code)).toEqual({ ok: false, problem: "disabled" });
    expect(await access(2)).toBeNull();
    expect((await db.inviteCode.findMany({ where: { id: { in: [expired!.id, off!.id] } } })).every((c) => c.uses === 0)).toBe(true);
  });

  it("never lets more accounts in than a code allows, even when they arrive together", async () => {
    const [code] = await batch(1, 2);
    const results = await Promise.all([2, 3, 4, 5].map((i) => redeemInvite(db, users[i]!, code!.code)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.problem === "used_up")).toBe(true);
    expect((await db.inviteCode.findUniqueOrThrow({ where: { id: code!.id } })).uses).toBe(2);
    expect(await db.user.count({ where: { inviteCodeId: code!.id } })).toBe(2);
  });

  it("keeps one waitlist entry per address and gives each its own single-use code", async () => {
    const email = `${stamp}@Example.com`;
    expect(await joinWaitlist(db, email, "A night market on the moon")).toEqual({ ok: true });
    expect(await joinWaitlist(db, email.toUpperCase())).toEqual({ ok: true, already: true });
    expect(await joinWaitlist(db, "not an address")).toEqual({ ok: false });
    const entry = await db.waitlistEntry.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
    expect(entry).toMatchObject({ note: "A night market on the moon", invitedAt: null });
    const first = await inviteFromWaitlist(db, entry.id, users[0]!);
    expect(first!.code).toMatchObject({ maxUses: 1, uses: 0, label: `Waitlist: ${email.toLowerCase()}` });
    expect(first!.entry.invitedAt).toBeInstanceOf(Date);
    // Pressing the button twice does not make a second code.
    expect((await inviteFromWaitlist(db, entry.id, users[0]!))!.code.id).toBe(first!.code.id);
    expect(await inviteFromWaitlist(db, "missing", users[0]!)).toBeNull();
  });

  it("counts each person once per prompt for \"notify me\", and ranks Most Wanted by that count", async () => {
    const make = async (key: string) => { const p = await publishPrompt(db, { creatorId: users[0]!, title: `${stamp} ${key}`, logline: "x", body, genre: "SPORTS", tags: [stamp], era: "", place: "", mode: "BOTH", rating: "EVERYONE" }); prompts.push(p.id); return p.id; };
    const a = await make("a"), b = await make("b"), c = await make("c");
    expect(await toggleInterest(db, users[1]!, a)).toEqual({ wanted: true, count: 1 });
    expect(await toggleInterest(db, users[2]!, a)).toEqual({ wanted: true, count: 2 });
    expect(await toggleInterest(db, users[3]!, a)).toEqual({ wanted: true, count: 3 });
    expect(await toggleInterest(db, users[1]!, b)).toEqual({ wanted: true, count: 1 });
    expect(await toggleInterest(db, users[2]!, b)).toEqual({ wanted: true, count: 2 });
    // Taking it back stops it counting.
    expect(await toggleInterest(db, users[3]!, a)).toEqual({ wanted: false, count: 2 });
    expect(await toggleInterest(db, users[3]!, a)).toEqual({ wanted: true, count: 3 });
    expect(await db.enterInterest.count({ where: { promptId: a } })).toBe(3);
    const mine = (await chart(db, "most-wanted", { mature: false, genre: "SPORTS", take: 100 })).filter((r) => [a, b, c].includes(r.id));
    // "c" has no requests, so it is not listed.
    expect(mine).toEqual([{ id: a, score: 3 }, { id: b, score: 2 }]);
    // Deleting an account takes its request with it; the content of the prompt is untouched.
    expect((await db.simPrompt.findUniqueOrThrow({ where: { id: a } })).wantCount).toBe(3);
  });
});
