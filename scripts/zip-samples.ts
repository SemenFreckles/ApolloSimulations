// Builds sample-games/dist/*.zip so you can test the upload flow by hand.
import { mkdirSync, createWriteStream } from "node:fs";
import path from "node:path";
import { zipFolder } from "./zip";

const out = path.resolve("sample-games/dist");
mkdirSync(out, { recursive: true });
const jobs: [string, string, boolean][] = [
  ["lunar-drift", "lunar-drift.zip", true], // nested one folder deep, like most "compress folder" zips
  ["signal-memory", "signal-memory.zip", false], // index.html at the zip root
];
for (const [dir, name, nested] of jobs) {
  zipFolder(path.resolve("sample-games", dir), nested ? dir : "").then((buf) => {
    createWriteStream(path.join(out, name)).end(buf);
    console.log("wrote", path.join("sample-games/dist", name));
  });
}
