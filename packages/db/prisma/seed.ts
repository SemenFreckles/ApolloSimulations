import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src";
import { enqueueProcessing, ensureBucket, processQueue, putObject, redis } from "@apollo/infra";
import { zipFolder } from "../../../scripts/zip";

const samples = path.resolve(__dirname, "../../../sample-games");

const users = [
  { email: "admin@apollo.local", username: "mission_control", displayName: "Mission Control", bio: "Staff account.", role: "ADMIN" as const },
  { email: "nova@apollo.local", username: "nova", displayName: "Nova Reyes", bio: "Tiny arcade games, made between classes.", role: "USER" as const },
  { email: "kepler@apollo.local", username: "kepler", displayName: "Kepler Lab", bio: "Physics toys and one-button experiments.", role: "USER" as const },
  { email: "luna@apollo.local", username: "luna", displayName: "Luna Park", bio: "I just play things.", role: "USER" as const },
];

interface SeedGame {
  owner: string; slug: string; title: string; description: string; genre: string; tags: string[];
  controls: string[]; orientation: "LANDSCAPE" | "PORTRAIT"; aspectRatio: string; madeWithAi: boolean;
  sourceName: string; build: () => Promise<Buffer>;
}

const games: SeedGame[] = [
  {
    owner: "nova", slug: "starcatcher", title: "Starcatcher", genre: "arcade", tags: ["casual", "highscore"],
    description: "Catch the falling stars, dodge the red comets. Three lives, endless sky.",
    controls: ["mouse", "touch", "keyboard"], orientation: "LANDSCAPE", aspectRatio: "16:9", madeWithAi: true,
    sourceName: "starcatcher.html", build: async () => readFileSync(path.join(samples, "starcatcher.html")),
  },
  {
    owner: "kepler", slug: "orbit-dodge", title: "Orbit Dodge", genre: "action", tags: ["one-button", "space"],
    description: "Your probe circles a planet. One button reverses its direction. Don't get hit.",
    controls: ["touch", "mouse", "keyboard"], orientation: "LANDSCAPE", aspectRatio: "16:9", madeWithAi: true,
    sourceName: "orbit-dodge.html", build: async () => readFileSync(path.join(samples, "orbit-dodge.html")),
  },
  {
    owner: "kepler", slug: "lunar-drift", title: "Lunar Drift", genre: "simulation", tags: ["physics", "space"],
    description: "Rotate, burn, and set the lander down gently on the gold pad before the fuel runs out.",
    controls: ["keyboard"], orientation: "LANDSCAPE", aspectRatio: "16:9", madeWithAi: false,
    sourceName: "lunar-drift.zip", build: () => zipFolder(path.join(samples, "lunar-drift"), "lunar-drift"),
  },
  {
    owner: "nova", slug: "signal-memory", title: "Signal Memory", genre: "puzzle", tags: ["memory", "casual"],
    description: "Watch the signal, play it back. How many rounds can you hold in your head?",
    controls: ["touch", "mouse"], orientation: "PORTRAIT", aspectRatio: "3:4", madeWithAi: false,
    sourceName: "signal-memory.zip", build: () => zipFolder(path.join(samples, "signal-memory")),
  },
];

async function main() {
  await ensureBucket();
  const ids: Record<string, string> = {};
  for (const u of users) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      // Backdated so seeded creators aren't treated as brand-new accounts.
      create: { email: u.email, name: u.displayName, emailVerified: new Date(), role: u.role, isDemo: u.role !== "ADMIN", accessAt: new Date(), createdAt: new Date(Date.now() - 30 * 86400_000),
        profile: { create: { username: u.username, displayName: u.displayName, bio: u.bio } } },
    });
    ids[u.username] = user.id;
  }
  for (const [a, b] of [["luna", "nova"], ["luna", "kepler"], ["nova", "kepler"]] as const) {
    await prisma.follow.upsert({
      where: { followerId_followingId: { followerId: ids[a]!, followingId: ids[b]! } },
      update: {}, create: { followerId: ids[a]!, followingId: ids[b]! },
    });
  }

  let queued = 0;
  for (const g of games) {
    const ownerId = ids[g.owner]!;
    if (await prisma.game.findUnique({ where: { ownerId_slug: { ownerId, slug: g.slug } } })) continue;
    const game = await prisma.game.create({
      data: {
        ownerId, slug: g.slug, title: g.title, description: g.description, genre: g.genre, controls: g.controls,
        orientation: g.orientation, aspectRatio: g.aspectRatio, madeWithAi: g.madeWithAi, visibility: "PUBLIC",
        tags: { create: g.tags.map((t) => ({ tag: { connectOrCreate: { where: { slug: t }, create: { slug: t, name: t } } } })) },
      },
    });
    const version = await prisma.gameVersion.create({
      data: { gameId: game.id, number: 1, status: "VALIDATING", sourceName: g.sourceName, uploadKey: "", changelog: "Initial release" },
    });
    const uploadKey = `uploads/${game.id}/${version.id}/${g.sourceName}`;
    await putObject(uploadKey, await g.build(), "application/octet-stream");
    await prisma.gameVersion.update({ where: { id: version.id }, data: { uploadKey } });
    // Goes through the real pipeline: the worker validates, processes and screenshots each one.
    await enqueueProcessing(version.id);
    queued++;
  }
  console.log(`Seeded ${users.length} users. Queued ${queued} sample game(s) - they go live once the worker (npm run dev) processes them.`);
  console.log("Sign in on /signin with the dev login as: " + users.map((u) => u.username).join(", "));
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await processQueue().close(); redis().disconnect(); await prisma.$disconnect(); });
