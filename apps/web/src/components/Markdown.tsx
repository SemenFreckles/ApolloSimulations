import { Fragment, type ReactNode } from "react";

/**
 * A small Markdown renderer for prompts. It builds React elements directly and never injects
 * HTML, so nothing a creator writes can become markup or script. Supported: headings, bold,
 * italic, inline code, links (http/https only), lists, quotes, rules and fenced code.
 */

function inline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*|_[^_\n]+_)|(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  let last = 0;
  let n = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${key}-${n++}`;
    if (m[1]) out.push(<code key={k} className="rounded bg-raised px-1.5 py-0.5 text-[0.9em]">{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k} className="font-semibold text-ink">{inline(tok.slice(2, -2), k)}</strong>);
    else if (m[3]) out.push(<em key={k}>{inline(tok.slice(1, -1), k)}</em>);
    else {
      const split = tok.indexOf("](");
      out.push(<a key={k} href={tok.slice(split + 2, -1)} target="_blank" rel="nofollow noopener noreferrer ugc" className="text-sun underline-offset-2 hover:underline">{tok.slice(1, split)}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const HEADING = ["mt-10 text-2xl font-semibold tracking-tight", "mt-9 text-xl font-semibold tracking-tight", "mt-7 text-lg font-semibold", "mt-6 font-semibold"];
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;

export function Markdown({ source, className = "" }: { source: string; className?: string }) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const key = `b${i}`;
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.startsWith("```"); i++) code.push(lines[i]!);
      i++;
      blocks.push(<pre key={key} className="mt-4 overflow-x-auto rounded-xl border border-line bg-void p-4 text-sm"><code>{code.join("\n")}</code></pre>);
      continue;
    }
    const h = /^(#{1,4})\s+(.*?)\s*#*$/.exec(line);
    if (h) {
      const level = h[1]!.length;
      const Tag = (["h2", "h3", "h4", "h5"] as const)[level - 1]!;
      blocks.push(<Tag key={key} className={`${HEADING[level - 1]} text-ink first:mt-0`}>{inline(h[2]!, key)}</Tag>);
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push(<hr key={key} className="my-8 border-line" />);
      i++;
      continue;
    }
    if (line.startsWith(">")) {
      const quote: string[] = [];
      for (; i < lines.length && lines[i]!.startsWith(">"); i++) quote.push(lines[i]!.replace(/^>\s?/, ""));
      blocks.push(<blockquote key={key} className="mt-4 border-l-2 border-sun/60 pl-4 italic text-dim">{quote.map((q, n) => <Fragment key={n}>{n > 0 && <br />}{inline(q, `${key}-${n}`)}</Fragment>)}</blockquote>);
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      for (; i < lines.length && (LIST_ITEM.test(lines[i]!) || (/^\s{2,}\S/.test(lines[i]!) && items.length > 0)); i++) {
        if (LIST_ITEM.test(lines[i]!)) items.push(lines[i]!.replace(LIST_ITEM, ""));
        else items[items.length - 1] += ` ${lines[i]!.trim()}`;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(<List key={key} className={`mt-4 space-y-2 pl-6 ${ordered ? "list-decimal" : "list-disc"} marker:text-dim`}>{items.map((it, n) => <li key={n} className="pl-1">{inline(it, `${key}-${n}`)}</li>)}</List>);
      continue;
    }
    const para: string[] = [];
    for (; i < lines.length && lines[i]!.trim() && !/^(#{1,4}\s|>|```)/.test(lines[i]!) && !LIST_ITEM.test(lines[i]!); i++) para.push(lines[i]!);
    blocks.push(<p key={key} className="mt-4">{para.map((p, n) => <Fragment key={n}>{n > 0 && <br />}{inline(p, `${key}-${n}`)}</Fragment>)}</p>);
  }
  return <div className={`text-[16px] leading-[1.75] text-ink/90 [&>*:first-child]:mt-0 ${className}`}>{blocks}</div>;
}
