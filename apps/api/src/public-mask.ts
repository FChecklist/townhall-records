// Project P06 (Townhall), app 0.3.16 (first written 0.3.9, 13 Dec 2026; name masking 0.3.10 to 0.3.16).
// Officials' names on PUBLIC routes are masked on output (DEC-P06-001; coordinator option A, 13 Dec 2026).
// The stored signed log is NOT changed: the stored chain keeps the original names, and nothing is re-sealed.
// Official names are STORED in full in the signed log and are only MASKED WHEN SHOWN (output masking). So a
// public verifier cannot check the official_set hash against the name shown here. Administrators
// keep the original view on the authenticated route (see the notice text below).
// Change TOWNHALL-20261214-FIX: the free-text fields written against an official (designation, authority, note)
// are masked on the same public JSON paths too, because a person's name is often typed there.
import { maskName } from "../../../packages/engine/src/masking";
import type { SignedEntry } from "../../../packages/engine/src/log";

const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The notice shown on every public page and in public JSON. Plain English; owner approval needed for the wording. */
export const PUBLIC_OFFICIAL_NOTICE =
  "The names of committee members, officers and observers are masked on this public page. The signed record keeps the original names. Someone who already holds a list of possible names could still check a name against the signed record by recomputing its fingerprint. The organizer can see the original names when signed in.";

/** Said on the public report page only. Owner approval needed for the wording. */
export const PUBLIC_VIEW_NOTICE =
  "This is the public view of the report, with names masked. It is not the sealed file, so its fingerprint is not the signed one. The record is checked on the server over the original; to check the sealed file itself, use the original file the organizer holds.";

/** What a public reader sees in place of a typed designation, authority or note. Fixed stars: the length of the text leaks nothing, and a name typed there cannot be read. */
export const MASKED_FREE_TEXT = "******";
/** Masks a free-text field. An empty field stays empty (so "nothing written" is still visible); anything else becomes the fixed stars. */
export const maskFreeText = (v: unknown): unknown => (typeof v === "string" && v.trim() ? MASKED_FREE_TEXT : v);

/** Copies of the entries with the name, designation, authority and note of every official_set entry masked. Hashes and signatures are left as they were. */
export function maskOfficialEntries(entries: SignedEntry[]): SignedEntry[] {
  return entries.map((se) => {
    const p = se.entry?.payload as Record<string, unknown> | undefined;
    if (se.entry?.type !== "official_set" || !p || typeof p.name !== "string") return se;
    const masked = { ...p, name: maskName(p.name), designation: maskFreeText(p.designation), authority: maskFreeText(p.authority), note: maskFreeText(p.note) };
    return { ...se, entry: { ...se.entry, payload: masked as typeof se.entry.payload } };
  });
}

/** official id -> its latest raw name in the log (used so the model's already-masked name is replaced by the exact mask of the raw one, never masked twice). */
export function officialNameMap(entries: SignedEntry[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const se of entries) { const p = se.entry?.payload as Record<string, unknown> | undefined; if (se.entry?.type === "official_set" && p && typeof p.id === "string" && typeof p.name === "string") out.set(p.id, p.name); }
  return out;
}

/** The raw official names in the log (trimmed, at least two characters), longest first. */
export function officialNames(entries: SignedEntry[]): string[] {
  const out = new Set<string>();
  for (const se of entries) {
    const p = se.entry?.payload as Record<string, unknown> | undefined;
    if (se.entry?.type === "official_set" && p && typeof p.name === "string" && p.name.trim().length >= 2) out.add(p.name.trim());
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** The form a string takes inside the embedded JSON of a report page (engine render.ts jsonForScript): quotes and backslashes escaped by JSON, then < > & written as \\uXXXX. */
const scriptForm = (x: string) => JSON.stringify(x).slice(1, -1).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

/** Replaces every raw official name in a page (plain and HTML-escaped) with its masked form, and adds the notice after <body>. */
export function maskOfficialNamesInHtml(html: string, names: string[]): string {
  let out = html;
  for (const n of names) {
    const m = maskName(n);
    if (n.length < 4) { // a very short name is replaced only where it stands alone as a whole value, never inside other words or scripts
      for (const [a, b] of [[">" + n + "<", ">" + m + "<"], ['"' + n + '"', '"' + m + '"'], [">" + esc(n) + "<", ">" + m + "<"]] as const) out = out.split(a).join(b);
      continue;
    }
    for (const form of new Set([n, esc(n), scriptForm(n), esc(scriptForm(n))])) out = out.split(form).join(m);
  }
  return out.replace(/<body([^>]*)>/, (whole) => `${whole}<p class="fine" data-testid="official-mask-notice">${esc(PUBLIC_OFFICIAL_NOTICE)}</p><p class="fine" data-testid="public-view-notice">${esc(PUBLIC_VIEW_NOTICE)}</p>`);
}

/** Hides the designation in a "Listed <masked name> (<designation>)" line (lifecycle.ts writes it that way). Non-greedy: the first " (" ends the (already masked) name, so everything after it is hidden even if the designation has brackets itself. */
// m4: lifecycle.ts shows the group when no designation was typed; that is not private, so only a TYPED designation (known from the model's officials) is hidden, and an empty one never becomes "(******)".
const maskListedLine = (what: string, typed: string[]): string => { const d = typed.find((t) => what.startsWith("Listed ") && what.endsWith(` (${t})`)); return d ? what.slice(0, what.length - d.length - 1) + `${MASKED_FREE_TEXT})` : what; };
const maskWhat = (rows: unknown, typed: string[]): unknown => (Array.isArray(rows) ? rows.map((r) => (r && typeof r.what === "string" ? { ...r, what: maskListedLine(r.what, typed) } : r)) : rows);

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Names inside typed text (FIX4 to FIX6). A known official or person name typed inside any text is replaced by its masked form on every PUBLIC path. The signed log and the sealed original never change.
// ONE fold is used everywhere (matching, the hashed name index, tokenising): every character is decomposed (NFKD) and lower-cased; default-ignorable code points (zero-width, U+034F, Hangul fillers, soft hyphen ...),
// format and control characters and combining marks are DROPPED; spaces, punctuation and symbols (hyphen, underscore, dot, middle dot ...) are WORD BOUNDARIES. What is left is a stream of letters and digits, each
// remembering where it came from in the original text, so the ORIGINAL text is the one that is masked. Names are compared on that stream, so "Meera\u200BKrishnan", "Meera-Krishnan", "MeeraKrishnan" and
// "Krish\u1E45an" (composed letter) all match. A name of four or more letters matches anywhere; a shorter one only as a whole word.
// ---------------------------------------------------------------------------------------------------------------------------------------------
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
function applyRules(text: string, rules: NameRule[], hits?: Map<string, string>): string {
  if (!text || (!rules.length && !hits?.size)) return text; const f = foldText(text); if (!f.s) return text;
  const spans = spansFor(f, rules); if (hits?.size) spans.push(...indexSpans(f, hits));
  return spans.length ? paint(text, spans) : text;
}
/** One string with every known name replaced by its masked form. A string with no name in it is returned exactly as it was. */
export function maskNamesInText(text: string, names: string[]): string { return applyRules(text, rulesFor(names)); }

// ---- the hashed name index (owner decision): word n-grams (1 to 6 words, joined without separators) of a text are looked up in a set of one-way keyed fingerprints of names ----
/** The tokens of a folded text as [firstIndex, endIndex) over the letter stream. */
function tokensOf(f: Folded): Array<[number, number]> {
  const t: Array<[number, number]> = []; let s = 0;
  for (let i = 1; i <= f.s.length; i++) if (i === f.s.length || f.bound[i]) { t.push([s, i]); s = i; }
  return f.s.length ? t : [];
}
/** Every [key, first, end) a text could be recognised by in the index: each run of 1 to 6 consecutive words joined, and, inside a long word (8+ letters, e.g. two names glued together), every piece of 5 to 24 letters. */
function candidatesOf(f: Folded): Array<[string, number, number]> {
  const t = tokensOf(f); const out: Array<[string, number, number]> = [];
  for (let a = 0; a < t.length; a++) {
    for (let n = 1; n <= 6 && a + n <= t.length; n++) { const s0 = t[a]![0], e0 = t[a + n - 1]![1]; if (e0 - s0 >= 2) out.push([f.s.slice(s0, e0), s0, e0]); }
    const [s0, e0] = t[a]!; if (e0 - s0 >= 8) for (let i = s0; i < e0; i++) for (let j = i + 5; j <= e0 && j - i <= 24; j++) if (!(i === s0 && j === e0)) out.push([f.s.slice(i, j), i, j]);
  }
  return out;
}
export function ngramKeys(text: string): string[] { return [...new Set(candidatesOf(foldText(text)).map((c) => c[0]))]; }
function indexSpans(f: Folded, hits: Map<string, string>): Span[] {
  const out: Span[] = []; for (const [k, s0, e0] of candidatesOf(f)) { const m = hits.get(k); if (m) out.push([f.from[s0]!, f.to[e0 - 1]!, m]); } return out;
}
/** The keys and masked forms to store for a name: the whole name and each order of its parts (masked as the whole name), and every part of 3 or more letters (masked as that part). */
export function indexEntriesFor(name: string): Array<[string, string]> {
  const out = new Map<string, string>(); const whole = maskName(name);
  for (const k of nameKeys(name)) out.set(k, whole);
  for (const k of namePartKeys(name)) if (!out.has(k)) out.set(k, maskName(name.split(SPLIT).find((w) => nameKey(w) === k) ?? name));
  return [...out.entries()];
}

/** Fields that hold only opaque ids, hashes, signatures and keys. Only THESE (by name, and only while the value really looks opaque) are skipped; every other string is checked, whatever it looks like. */
const OPAQUE_KEYS = new Set(["acc", "hash", "sig", "prev", "publicKey", "kid", "eid", "pid", "id", "key", "headHash", "fileSha256", "token"]);
/** Every string anywhere inside a value (a model, a list of log entries) with the known names masked. */
export function maskKnownNames<T>(value: T, names: string[]): T {
  const rules = rulesFor(names); if (!rules.length) return value;
  const walk = (v: unknown, key = ""): unknown => {
    if (typeof v === "string") return OPAQUE_KEYS.has(key) && ID_SHAPE.test(v) ? v : applyRules(v, rules);
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value) as T;
}
/** What a public reader sees instead of a typed label or reason when the person it may name has been erased and no pre-masked copy exists (events erased before this release). */
export const TYPED_PLACEHOLDER = "[hidden after an erasure]";
/** The payload fields that hold text typed by a person. The name index (parts of names, joined or reversed forms) is applied to these only, so ordinary words elsewhere are not touched. */
export const TYPED_KEYS = new Set(["label", "groupLabel", "reason", "note"]);
/** The text fields replaced outright when a person was erased by an older build and neither a snapshot nor an index exists (fail closed). */
const PLACEHOLDER_KEYS = new Set(["label", "groupLabel", "reason", "note", "title", "body", "venue", "text", "declaration", "place"]);
/** The exact shapes of the opaque fields: 32 to 128 hex characters, 43 or 86 base64url characters, or an id such as p_xxx / pt_xxx / of_xxx. A value that only looks a little like one (a name such as "Dead") is NOT exempt. */
const ID_SHAPE = /^(?:[0-9a-f]{16,128}|[A-Za-z0-9_-]{43}|[A-Za-z0-9_-]{86}|[a-z]{1,4}_[0-9a-z]{6,32})$/;
/**
 * Copies of the entries for PUBLIC use with every known name hidden inside the typed text, in the payload only.
 * `snap` = pre-masked payloads saved before a key was destroyed (seq -> payload), used instead of the raw payload.
 * `placeholder` = a person was erased but no snapshot exists: typed label/groupLabel/reason fields are replaced by TYPED_PLACEHOLDER (fail closed).
 * `hits` = from the name index (candidate key -> masked form), applied to the typed fields: this is what hides a name typed AFTER its owner was erased.
 * The official's own `name` field is left as is here (masked separately; the report model needs the raw name to mask it exactly once). The stored log and the sealed original are never changed.
 */
export function maskTypedEntries(entries: SignedEntry[], names: string[], snap: Record<string, unknown> | null, placeholder: boolean, hits?: Map<string, string>): SignedEntry[] {
  const rules = rulesFor(names);
  return entries.map((se) => {
    const p0 = (snap?.[String(se.entry?.seq)] ?? se.entry?.payload) as Record<string, unknown> | undefined; if (!p0 || typeof p0 !== "object") return se;
    const fromSnap = !!snap?.[String(se.entry?.seq)]; const keepName = se.entry.type === "official_set" ? (se.entry.payload as Record<string, unknown>).name : undefined;
    const walk = (v: unknown, key = ""): unknown => {
      // EVERY free-text string (titles, bodies, option labels, rule titles, reasons ...) is checked, not a list of fields; only the named opaque fields (ids, hashes, signatures) are skipped, and only while the value really has that shape
      if (typeof v === "string") { if (OPAQUE_KEYS.has(key) && ID_SHAPE.test(v)) return v; let o = applyRules(v, rules, hits); if (placeholder && !fromSnap && PLACEHOLDER_KEYS.has(key) && v.trim()) o = TYPED_PLACEHOLDER; return o; }
      if (Array.isArray(v)) return v.map((x) => walk(x, key));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, walk(x, k)]));
      return v;
    };
    let p = walk(p0) as Record<string, unknown>; if (keepName !== undefined) p = { ...p, name: keepName };
    return { ...se, entry: { ...se.entry, payload: p as typeof se.entry.payload } };
  });
}
/** The payloads that change when the known names are hidden (seq -> masked payload). Saved BEFORE a key is destroyed, so they never depend on it. Holds only masked text. */
export function typedSnapshot(entries: SignedEntry[], names: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const se of entries) { const p = se.entry.payload as Record<string, unknown>; if (!p || typeof p !== "object") continue; const m = maskKnownNames(p, names); if (JSON.stringify(m) !== JSON.stringify(p)) out[String(se.entry.seq)] = m; } // fully masked, official name included: a snapshot never holds a raw name
  return out;
}

/** The problems list of the public check, with every known name (officials and people, any letter case) hidden. */
export const maskProblems = (list: string[], names: string[], hits?: Map<string, string>): string[] => { const rules = rulesFor(names); return list.map((s) => applyRules(s, rules, hits)); };

/** Returns a copy of a report model with officials' names, designations, authority and notes masked (model.officials[]), and the designation in the "Listed ..." lines of the chronology and of the accountability list too. */
export function maskOfficialNamesInModel<T>(model: T, rawNames?: Map<string, string>): T {
  const m = model as unknown as { officials?: Array<{ name?: unknown }>; chronology?: unknown; accountability?: unknown };
  if (!m || !Array.isArray(m.officials)) return model;
  const typed = m.officials.map((o) => (o as any).designation).filter((d): d is string => typeof d === "string" && d.trim().length > 0).sort((x, y) => y.length - x.length);
  const officials = m.officials.map((o) => (typeof o.name === "string" ? { ...o, name: maskName(rawNames?.get((o as any).id) ?? o.name) /* with the raw name from the log (by id) the result is exactly maskName(raw); a name already masked in the model is never masked twice */, designation: maskFreeText((o as any).designation), authority: maskFreeText((o as any).authority), note: maskFreeText((o as any).note) } : o));
  return { ...(model as object), officials, ...(m.chronology ? { chronology: maskWhat(m.chronology, typed) } : {}), ...(m.accountability ? { accountability: maskWhat(m.accountability, typed) } : {}) } as unknown as T;
}

/** Constant-time comparison of a request header with a secret (no early exit on the first differing byte). */
export function sameSecret(given: string | null | undefined, secret: string | undefined): boolean {
  if (typeof given !== "string" || typeof secret !== "string" || !secret) return false;
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
