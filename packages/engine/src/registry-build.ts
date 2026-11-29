// Builds the registry pack files from the research CSVs (and the line A research JSON). Pure and deterministic:
// same input bytes -> same output bytes (LF line endings, fixed key order, sorted packs, no clock, no absolute paths).
// File reading/writing is done by scripts/build-packs-from-csv.ts; this module only turns text into files.
// Not exported from index.ts (it uses node:crypto and is a build tool).
import { createHash } from "node:crypto";
import { REGISTRY_DISCLAIMER, FIELDS, PACK_JSON_SCHEMA, REGISTRY_SCHEMA_VERSION, isHttpUrl, validatePack, type AskReason, type RegistryConfidence, type RegistryPack, type RegistryValue, type Typed } from "./registry";

export class BuildError extends Error {}

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

// ---------------------------------------------------------------------------------------------------------------------
// CSV (RFC 4180 style: quotes, doubled quotes, commas and newlines inside quotes; CRLF or LF; optional BOM)
// ---------------------------------------------------------------------------------------------------------------------
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, "");
  const rows: string[][] = []; let row: string[] = []; let f = ""; let q = false; let any = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') { q = true; any = true; }
    else if (c === ",") { row.push(f); f = ""; any = true; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; if (any || f) { row.push(f); rows.push(row); } row = []; f = ""; any = false; }
    else { f += c; any = true; }
  }
  if (any || f) { row.push(f); rows.push(row); }
  return rows;
}
export function csvRecords(text: string, required: string[], file: string): Array<Record<string, string>> {
  const rows = parseCsv(text); const head = rows[0];
  if (!head) throw new BuildError(`${file}: empty`);
  for (const c of required) if (!head.includes(c)) throw new BuildError(`${file}: missing column ${c}`);
  return rows.slice(1).map((r, i) => {
    if (r.length !== head.length) throw new BuildError(`${file}: record ${i + 1} has ${r.length} cells, expected ${head.length}`);
    return Object.fromEntries(head.map((h, j) => [h, r[j]!]));
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Places. Names are data about where, not law. An unknown name stops the build (nothing is guessed).
// ---------------------------------------------------------------------------------------------------------------------
const COUNTRIES: Record<string, string> = { US: "United States", CA: "Canada", AU: "Australia", GB: "United Kingdom", IN: "India", NZ: "New Zealand", IE: "Ireland", ZA: "South Africa", SG: "Singapore", MY: "Malaysia" };
const COUNTRY_BY_NAME: Record<string, string> = Object.fromEntries(Object.entries(COUNTRIES).map(([c, n]) => [n, c]));
const STATES: Record<string, Record<string, string>> = {
  US: { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" },
  CA: { Ontario: "ON", "British Columbia": "BC", Alberta: "AB", Saskatchewan: "SK", Manitoba: "MB", Quebec: "QC", "Nova Scotia": "NS", "New Brunswick": "NB", "Prince Edward Island": "PE", "Newfoundland and Labrador": "NL", Yukon: "YT", "Northwest Territories": "NT", Nunavut: "NU" },
  AU: { "New South Wales": "NSW", Victoria: "VIC", Queensland: "QLD", "Western Australia": "WA", "South Australia": "SA", Tasmania: "TAS", "Australian Capital Territory": "ACT", "Northern Territory": "NT" },
  IN: { Maharashtra: "MH", Gujarat: "GJ", Karnataka: "KA", "Tamil Nadu": "TN", Kerala: "KL", Telangana: "TS", "Andhra Pradesh": "AP", Delhi: "DL", "Uttar Pradesh": "UP", Haryana: "HR", Rajasthan: "RJ", "Madhya Pradesh": "MP", Punjab: "PB", "West Bengal": "WB", Goa: "GA", "Himachal Pradesh": "HP", Bihar: "BR", Assam: "AS", Chhattisgarh: "CG", "Arunachal Pradesh": "AR", Odisha: "OD", Uttarakhand: "UK", "Jammu and Kashmir": "JK", Puducherry: "PY", Sikkim: "SK", Meghalaya: "ML", Tripura: "TR" },
  GB: { England: "ENG", Wales: "WLS", Scotland: "SCT", "Northern Ireland": "NIR" },
};
const STATE_NAME: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(STATES).map(([c, m]) => [c, Object.fromEntries(Object.entries(m).map(([n, k]) => [k, n]))]));

interface Place { country: string; states: string[]; state_name: string | null }
/** A "jurisdiction" cell of the countries CSV. Composite names list every state they cover; national rows list none. */
function csvPlace(countryName: string, jur: string): Place {
  const country = COUNTRY_BY_NAME[countryName]; if (!country) throw new BuildError(`unknown country ${countryName}`);
  const j = jur.trim();
  const codes = STATES[country] ?? {};
  if (j === countryName || /^(india \(central\)|malaysia \(federal|new zealand$|ireland$|south africa$|singapore$)/i.test(j)) return { country, states: [], state_name: null };
  if (country === "GB" && j === "England and Wales") return { country, states: ["ENG", "WLS"], state_name: j };
  if (codes[j]) return { country, states: [codes[j]!], state_name: j };
  if (country === "IN" && j === "Andhra Pradesh and Telangana") return { country, states: ["AP", "TS"], state_name: j };
  throw new BuildError(`unknown jurisdiction ${j} for ${countryName}`);
}
/** A line A "jurisdiction" string: "IN-UP", "AU-QLD", "NZ", "GB-ENG", or a US state name, or "US (...)". */
function lineAPlace(jur: string): Place {
  const j = jur.trim();
  if (/^US\b/.test(j) && !/^US-/.test(j)) return { country: "US", states: [], state_name: null };
  if (STATES.US![j]) return { country: "US", states: [STATES.US![j]!], state_name: j };
  const m = /^([A-Z]{2})-([A-Z0-9]{1,4})$/.exec(j);
  if (m) { const name = STATE_NAME[m[1]!]?.[m[2]!] ?? null; return { country: m[1]!, states: [m[2]!], state_name: name }; }
  if (/^[A-Z]{2}$/.test(j)) return { country: j, states: [], state_name: null };
  throw new BuildError(`unknown line A jurisdiction ${j}`);
}
const countryName = (c: string) => COUNTRIES[c] ?? ({ HK: "Hong Kong", CY: "Cyprus", MT: "Malta", DE: "Germany", FR: "France", ES: "Spain", BR: "Brazil", CO: "Colombia", PH: "Philippines", JP: "Japan", AE: "United Arab Emirates", TH: "Thailand" } as Record<string, string>)[c] ?? (() => { throw new BuildError(`unknown country code ${c}`); })();

// ---------------------------------------------------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------------------------------------------------
export const slug = (s: string) => s.normalize("NFKD").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
const clean = (s: string) => s.replace(/\r\n?/g, "\n").trim();

/** URLs in one cell. A cell may hold several separated by | or ; (spaces inside a URL are written %20). */
export function urlsOfCell(cell: string): string[] {
  const out: string[] = [];
  for (const seg of clean(cell).split(/\s*[|;]\s*/)) {
    const s = seg.trim().replace(/[.,]+$/, "");
    if (!/^https?:\/\//i.test(s)) continue;
    const u = s.replace(/ /g, "%20");
    if (isHttpUrl(u) && !out.includes(u)) out.push(u);
  }
  return out;
}
/** URLs inside free prose (line A source strings). */
export function urlsOfProse(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/https?:\/\/[^\s|;"'<>\]]+/gi)) {
    const u = m[0].replace(/[.,;:)]+$/, "");
    if (isHttpUrl(u) && !out.includes(u)) out.push(u);
  }
  return out;
}

export function normConfidence(c: string | null | undefined): { conf: Exclude<RegistryConfidence, "not_found">; original: string | null } {
  const o = (c ?? "").trim().toLowerCase();
  // a mixed grade takes the LOWER one; anything else the research did not state is "unverified"
  const map: Record<string, Exclude<RegistryConfidence, "not_found">> = { high: "high", medium: "medium", low: "low", "low-medium": "low", "medium-high": "medium" };
  return { conf: map[o] ?? "unverified", original: o === "" ? null : (c ?? "").trim() };
}

/** Typed reading ONLY when the whole cell matches a strict pattern. Everything else stays text with typed = null. */
export function strictTyped(field: string, text: string): Typed | null {
  const t = text.trim();
  if (["general_meeting_required", "proxy", "electronic_meetings", "electronic_voting", "secret_ballot"].includes(field)) {
    if (/^yes\.?$/i.test(t)) return { kind: "boolean", value: true };
    if (/^no\.?$/i.test(t)) return { kind: "boolean", value: false };
  }
  if (field === "notice") {
    let m = /^(\d{1,3})\s+(?:calendar\s+)?days?\.?$/i.exec(t); if (m) return { kind: "days", min: +m[1]!, max: null };
    m = /^(\d{1,3})\s*(?:to|-)\s*(\d{1,3})\s+(?:calendar\s+)?days?\.?$/i.exec(t); if (m && +m[1]! <= +m[2]!) return { kind: "days", min: +m[1]!, max: +m[2]! };
  }
  return null;
}

const GAP = /\b(not found|not verified|unverified|unclear|not read|unknown|not stated)\b/i;
const NO_VALUE = /^(not[ _]found|not verified)\b/i;

function ask(field: string, meetingType: string | null, reason: AskReason, extra: Partial<RegistryValue> = {}): RegistryValue {
  return { field, meeting_type: meetingType, status: "ask_organizer", text: null, typed: null, source_urls: [], citation: null, source_year: null, verified_how: null, confidence: "not_found", confidence_original: null, verify_with_local_lawyer: true, source_scope: "cell", reason, flags: ["ask_organizer"], note: null, ...extra };
}

interface CellIn { field: string; meetingType?: string | null; text: string; urls: string[]; citation: string | null; sourceYear: string | null; verifiedHow: string | null; confidence: string | null; scope: "cell" | "row" | "leaf"; note: string | null; leafLawyer?: boolean | null; leafNoValue?: boolean }

function makeValue(c: CellIn): RegistryValue {
  const meta = { citation: c.citation || null, source_year: c.sourceYear || null, verified_how: c.verifiedHow || null, confidence_original: c.confidence?.trim() || null, source_scope: c.scope, note: c.note || null };
  const text = clean(c.text);
  const how = (c.verifiedHow ?? "").toLowerCase();
  if (c.leafNoValue) return ask(c.field, c.meetingType ?? null, "no_value_in_research", meta);
  if (text === "") return ask(c.field, c.meetingType ?? null, "empty_cell", meta);
  if (NO_VALUE.test(text) || how.startsWith("not_found")) return ask(c.field, c.meetingType ?? null, "not_found", meta);
  if (how.startsWith("draft_unverified")) return ask(c.field, c.meetingType ?? null, "draft_unverified", meta);
  if (c.urls.length === 0) return ask(c.field, c.meetingType ?? null, "no_source_url", meta);
  const { conf } = normConfidence(c.confidence);
  const gap = GAP.test(text);
  const statute = how.startsWith("read_statute");
  const flags: string[] = [];
  if (conf === "low" || conf === "unverified") flags.push("low_confidence");
  if (gap) flags.push("gap_marker");
  if (how.startsWith("not_recorded") || how === "") flags.push("how_verified_not_recorded");
  const verify = c.leafLawyer != null ? (c.leafLawyer || conf !== "high" || gap) : !(conf === "high" && statute && !gap);
  return { field: c.field, meeting_type: c.meetingType ?? null, status: "value", text, typed: strictTyped(c.field, text), source_urls: c.urls, reason: null, confidence: conf, verify_with_local_lawyer: verify, flags, ...meta };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pack builders
// ---------------------------------------------------------------------------------------------------------------------
const COUNTRY_COLS: Array<[string, string]> = [["governing_law", "governing_law"], ["general_meeting_required", "general_meeting_required"], ["notice_period", "notice"], ["quorum_rule", "quorum"], ["adjournment_rule", "adjournment"], ["proxy_rules", "proxy"], ["electronic_virtual_meetings", "electronic_meetings"], ["electronic_voting", "electronic_voting"], ["secret_ballot", "secret_ballot"], ["committee_election", "board_election"], ["special_meeting_who_threshold", "special_meeting_caller"], ["minutes_records_access", "records_access"], ["regulator_penalties", "regulator_penalties"]];
const US_FIELDS: Array<[string, string]> = [["governing_acts", "governing_law"], ["annual_meeting", "general_meeting_required"], ["notice_days", "notice"], ["quorum_default", "quorum"], ["proxy_rules", "proxy"], ["electronic_virtual_meetings", "electronic_meetings"], ["electronic_voting_ballots", "electronic_voting"], ["secret_ballot_board_elections", "secret_ballot"], ["board_election_rules", "board_election"], ["records_and_voter_list", "records_access"], ["special_meeting_caller", "special_meeting_caller"], ["registration_regulator_penalties", "regulator_penalties"], ["recent_bills_2025_26", "recent_changes"]];
const fieldOrder = Object.keys(FIELDS);
const sortValues = (all: RegistryValue[]) => [...new Map(all.map((x) => [JSON.stringify(x), x])).values()].map((x, i) => [x, i] as const).sort((a, b) => fieldOrder.indexOf(a[0].field) - fieldOrder.indexOf(b[0].field) || (a[0].meeting_type ?? "").localeCompare(b[0].meeting_type ?? "") || a[1] - b[1]).map((x) => x[0]);

export function buildCountryPacks(csv: string, file: string): RegistryPack[] {
  const recs = csvRecords(csv, ["country", "jurisdiction", "body_type", "source_url", "source_year", "verified_how", "confidence", "notes", ...COUNTRY_COLS.map((c) => c[0])], file);
  const used = new Map<string, number>(); const out: RegistryPack[] = [];
  recs.forEach((r, i) => {
    const place = csvPlace(r.country!, r.jurisdiction!);
    const body = r.body_type!.trim();
    const bodySlug = body ? slug(body) : "any";
    const stem = `${place.country.toLowerCase()}-${place.states.length ? slug(r.jurisdiction!) : "national"}-${bodySlug}`.slice(0, 90).replace(/-+$/, "");
    const n = (used.get(stem) ?? 0) + 1; used.set(stem, n);
    const urls = urlsOfCell(r.source_url!);
    const values = COUNTRY_COLS.map(([col, field]) => makeValue({ field, text: r[col]!, urls, citation: null, sourceYear: r.source_year!.trim() || null, verifiedHow: r.verified_how!.trim() || null, confidence: r.confidence!, scope: "row", note: null }));
    out.push({
      schema_version: REGISTRY_SCHEMA_VERSION, id: n === 1 ? stem : `${stem}-${n}`, pack_version: 1, country: place.country, country_name: countryName(place.country), states: place.states, state_name: place.state_name,
      body_type: bodySlug, body_type_label: body || null, effective_from: null, effective_to: null,
      origin: { kind: "csv-countries", file, records: [i + 1], line_a_id: null }, notes: clean(r.notes!) || null, disclaimer: REGISTRY_DISCLAIMER, values: sortValues(values),
    });
  });
  return out;
}

export function buildUsPacks(csv: string, file: string): RegistryPack[] {
  const recs = csvRecords(csv, ["state", "field", "value", "citation", "source_url", "verified_how", "confidence", "merged_note"], file);
  const byState = new Map<string, Array<{ r: Record<string, string>; i: number }>>();
  recs.forEach((r, i) => { const a = byState.get(r.state!) ?? []; a.push({ r, i: i + 1 }); byState.set(r.state!, a); });
  const out: RegistryPack[] = [];
  for (const [state, rows] of byState) {
    const code = STATES.US![state]; if (!code) throw new BuildError(`${file}: unknown US state ${state}`);
    const values: RegistryValue[] = [];
    for (const { r } of rows) {
      const f = US_FIELDS.find((x) => x[0] === r.field);
      if (!f) throw new BuildError(`${file}: unknown field ${r.field}`);
      values.push(makeValue({ field: f[1], text: r.value!, urls: urlsOfCell(r.source_url!), citation: clean(r.citation!) || null, sourceYear: null, verifiedHow: r.verified_how!.trim() || null, confidence: r.confidence!, scope: "cell", note: clean(r.merged_note!) || null }));
    }
    out.push({
      schema_version: REGISTRY_SCHEMA_VERSION, id: `us-${code.toLowerCase()}-any`, pack_version: 1, country: "US", country_name: "United States", states: [code], state_name: state,
      body_type: "any", body_type_label: null, effective_from: null, effective_to: null,
      origin: { kind: "csv-us-states", file, records: rows.map((x) => x.i), line_a_id: null }, notes: null, disclaimer: REGISTRY_DISCLAIMER, values: sortValues(values),
    });
  }
  return out;
}

// Line A research files: { packs: [ { research: {...} } ] } (docs/research/extra/*.json) or { packs: [ {...} ] } (docs/research/rule-packs.json).
const isLeaf = (o: any): boolean => !!o && typeof o === "object" && !Array.isArray(o) && "value" in o && "source" in o && "confidence" in o;
const LEAF_FIELDS: Array<[string, string]> = [["quorum", "quorum"], ["adjournedQuorum", "adjournment"], ["proxy", "proxy"], ["electronicVoting", "electronic_voting"], ["minutesDeadlineDays", "minutes_deadline_days"], ["recordRetentionYears", "record_retention_years"], ["memberInspectionRight", "records_access"], ["requisition", "special_meeting_caller"]];
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as any)[k]])) : x));

const NUM_UNIT_FIELDS = new Set(["minutes_deadline_days", "record_retention_years"]);
const BOOL_FIELDS = new Set(["proxy", "electronic_voting", "records_access"]);
/**
 * Typed reading of a line A leaf value. A typed reading may never drop a condition, so it is given ONLY for:
 *  - a plain boolean (boolean fields) or a plain finite number (only where the field name carries the unit), or
 *  - for notice: an object whose keys are exactly min and/or max (min required), both whole numbers (max may be null = no upper limit),
 * AND the leaf has no note and the text has no qualifier word.
 * Anything else: null. The text and the note stay visible and the resolver asks the Organizer to confirm.
 */
export function lineATyped(field: string, v: unknown, note: string | null, _text: string): Typed | null {
  if (note !== null) return null;
  if (typeof v === "string") return null;
  if (typeof v === "boolean") return BOOL_FIELDS.has(field) ? { kind: "boolean", value: v } : null;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    if (NUM_UNIT_FIELDS.has(field)) return { kind: "number", value: v };
    if (field === "notice" && Number.isInteger(v) && v >= 0) return { kind: "days", min: v, max: null };
    return null;
  }
  if (v && typeof v === "object" && !Array.isArray(v) && field === "notice") {
    const o = v as Record<string, unknown>; const keys = Object.keys(o);
    if (!keys.length || keys.some((k) => k !== "min" && k !== "max")) return null;
    const ok = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;
    if (!ok(o.min) || (o.max !== undefined && o.max !== null && !ok(o.max)) || (typeof o.max === "number" && o.min > o.max)) return null;
    return { kind: "days", min: o.min, max: (o.max as number | null | undefined) ?? null };
  }
  return null;
}

function leafValue(field: string, meetingType: string | null, leaf: any, sourceYear: string | null): RegistryValue {
  const v = leaf.value;
  const none = v === null || v === undefined || v === "";
  const text = none ? "" : typeof v === "string" ? v : stable(v);
  const source = typeof leaf.source === "string" ? leaf.source : "";
  const rv = makeValue({ field, meetingType, text, urls: urlsOfProse(source), citation: source.trim() ? clean(source).slice(0, 400) : null, sourceYear, verifiedHow: null, confidence: typeof leaf.confidence === "string" ? leaf.confidence : null, scope: "leaf", note: typeof leaf.note === "string" && leaf.note.trim() ? clean(leaf.note) : null, leafLawyer: typeof leaf.needsLawyer === "boolean" ? leaf.needsLawyer : null, leafNoValue: none });
  if (rv.status === "value") {
    rv.typed = lineATyped(field, v, rv.note, text);
  }
  return rv;
}

export function buildLineAPacks(json: unknown, file: string): RegistryPack[] {
  const list = (json as { packs?: any[] })?.packs; if (!Array.isArray(list)) throw new BuildError(`${file}: no packs list`);
  const out: RegistryPack[] = [];
  for (const entry of list) {
    const r = entry.research ?? entry; const eng = entry.engine ?? null;
    const id: string = r.id; const place = lineAPlace(String(r.jurisdiction));
    const values: RegistryValue[] = [];
    const inst = Array.isArray(r.instruments) ? r.instruments : isLeaf(r.instruments) ? [r.instruments] : [];
    for (const l of inst) if (isLeaf(l)) values.push(leafValue("governing_law", null, l, null));
    for (const m of Array.isArray(r.meetingTypes) ? r.meetingTypes : []) {
      if (m && typeof m.type === "string" && isLeaf(m.noticeDays)) {
        const l = m.noticeDays;
        const v = leafValue("notice", slug(m.type), l, null);
        values.push(v);
      }
    }
    for (const [k, field] of LEAF_FIELDS) if (isLeaf(r[k])) values.push(leafValue(field, null, r[k], null));
    const pack: RegistryPack = {
      schema_version: REGISTRY_SCHEMA_VERSION, id, pack_version: 1, country: place.country, country_name: countryName(place.country), states: place.states, state_name: place.state_name,
      body_type: "any", body_type_label: typeof r.name === "string" ? clean(r.name) : null, effective_from: null, effective_to: null,
      origin: { kind: "line-a", file, records: [], line_a_id: id }, notes: eng ? "Line A research pack; its engine parameters stay in the engine (packages/engine/src/packs.ts) and are not part of the registry." : null, disclaimer: REGISTRY_DISCLAIMER, values: sortValues(values),
    };
    out.push(pack);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Assemble: pack files, manifest, coverage, lawyer-review list. Everything is text with LF endings.
// ---------------------------------------------------------------------------------------------------------------------
export interface BuildInput { countriesCsv: string; countriesFile: string; usCsv: string; usFile: string; lineA: Array<{ file: string; json: unknown }>; }
export interface BuildOutput { files: Map<string, string>; packs: RegistryPack[]; coverage: Coverage }

export interface Coverage {
  packs: number; values: number;
  by_confidence: Record<string, number>;
  typed_values: number; ask_organizer_by_reason: Record<string, number>; verify_with_local_lawyer: number;
  by_origin: Record<string, { packs: number; values: number; by_confidence: Record<string, number> }>;
  by_country: Record<string, { packs: number; by_confidence: Record<string, number> }>;
}
const CONF_ORDER = ["high", "medium", "low", "unverified", "not_found"];
const zero = () => Object.fromEntries(CONF_ORDER.map((c) => [c, 0])) as Record<string, number>;

export const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const packPath = (p: RegistryPack) => `packs/${p.country.toLowerCase()}/${p.id}.v${p.pack_version}.json`;
const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function lawyerRows(packs: RegistryPack[]): string[][] {
  const rows: string[][] = [];
  for (const p of packs) for (const v of p.values) {
    const why = v.status === "ask_organizer" ? `not_found:${v.reason}` : v.confidence === "low" ? "low_confidence" : v.confidence === "unverified" ? "unverified" : v.flags.includes("gap_marker") ? "gap_marker" : "";
    if (!why) continue;
    rows.push([p.id, p.country, p.states.join("+"), p.body_type, v.field, v.meeting_type ?? "", v.status, v.confidence, why, v.source_urls.join(" "), packPath(p)]);
  }
  return rows;
}

export function buildAll(input: BuildInput): BuildOutput {
  const packs = [
    ...buildCountryPacks(input.countriesCsv, input.countriesFile),
    ...buildUsPacks(input.usCsv, input.usFile),
    ...input.lineA.flatMap((x) => buildLineAPacks(x.json, x.file)),
  ];
  const ids = new Set<string>();
  for (const p of packs) {
    const bad = validatePack(p); if (bad.length) throw new BuildError(`built pack fails its own schema: ${bad.slice(0, 3).join("; ")}`);
    if (ids.has(p.id)) throw new BuildError(`duplicate pack id ${p.id}`); ids.add(p.id);
  }
  packs.sort((a, b) => (a.country < b.country ? -1 : a.country > b.country ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const files = new Map<string, string>();
  const hashes: Array<{ id: string; pack_version: number; file: string; sha256: string }> = [];
  const cov: Coverage = { packs: packs.length, values: 0, by_confidence: zero(), typed_values: 0, ask_organizer_by_reason: {}, verify_with_local_lawyer: 0, by_origin: {}, by_country: {} };
  for (const p of packs) {
    const text = json(p); const path = packPath(p); files.set(path, text); hashes.push({ id: p.id, pack_version: p.pack_version, file: path, sha256: sha256(text) });
    const o = (cov.by_origin[p.origin.kind] ??= { packs: 0, values: 0, by_confidence: zero() }); o.packs++;
    const c = (cov.by_country[p.country] ??= { packs: 0, by_confidence: zero() }); c.packs++;
    for (const v of p.values) {
      cov.values++; cov.by_confidence[v.confidence]!++; o.values++; o.by_confidence[v.confidence]!++; c.by_confidence[v.confidence]!++;
      if (v.typed) cov.typed_values++; if (v.verify_with_local_lawyer) cov.verify_with_local_lawyer++;
      if (v.reason) cov.ask_organizer_by_reason[v.reason] = (cov.ask_organizer_by_reason[v.reason] ?? 0) + 1;
    }
  }
  cov.ask_organizer_by_reason = Object.fromEntries(Object.entries(cov.ask_organizer_by_reason).sort());
  cov.by_origin = Object.fromEntries(Object.entries(cov.by_origin).sort());
  cov.by_country = Object.fromEntries(Object.entries(cov.by_country).sort());

  const inputs: Record<string, string> = {
    [input.countriesFile]: sha256(input.countriesCsv), [input.usFile]: sha256(input.usCsv),
    ...Object.fromEntries(input.lineA.map((x) => [x.file, sha256(stable(x.json))])),
  };
  files.set("packs/pack.schema.json", json(PACK_JSON_SCHEMA));
  files.set("packs/coverage.json", json(cov));
  const lawyer = lawyerRows(packs);
  files.set("packs/lawyer-review.csv", ["pack_id,country,states,body_type,field,meeting_type,status,confidence,why,source_urls,pack_file", ...lawyer.map((r) => r.map(csvCell).join(","))].join("\n") + "\n");
  files.set("packs/COVERAGE.md", coverageMd(cov, lawyer.length));
  // the manifest covers every pack file and the schema; other repos vendor a pack by its sha256
  const schemaHash = sha256(files.get("packs/pack.schema.json")!);
  const manifest = { schema_version: REGISTRY_SCHEMA_VERSION, registry_version: "0.7.0", disclaimer: REGISTRY_DISCLAIMER, schema_sha256: schemaHash, inputs, packs: hashes };
  files.set("packs/manifest.json", json(manifest));
  files.set("packs/SHA256SUMS", [...hashes.map((h) => `${h.sha256}  ${h.file}`), `${schemaHash}  packs/pack.schema.json`].join("\n") + "\n");
  return { files, packs, coverage: cov };
}

function coverageMd(c: Coverage, lawyerCount: number): string {
  const row = (name: string, b: Record<string, number>) => `| ${name} | ${CONF_ORDER.map((k) => b[k] ?? 0).join(" | ")} | ${CONF_ORDER.reduce((a, k) => a + (b[k] ?? 0), 0)} |`;
  const head = `| | ${CONF_ORDER.join(" | ")} | total |\n|---|${CONF_ORDER.map(() => "---:").join("|")}|---:|`;
  return [
    "# Rule-pack coverage (generated: do not edit)", "",
    "Research data, not legal advice. `not_found` counts the entries that carry no value and become a question for the Organizer.", "",
    `Packs: ${c.packs}. Entries: ${c.values}. Typed readings (strict rule, see docs/PACKS.md): ${c.typed_values}. Entries flagged verify_with_local_lawyer: ${c.verify_with_local_lawyer}. Lawyer-review list rows: ${lawyerCount} (packs/lawyer-review.csv).`, "",
    "## By confidence", "", head, row("all", c.by_confidence), "",
    "## By origin", "", head, ...Object.entries(c.by_origin).map(([k, v]) => row(`${k} (${v.packs} packs)`, v.by_confidence)), "",
    "## By country", "", head, ...Object.entries(c.by_country).map(([k, v]) => row(`${k} (${v.packs} packs)`, v.by_confidence)), "",
    "## Entries with no value, by reason", "", ...Object.entries(c.ask_organizer_by_reason).map(([k, n]) => `- ${k}: ${n}`), "",
  ].join("\n");
}
