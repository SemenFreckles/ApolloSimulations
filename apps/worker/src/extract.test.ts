import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import yazl from "yazl";
import { describe, expect, it } from "vitest";
import { planBundle } from "@apollo/bundle";
import { extractZip, listZip } from "./extract";

function makeZip(files: Record<string, string>): Promise<string> {
  const zip = new yazl.ZipFile();
  for (const [name, body] of Object.entries(files)) zip.addBuffer(Buffer.from(body), name);
  zip.end();
  const out = path.join(mkdtempSync(path.join(os.tmpdir(), "apollo-test-")), "game.zip");
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on("data", (c: Buffer) => chunks.push(c)).on("end", () => {
      writeFileSync(out, Buffer.concat(chunks));
      resolve(out);
    });
  });
}

describe("zip extraction", () => {
  it("extracts only allowlisted files, re-rooted at the folder holding index.html", async () => {
    const zip = await makeZip({ "game/index.html": "<h1>hi</h1>", "game/js/main.js": "let a = 1;", "game/secret.env": "KEY=1", "notes.md": "x" });
    const plan = planBundle(await listZip(zip));
    const dest = mkdtempSync(path.join(os.tmpdir(), "apollo-out-"));
    await extractZip(zip, plan, dest);
    expect(readFileSync(path.join(dest, "index.html"), "utf8")).toBe("<h1>hi</h1>");
    expect(readFileSync(path.join(dest, "js/main.js"), "utf8")).toBe("let a = 1;");
    expect(existsSync(path.join(dest, "secret.env"))).toBe(false);
    expect(existsSync(path.join(dest, "notes.md"))).toBe(false);
  });

  it("rejects a file that is not a zip with a friendly error", async () => {
    const fake = path.join(mkdtempSync(path.join(os.tmpdir(), "apollo-test-")), "game.zip");
    writeFileSync(fake, "this is not a zip");
    await expect(listZip(fake)).rejects.toThrow(/couldn't read that zip/);
  });
});
