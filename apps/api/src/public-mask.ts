// Project P06 (Townhall), app 0.3.12 (first written 0.3.9, 13 Dec 2026; free-text masking 0.3.10 to 0.3.12).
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
// Names inside typed text (change TOWNHALL-20261214-FIX4): group labels, person labels and typed reasons are free text. A known official or person name
// typed inside any of them is replaced by its masked form on every PUBLIC path. The signed log and the sealed original are never changed.
// What is matched: the full name, any letter case; full-width letters and NBSP are normalised (NFKC); zero-width, joiner, soft-hyphen and other format characters are allowed between any two characters and between words; words may be joined by a space, hyphen, underscore or dot. A name of four or more characters is matched
// anywhere, even inside another word; a shorter name ("Ed") only as a whole word, so "presides" is left alone. Not matched: initials ("Anand K. Verma"), partial forms ("Kumar Verma"), a part of a name on its own (a surname alone) is NOT matched.
// ---------------------------------------------------------------------------------------------------------------------------------------------
// "Invisible" characters (zero-width space, joiners, word joiner, BOM, soft hyphen, every other format character) are NOT deleted: they are allowed, as optional extras, between ANY two characters of a name
// and between its words, so "Anand<ZWSP>Kumar Verma" and "Ver\u00ADma" still match. Between the words a space, NBSP, hyphen, underscore or dot (or any mix with invisible characters) is allowed too.
const GAP = "[\\p{Cf}\\u00AD\\u200B-\\u200F\\u2060\\uFEFF\\u3164]*";
const WORD_SEP = "(?:[\\s\\-_.]|[\\p{Cf}\\u00AD\\u200B-\\u200F\\u2060\\uFEFF\\u3164])+";
const reEsc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
type NameRule = { re: RegExp; masked: string };
const rulesFor = (names: string[]): NameRule[] => {
  const seen = new Set<string>(); const out: NameRule[] = [];
  for (const raw of [...names].sort((x, y) => y.length - x.length)) {
    const n = raw.normalize("NFKC").replace(/[\p{Cf}\u00AD\u200B-\u200F\u2060\uFEFF\u3164]/gu, "").replace(/\s+/g, " ").trim(); if (n.length < 2 || seen.has(n.toLowerCase())) continue; seen.add(n.toLowerCase());
    const body = n.split(" ").map((w) => Array.from(w).map(reEsc).join(GAP)).join(WORD_SEP);
    out.push({ re: new RegExp(n.length < 4 ? `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])` : body, "giu"), masked: maskName(raw) });
  }
  return out;
};
/** One string with every known name replaced by its masked form. A string with no name in it is returned exactly as it was. */
export function maskNamesInText(text: string, names: string[]): string { return applyRules(text, rulesFor(names)); }
function applyRules(text: string, rules: NameRule[]): string {
  if (!rules.length || !text) return text; const f = text.normalize("NFKC"); let out = f, hit = false; // NFKC turns full-width letters and NBSP into plain ones; nothing is deleted
  for (const r of rules) { r.re.lastIndex = 0; if (r.re.test(out)) { hit = true; r.re.lastIndex = 0; out = out.replace(r.re, () => r.masked); } }
  return hit ? out : text;
}
/** Fields that hold only opaque ids, hashes, signatures and keys. Only THESE (by name, and only while the value really looks opaque) are skipped; every other string is checked, whatever it looks like. */
const OPAQUE_KEYS = new Set(["hash", "sig", "prev", "publicKey", "kid", "eid", "pid", "id", "key", "headHash", "fileSha256", "token"]);
/** Every string anywhere inside a value (a model, a list of log entries) with the known names masked. */
export function maskKnownNames<T>(value: T, names: string[]): T {
  const rules = rulesFor(names); if (!rules.length) return value;
  const walk = (v: unknown, key = ""): unknown => {
    if (typeof v === "string") return OPAQUE_KEYS.has(key) && /^[\w+/=-]{16,}$/.test(v) ? v : applyRules(v, rules);
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value) as T;
}
const unesc = (x: string) => x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
/** The text between the tags of a page with the known names masked (scripts, styles and the tags themselves are not touched). */
export function maskNamesInHtmlText(html: string, names: string[]): string {
  const rules = rulesFor(names); if (!rules.length) return html;
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>)/).map((seg, i) => (i % 2 === 1 || !seg ? seg : esc(applyRules(unesc(seg), rules)) === esc(unesc(seg)) ? seg : esc(applyRules(unesc(seg), rules)))).join("");
}

/** What a public reader sees instead of a typed label or reason when the person it may name has been erased and no pre-masked copy exists (events erased before this release). */
export const TYPED_PLACEHOLDER = "[hidden after an erasure]";
const TYPED_KEYS = new Set(["label", "groupLabel", "reason"]);
/**
 * Copies of the entries for PUBLIC use with every known name hidden inside the typed text (labels, group labels, reasons, anything else), in the payload only.
 * `snap` = the pre-masked payloads saved at the moment a person's key was destroyed (seq -> payload); they are used instead of the raw payload, so the result does not depend on a key that no longer exists.
 * `placeholder` = a person was erased but no snapshot exists: the typed label/groupLabel/reason fields are replaced by TYPED_PLACEHOLDER (fail closed).
 * The official's own `name` field is left as it is here (it is masked separately, and the report model needs the raw name to mask it exactly once).
 * The stored signed log and the sealed original are never changed; hashes and signatures are copied as they were.
 */
export function maskTypedEntries(entries: SignedEntry[], names: string[], snap: Record<string, unknown> | null, placeholder: boolean): SignedEntry[] {
  return entries.map((se) => {
    const p0 = (snap?.[String(se.entry?.seq)] ?? se.entry?.payload) as Record<string, unknown> | undefined; if (!p0 || typeof p0 !== "object") return se;
    const fromSnap = !!snap?.[String(se.entry?.seq)]; const keepName = se.entry.type === "official_set" ? (se.entry.payload as Record<string, unknown>).name : undefined; // always the raw name from the log, never from a snapshot
    let p: Record<string, unknown> = maskKnownNames(p0, names);
    if (placeholder && !fromSnap) p = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, TYPED_KEYS.has(k) && typeof v === "string" && v.trim() ? TYPED_PLACEHOLDER : v]));
    if (keepName !== undefined) p = { ...p, name: keepName };
    return { ...se, entry: { ...se.entry, payload: p as typeof se.entry.payload } };
  });
}
/** The payloads that change when the known names are hidden (seq -> masked payload). Saved BEFORE a key is destroyed, so they never depend on it. Holds only masked text. */
export function typedSnapshot(entries: SignedEntry[], names: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const se of entries) { const p = se.entry.payload as Record<string, unknown>; if (!p || typeof p !== "object") continue; const m = maskKnownNames(p, names); if (JSON.stringify(m) !== JSON.stringify(p)) out[String(se.entry.seq)] = m; } // fully masked, official name included: a snapshot never holds a raw name
  return out;
}

/** The embedded-data escaping of render.ts (jsonForScript), so the re-written block reads exactly like the original kind of block. */
const jsonForScriptTag = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/**
 * Hides the typed designation, authority and note of every official in the PUBLIC report page (change TOWNHALL-20261214-FIX2).
 * Three places: (1) the officials table row, (2) the "Listed <name> (<designation>)" lines of the chronology and accountability tables,
 * (3) the embedded aoa-data block (parsed, masked with the same functions as the JSON paths, written back). Empty fields stay empty.
 * This is the PUBLIC view only: it already is not the sealed file (its seal does not verify, by design, see PUBLIC_VIEW_NOTICE), and the sealed original the Organizer downloads is untouched.
 */
export function maskOfficialFreeTextInHtml(html: string, entries: SignedEntry[], names: string[] = []): string {
  let out = html;
  for (const se of entries) {
    const p = se.entry?.payload as Record<string, unknown> | undefined;
    if (se.entry?.type !== "official_set" || !p || typeof p.name !== "string") continue;
    const m = esc(maskName(p.name)); const des = typeof p.designation === "string" ? p.designation : "", auth = typeof p.authority === "string" ? p.authority : "", note = typeof p.note === "string" ? p.note : "";
    const star = (v: string) => (v.trim() ? MASKED_FREE_TEXT : "");
    const row = (d: string, a: string, n: string) => `<td>${m}</td><td>${esc(d)}</td><td>${esc(a)}${n ? "<br><small>" + esc(n) + "</small>" : ""}</td>`;
    if (des || auth || note) out = out.split(row(des, auth, note)).join(row(star(des), star(auth), star(note)));
    if (des.trim()) out = out.split(`Listed ${m} (${esc(des)})`).join(`Listed ${m} (${MASKED_FREE_TEXT})`);
  }
  const OPEN = '<script type="application/json" id="aoa-data">'; const a = out.indexOf(OPEN);
  if (a >= 0) {
    const b = out.indexOf("</script>", a + OPEN.length);
    try {
      const d = JSON.parse(out.slice(a + OPEN.length, b)) as { model?: unknown; log?: SignedEntry[] };
      const map = officialNameMap(entries);
      const masked = maskKnownNames({ ...d, ...(d.model ? { model: maskOfficialNamesInModel(d.model, map) } : {}), ...(Array.isArray(d.log) ? { log: maskOfficialEntries(d.log) } : {}) }, names);
      out = out.slice(0, a + OPEN.length) + jsonForScriptTag(masked) + out.slice(b);
    } catch { /* an unreadable block is left for the name replacement and the scan below it to deal with */ }
  }
  return out;
}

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
