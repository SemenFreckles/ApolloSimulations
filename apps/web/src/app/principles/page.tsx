import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { BRAND } from "@apollo/config";
import { Markdown } from "@/components/Markdown";

export const metadata = { title: "Principles" };

/** docs/principles.md, shown as it is written. The file is the single source. */
export default async function Principles() {
  const source = await readFile(path.join(process.cwd(), "../../docs/principles.md"), "utf8").catch(() => readFile(path.join(process.cwd(), "docs/principles.md"), "utf8"));
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm text-dim">{BRAND.name}</p>
      <Markdown source={source} className="mt-2" />
      <p className="mt-10 border-t border-line pt-6 text-sm"><Link href="/creator-promise" className="text-sun hover:underline">Read the Creator Credit Promise</Link></p>
    </div>
  );
}
