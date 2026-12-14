// Test-side name scan (audit AD2). The production scanPublic keeps its plain substring check for names. In tests the pages and logs also hold long random
// signatures, in which a short name such as "Neha" can appear by chance, so the TESTS strip only real opaque tokens (40 or more letters and digits with at
// least one digit and no - or _ in them) and then match whole words. Names joined by - or _ are still found.
import { scanPublic, type ScanFinding } from "../src/masking";
const OPAQUE_TOKEN = /[A-Za-z0-9]{40,}/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function scanForTest(text: string, opt: { ignoreStrings?: string[]; forbidden?: string[] } = {}): ScanFinding[] {
  let shown = text; for (const a of opt.ignoreStrings ?? []) if (a) shown = shown.split(a).join(" "); // test side only: strings the page may legitimately show (a registration number, staff contact points)
  const out = scanPublic(shown);
  const rest = shown.replace(OPAQUE_TOKEN, (tok) => (/\d/.test(tok) ? " " : tok)).toLowerCase();
  for (const f of opt.forbidden ?? []) { if (!f) continue; if (new RegExp("(?<![a-z0-9])" + esc(f.toLowerCase()) + "(?![a-z0-9])").test(rest)) out.push({ kind: "forbidden", sample: f }); }
  for (const f of out) if (f.kind === "phone") { const i = shown.indexOf(f.sample); if (i >= 0) f.sample = f.sample + " <<" + shown.slice(Math.max(0, i - 25), i) + "|" + shown.slice(i + f.sample.length, i + f.sample.length + 25) + ">>"; } // context for a failure message
  return out;
}
