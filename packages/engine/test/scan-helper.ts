// Test-side name scan (audit AD2). The production scanPublic keeps its plain substring check for names. In tests the pages and logs also hold long random
// signatures, in which a short name such as "Neha" can appear by chance, so the TESTS strip only real opaque tokens (40 or more letters and digits with at
// least one digit and no - or _ in them) and then match whole words. Names joined by - or _ are still found.
import { scanPublic, type ScanFinding } from "../src/masking";
const OPAQUE_TOKEN = /[A-Za-z0-9]{40,}/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Test side only (narrowed again after round 5): ONLY the exact shapes that are random by construction are blanked, in one place:
 *  (1) a hash or signature value in the embedded JSON: "hash" and "prev" are exactly 64 hex characters, "headHash" and "fileSha256" exactly 64 hex, "sig" exactly 86 base64url characters, "publicKey" exactly 43 base64url,
 *      "kid" exactly 16 hex; a value of any other shape (a phone number put there, for example) is NOT blanked and is scanned;
 *  (2) the shortened hash cell of the log table: exactly 16 hex characters and an ellipsis inside <td>...</td>;
 *  (3) the head hash line: "head " and exactly 64 hex characters.
 *  Everything else, including any other long token or run of digits, is scanned. The production scanner (log.ts, masking.ts) is not touched. */
export const stripOpaqueForTest = (text: string): string => text
  .replace(/"(?:hash|prev|headHash|fileSha256)":"[0-9a-f]{64}"/g, '"x":""')
  .replace(/"sig":"[A-Za-z0-9_-]{86}"/g, '"x":""')
  .replace(/"publicKey":"[A-Za-z0-9_-]{43}"/g, '"x":""')
  .replace(/"kid":"[0-9a-f]{16}"/g, '"x":""')
  .replace(/<td>[0-9a-f]{16}…<\/td>/g, "<td></td>")
  .replace(/head [0-9a-f]{64}/g, "head ");
export function scanForTest(text: string, opt: { ignoreStrings?: string[]; forbidden?: string[] } = {}): ScanFinding[] {
  let shown = stripOpaqueForTest(text); for (const a of opt.ignoreStrings ?? []) if (a) shown = shown.split(a).join(" "); // test side only: strings the page may legitimately show (a registration number, staff contact points)
  const out = scanPublic(shown);
  const rest = shown.replace(OPAQUE_TOKEN, (tok) => (/\d/.test(tok) ? " " : tok)).toLowerCase();
  for (const f of opt.forbidden ?? []) { if (!f) continue; if (new RegExp("(?<![a-z0-9])" + esc(f.toLowerCase()) + "(?![a-z0-9])").test(rest)) out.push({ kind: "forbidden", sample: f }); }
  for (const f of out) if (f.kind === "phone") { const i = shown.indexOf(f.sample); if (i >= 0) f.sample = f.sample + " <<" + shown.slice(Math.max(0, i - 25), i) + "|" + shown.slice(i + f.sample.length, i + f.sample.length + 25) + ">>"; } // context for a failure message
  return out;
}
