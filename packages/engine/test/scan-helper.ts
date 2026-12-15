// Test-side name scan (audit AD2). The production scanPublic keeps its plain substring check for names. In tests the pages and logs also hold long random
// signatures, in which a short name such as "Neha" can appear by chance, so the TESTS strip only real opaque tokens (40 or more letters and digits with at
// least one digit and no - or _ in them) and then match whole words. Names joined by - or _ are still found.
import { scanPublic, type ScanFinding } from "../src/masking";
const OPAQUE_TOKEN = /[A-Za-z0-9]{40,}/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Test side only (audit B4): random hashes, signatures and keys in a page are read as phone numbers now and then (a run of 13+ digits). They are blanked here, in ONE place:
 *  opaque tokens of 24 or more letters, digits and + / = that contain a digit and no - or _ (so names joined by - or _ are still found); hex runs of 14 or more (the shortened hash cells and ids); never anything shorter, so a real 10-digit number or an email stays. The production scanner (log.ts, masking.ts) is not touched. */
export const stripOpaqueForTest = (text: string): string => text.replace(/(?<![A-Za-z0-9+/=_-])(?=[A-Za-z0-9+/=]*\d)[A-Za-z0-9+/=]{24,}(?![A-Za-z0-9+/=_-])/g, " ").replace(/(?<![A-Za-z0-9])[0-9a-fA-F]{14,}(?![A-Za-z0-9])/g, " ");
export function scanForTest(text: string, opt: { ignoreStrings?: string[]; forbidden?: string[] } = {}): ScanFinding[] {
  let shown = stripOpaqueForTest(text); for (const a of opt.ignoreStrings ?? []) if (a) shown = shown.split(a).join(" "); // test side only: strings the page may legitimately show (a registration number, staff contact points)
  const out = scanPublic(shown);
  const rest = shown.replace(OPAQUE_TOKEN, (tok) => (/\d/.test(tok) ? " " : tok)).toLowerCase();
  for (const f of opt.forbidden ?? []) { if (!f) continue; if (new RegExp("(?<![a-z0-9])" + esc(f.toLowerCase()) + "(?![a-z0-9])").test(rest)) out.push({ kind: "forbidden", sample: f }); }
  for (const f of out) if (f.kind === "phone") { const i = shown.indexOf(f.sample); if (i >= 0) f.sample = f.sample + " <<" + shown.slice(Math.max(0, i - 25), i) + "|" + shown.slice(i + f.sample.length, i + f.sample.length + 25) + ">>"; } // context for a failure message
  return out;
}
