import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import yazl from "yazl";

/** Zips a folder into a Buffer. `prefix` nests everything inside a top-level folder. */
export function zipFolder(dir: string, prefix = ""): Promise<Buffer> {
  const zip = new yazl.ZipFile();
  const walk = (d: string, rel: string) => {
    for (const name of readdirSync(d).sort()) {
      const abs = path.join(d, name);
      const r = rel ? `${rel}/${name}` : name;
      if (statSync(abs).isDirectory()) walk(abs, r);
      else zip.addFile(abs, r);
    }
  };
  walk(dir, prefix);
  zip.end();
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on("data", (c: Buffer) => chunks.push(c)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);
  });
}
