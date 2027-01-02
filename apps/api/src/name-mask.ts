// Project TOWNHALL. Date 2027-01-02. Purpose: hide names in the text typed against an official, BEFORE it is written to the signed log.
// The name matching is ported from the 0.3.16 output masking (pull request 32). Known names are hidden in designation and role title;
// authority and note are hidden whole, because a stranger's name typed there cannot be recognised.
import { maskName } from "../../../packages/engine/src/masking";

interface Folded { s: string; from: number[]; to: number[]; bound: boolean[] }
const DROP = /^[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Cc}\p{Mn}\p{Me}]$/u;
const SEPARATOR = /^[\s\p{Z}\p{P}\p{S}\p{N}]$/u; // digits are boundaries too ("Meera1Krishnan"); names have no digits
/** Look-alike letters from other scripts folded to the Latin letter they imitate (a small list: Cyrillic and Greek). */
const CONFUSABLE: Record<string, string> = { "\u0430": "a", "\u0435": "e", "\u043E": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x", "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u043A": "k", "\u043C": "m", "\u043D": "h", "\u0442": "t", "\u0432": "b", "\u03BF": "o", "\u03B1": "a", "\u03BD": "v", "\u03B9": "i", "\u03BA": "k", "\u03C1": "p", "\u03C4": "t", "\u03C5": "u", "\u03B5": "e", "\u0131": "i" };
/** The fold: letters and digits only, with the original offsets of each one and whether a boundary came right before it. */
export function foldText(text: string): Folded {
  const f: Folded = { s: "", from: [], to: [], bound: [] }; let pendingBound = true; let i = 0;
  for (const ch of text) {
    const start = i, end = i + ch.length; i = end;
    if (SEPARATOR.test(ch) || /^[\s]$/u.test(ch)) { pendingBound = true; continue; }
    for (const d of ch.normalize("NFKD")) {
      if (DROP.test(d)) continue; if (SEPARATOR.test(d)) { pendingBound = true; continue; }
      for (const lc of d.toLowerCase()) { if (DROP.test(lc)) continue; f.s += CONFUSABLE[lc] ?? lc; f.from.push(start); f.to.push(end); f.bound.push(pendingBound); pendingBound = false; }
    }
  }
  return f;
}
/** The stream of a name: its letters and digits, folded, no boundaries. */
export const nameKey = (name: string): string => foldText(name).s;
const SPLIT = /[\s\p{Z}\p{P}\p{S}\p{N}]+/u;
/**
 * Common words that are not treated as a NAME PART on their own (a person called "Park" or "Green" must not hide every "Green Park Apartments"). Policy (0.3.16): a single part of a name is recognised
 * as a whole word when it has 3 or more letters and is not in this short list of ordinary English words and society words; the whole name and its orders are always recognised, whatever the parts are.
 * A person whose given name is one of these words is therefore hidden as a full name only. Extend the list when a real case shows up.
 */
const STOP_PARTS = new Set(["the", "and", "for", "are", "was", "not", "all", "any", "can", "had", "her", "his", "him", "one", "our", "out", "who", "why", "you", "may", "new", "old", "big", "day", "end", "set", "sun", "ray", "lee", "ann", "mar", "van", "von", "del", "bin", "abu", "ben",
  "park", "green", "road", "club", "hall", "home", "city", "town", "tower", "towers", "court", "garden", "gardens", "plaza", "house", "villa", "heights", "enclave", "colony", "society", "apartments", "flat", "block", "phase", "sector", "north", "south", "east", "west", "chair", "member", "members", "secretary", "treasurer", "president", "officer", "meeting", "election", "committee", "annual", "general", "special", "agenda", "point", "item", "motion", "vote", "yes", "with", "from", "that", "this", "have", "will", "your", "monitor", "organizer", "organiser", "host", "hosts", "attendance", "number", "person", "owner", "owners", "holder", "voter", "mister", "madam", "shri", "smt", "kumar", "devi", "lal", "singh", "kaur", "prasad", "ram", "das", "jain", "shah", "sharma", "gupta", "verma", "yadav", "khan"]);
/** The single parts of a name that count on their own (3+ letters, not an ordinary word). Note: common Indian family names are in the stop list on purpose: alone they would hide unrelated people; the full name and its orders are always hidden. */
export function namePartKeys(name: string): string[] { return [...new Set(name.split(SPLIT).map(nameKey).filter((k) => k.length >= 3 && !STOP_PARTS.has(k)))]; }
/** All keys under which the WHOLE name is recognised: its parts joined in every order (up to five parts; beyond that only the given order). */
export function nameKeys(name: string): string[] {
  const parts = name.split(SPLIT).map(nameKey).filter(Boolean); const out = new Set<string>([parts.join("")]);
  if (parts.length > 1 && parts.length <= 5) { const perm = (a: string[]): string[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]))); for (const q of perm(parts)) out.add(q.join("")); }
  return [...out].filter((k) => k.length >= 2);
}
type NameRule = { keys: string[]; parts: Array<[string, string]>; masked: string };
const rulesFor = (names: string[]): NameRule[] => {
  const seen = new Set<string>(); const out: NameRule[] = [];
  for (const raw of [...names].sort((x, y) => y.length - x.length)) { const ks = nameKeys(raw); if (!ks.length || seen.has(ks[0]!)) continue; seen.add(ks[0]!); out.push({ keys: ks, parts: namePartKeys(raw).map((k) => [k, maskName(raw.split(SPLIT).find((w) => nameKey(w) === k) ?? raw)] as [string, string]), masked: maskName(raw) }); }
  return out;
};
type Span = [number, number, string];
const wordStart = (f: Folded, i: number) => i === 0 || f.bound[i]!; const wordEnd = (f: Folded, e: number) => e >= f.s.length || f.bound[e]!;
function spansFor(f: Folded, rules: NameRule[]): Span[] {
  const out: Span[] = [];
  for (const r of rules) {
    for (const k of r.keys) for (let at = f.s.indexOf(k); at >= 0; at = f.s.indexOf(k, at + 1)) { if (k.length < 4 && !(wordStart(f, at) && wordEnd(f, at + k.length))) continue; out.push([f.from[at]!, f.to[at + k.length - 1]!, r.masked]); }
    for (const [k, m] of r.parts) for (let at = f.s.indexOf(k); at >= 0; at = f.s.indexOf(k, at + 1)) { if (k.length >= 5 || (wordStart(f, at) && wordEnd(f, at + k.length))) out.push([f.from[at]!, f.to[at + k.length - 1]!, m]); } // a part alone: 5+ letters anywhere (also inside glued names), 3 to 4 letters as a whole word only
  }
  return out;
}
/** Replaces the spans (longest first, no overlaps) in the ORIGINAL text. */
function paint(text: string, spans: Span[]): string {
  const take = [...spans].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]) || a[0] - b[0]); const kept: Span[] = [];
  for (const s of take) if (!kept.some((k) => s[0] < k[1] && k[0] < s[1])) kept.push(s);
  let out = text; for (const s of kept.sort((a, b) => b[0] - a[0])) out = out.slice(0, s[0]) + s[2] + out.slice(s[1]);
  return out;
}
/** One string with every known name replaced by its masked form. A string with no name in it is returned exactly as it was. */
export function maskNamesInText(text: string, names: string[]): string {
  const f = foldText(text); const spans = f.s ? spansFor(f, rulesFor(names)) : [];
  return spans.length ? paint(text, spans) : text;
}

export const HIDDEN_TEXT = "******";
const whole = (v: string) => (v.trim() ? HIDDEN_TEXT : "");
/** `blind` = some names of this event can no longer be opened (erased), so typed titles are hidden whole too. */
export function hideOfficialText<T extends { groupLabel: string; designation: string; authority: string; note: string }>(entry: T, known: { names: string[]; blind: boolean }): T {
  const title = (v: string) => (known.blind ? whole(v) : maskNamesInText(v, known.names));
  return { ...entry, groupLabel: title(entry.groupLabel), designation: title(entry.designation), authority: whole(entry.authority), note: whole(entry.note) };
}
