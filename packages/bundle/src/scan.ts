export interface Finding {
  severity: "block" | "warn";
  rule: string;
  message: string;
}

/** Detects native executables by magic number, whatever the file is named. */
export function sniffExecutable(head: Uint8Array): string | null {
  const b = head;
  if (b.length < 4) return null;
  if (b[0] === 0x4d && b[1] === 0x5a) return "Windows executable";
  if (b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return "Linux executable";
  const magic = ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0;
  if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe].includes(magic)) return "macOS executable";
  if (b[0] === 0x23 && b[1] === 0x21) return "shell script";
  return null;
}

const MINER_PATTERNS: [RegExp, string][] = [
  [/coinhive|coin-hive|cryptoloot|crypto-loot|jsecoin|webminepool|minero\.cc|coinimp|deepminer|monerominer/i, "known browser-miner library"],
  [/stratum\+(tcp|ssl):\/\//i, "mining-pool (stratum) URL"],
  [/cryptonight|randomx_|\bxmrig\b/i, "crypto-mining algorithm"],
  [/new\s+(CoinHive|CRLT|Client)\.(Anonymous|User)\s*\(/i, "miner bootstrap call"],
];

const EXTERNAL_URL = /^(https?:)?\/\//i;

/** Pattern scan for the obvious abuse cases: in-browser miners and credential-phishing forms. */
export function scanText(path: string, text: string): Finding[] {
  const findings: Finding[] = [];
  for (const [re, what] of MINER_PATTERNS) {
    if (re.test(text)) findings.push({ severity: "block", rule: "crypto-miner", message: `${path}: contains a ${what}.` });
  }

  if (/\.html?$/i.test(path)) {
    const hasPassword = /<input[^>]+type\s*=\s*["']?password/i.test(text);
    for (const m of text.matchAll(/<form\b[^>]*\baction\s*=\s*["']?([^"'\s>]+)/gi)) {
      if (EXTERNAL_URL.test(m[1]!)) {
        findings.push(
          hasPassword
            ? { severity: "block", rule: "phishing-form", message: `${path}: a password form posts to an external site (${m[1]}).` }
            : { severity: "warn", rule: "external-form", message: `${path}: a form posts to an external site (${m[1]}); it will be blocked by the sandbox.` },
        );
      }
    }
    if (hasPassword && /(paypal|google|microsoft|apple id|facebook|instagram|steam|discord|bank)[^<]{0,80}(sign[ -]?in|log[ -]?in|verify|password)/i.test(text)) {
      findings.push({ severity: "block", rule: "phishing-brand", message: `${path}: looks like a sign-in page imitating another service.` });
    }
    if (/<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]+url\s*=\s*["']?\s*(https?:)?\/\//i.test(text)) {
      findings.push({ severity: "warn", rule: "meta-redirect", message: `${path}: redirects to an external site; this is blocked in the player.` });
    }
  }
  return findings;
}
