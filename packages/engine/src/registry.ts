// Rule-pack REGISTRY (TR-4): schema, validator and resolver for the JSON packs in /packs.
// The packs are RESEARCH, not legal advice. Every value carries source URL(s), confidence and verify_with_local_lawyer.
// A value with no source URL is never written as a value: it is an "ask_organizer" entry and the resolver turns it into a question.
// No law number or threshold lives in this file: all of it is data in the pack files.
// This is the registry (line B). The line A loader in packs.ts is untouched and keeps working.

export const REGISTRY_SCHEMA_VERSION = 1;
export const CONFIDENCES = ["high", "medium", "low", "unverified"] as const;
export type RegistryConfidence = (typeof CONFIDENCES)[number] | "not_found";
export const ASK_REASONS = ["no_source_url", "not_found", "draft_unverified", "empty_cell", "no_value_in_research"] as const;
export type AskReason = (typeof ASK_REASONS)[number];

/** Canonical fields. The label is used only to word the question for the Organizer. */
export const FIELDS: Record<string, string> = {
  governing_law: "the governing law",
  general_meeting_required: "whether a general meeting is required, and when",
  notice: "the notice period for a meeting",
  quorum: "the quorum",
  adjournment: "the rule for an adjourned meeting",
  proxy: "the proxy rules",
  electronic_meetings: "the rules for electronic or virtual meetings",
  electronic_voting: "the rules for electronic voting",
  secret_ballot: "the secret ballot rule",
  board_election: "the rules for electing the committee or board",
  special_meeting_caller: "who may call a special meeting, and the threshold",
  records_access: "the rules for minutes, records and member access",
  minutes_deadline_days: "the deadline for issuing minutes (days)",
  record_retention_years: "how long records must be kept (years)",
  regulator_penalties: "the regulator, registration and penalties",
  recent_changes: "recent or pending changes to the law",
};

export type Typed = { kind: "boolean"; value: boolean } | { kind: "days"; min: number; max: number | null } | { kind: "number"; value: number };

export interface RegistryValue {
  field: string;
  meeting_type: string | null;
  status: "value" | "ask_organizer";
  /** the research text, quoted as found; null when status = ask_organizer */
  text: string | null;
  /** a typed reading of the text, only when the text matched a strict pattern; otherwise null (never guessed) */
  typed: Typed | null;
  source_urls: string[];
  /** statute or section citation text when the source gave one (not a URL) */
  citation: string | null;
  source_year: string | null;
  verified_how: string | null;
  confidence: RegistryConfidence;
  /** the confidence word exactly as the research file wrote it */
  confidence_original: string | null;
  verify_with_local_lawyer: boolean;
  /** "cell" = source given for this cell, "row" = source given for the whole research row, "leaf" = line A research leaf */
  source_scope: "cell" | "row" | "leaf";
  /** why there is no value (status = ask_organizer only) */
  reason: AskReason | null;
  flags: string[];
  note: string | null;
}

export interface RegistryPack {
  schema_version: number;
  id: string;
  pack_version: number;
  country: string;
  country_name: string;
  /** state / province codes this pack covers; empty = the whole country */
  states: string[];
  state_name: string | null;
  /** slug; "any" = the research did not split by body type */
  body_type: string;
  body_type_label: string | null;
  /** ISO dates (YYYY-MM-DD). null = the research does not state it (never guessed) */
  effective_from: string | null;
  effective_to: string | null;
  origin: { kind: "csv-countries" | "csv-us-states" | "line-a"; file: string; records: number[]; line_a_id: string | null };
  notes: string | null;
  disclaimer: string;
  values: RegistryValue[];
}

export const REGISTRY_DISCLAIMER = "Research data, not legal advice. Every value must be checked by a local lawyer before the engine relies on it.";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9][a-z0-9.-]{1,100}$/;
export const isHttpUrl = (s: unknown): s is string => {
  if (typeof s !== "string" || s !== s.trim() || /\s/.test(s)) return false;
  try { const u = new URL(s); return u.protocol === "http:" || u.protocol === "https:"; } catch { return false; }
};
const obj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === "object" && !Array.isArray(o);

/** Validates one pack object. Returns a list of precise problems (empty = valid). */
export function validatePack(p: unknown): string[] {
  const e: string[] = [];
  if (!obj(p)) return ["pack: not an object"];
  const id = typeof p.id === "string" ? p.id : "?";
  const at = (m: string) => e.push(`pack ${id}: ${m}`);
  if (p.schema_version !== REGISTRY_SCHEMA_VERSION) at("schema_version must be 1");
  if (typeof p.id !== "string" || !ID_RE.test(p.id)) at("id invalid");
  if (!Number.isInteger(p.pack_version) || (p.pack_version as number) < 1) at("pack_version must be an integer >= 1");
  if (typeof p.country !== "string" || !/^[A-Z]{2}$/.test(p.country)) at("country must be a 2-letter upper-case code");
  if (typeof p.country_name !== "string" || !p.country_name) at("country_name missing");
  if (!Array.isArray(p.states) || p.states.some((s) => typeof s !== "string" || !/^[A-Z0-9]{1,4}$/.test(s))) at("states must be an array of upper-case codes");
  if (p.state_name !== null && typeof p.state_name !== "string") at("state_name must be a string or null");
  if (typeof p.body_type !== "string" || !/^[a-z0-9-]+$/.test(p.body_type)) at("body_type must be a slug");
  if (p.body_type_label !== null && typeof p.body_type_label !== "string") at("body_type_label must be a string or null");
  for (const k of ["effective_from", "effective_to"] as const) if (p[k] !== null && !(typeof p[k] === "string" && isRealDate(p[k] as string))) at(`${k} must be YYYY-MM-DD or null`);
  if (typeof p.effective_from === "string" && typeof p.effective_to === "string" && p.effective_from > p.effective_to) at("effective_from is after effective_to");
  if (!obj(p.origin) || !["csv-countries", "csv-us-states", "line-a"].includes(p.origin.kind as string) || typeof p.origin.file !== "string" || !Array.isArray(p.origin.records)) at("origin invalid");
  else if (/[\\]|^[A-Za-z]:|^\//.test(p.origin.file as string)) at("origin.file must be a bare file name, not a path");
  if (p.notes !== null && typeof p.notes !== "string") at("notes must be a string or null");
  if (typeof p.disclaimer !== "string" || !p.disclaimer) at("disclaimer missing");
  if (!Array.isArray(p.values)) { at("values must be an array"); return e; }
  const seen = new Set<string>();
  p.values.forEach((v: unknown, i: number) => {
    const w = (m: string) => e.push(`pack ${id}: values[${i}]: ${m}`);
    if (!obj(v)) return w("not an object");
    if (typeof v.field !== "string" || !(v.field in FIELDS)) w(`unknown field ${String(v.field)}`);
    if (v.meeting_type !== null && !(typeof v.meeting_type === "string" && /^[a-z0-9-]+$/.test(v.meeting_type))) w("meeting_type must be a slug or null");
    const key = JSON.stringify(v);
    if (seen.has(key)) w("duplicate value"); seen.add(key);
    if (typeof v.verify_with_local_lawyer !== "boolean") w("verify_with_local_lawyer must be a boolean");
    if (!Array.isArray(v.flags) || v.flags.some((f) => typeof f !== "string")) w("flags must be an array of strings");
    if (!["cell", "row", "leaf"].includes(v.source_scope as string)) w("source_scope invalid");
    for (const k of ["citation", "source_year", "verified_how", "confidence_original", "note"] as const) if (v[k] !== null && typeof v[k] !== "string") w(`${k} must be a string or null`);
    if (!Array.isArray(v.source_urls) || v.source_urls.some((u) => !isHttpUrl(u))) w("source_urls must be an array of http(s) URLs");
    if (v.status === "value") {
      if (typeof v.text !== "string" || !v.text.trim()) w("a value needs its quoted text");
      if (!Array.isArray(v.source_urls) || v.source_urls.length === 0) w("VALUE WITHOUT SOURCE URL");
      if (!(CONFIDENCES as readonly string[]).includes(v.confidence as string)) w(`value confidence must be one of ${CONFIDENCES.join(", ")}`);
      if (v.reason !== null) w("a value has no reason");
      const t = v.typed;
      if (t !== null) {
        if (!obj(t)) w("typed must be an object or null");
        else if (t.kind === "boolean") { if (typeof t.value !== "boolean") w("typed boolean invalid"); }
        else if (t.kind === "number") { if (typeof t.value !== "number" || !Number.isFinite(t.value)) w("typed number invalid"); }
        else if (t.kind === "days") { if (!Number.isInteger(t.min) || (t.max !== null && !Number.isInteger(t.max))) w("typed days invalid"); }
        else w("typed.kind unknown");
      }
      if (v.confidence !== "high" && v.verify_with_local_lawyer !== true) w("a non-high value must have verify_with_local_lawyer = true");
    } else if (v.status === "ask_organizer") {
      if (v.text !== null || v.typed !== null) w("ask_organizer entry must carry no text and no typed value");
      if (Array.isArray(v.source_urls) && v.source_urls.length) w("ask_organizer entry must carry no source URLs");
      if (!(ASK_REASONS as readonly string[]).includes(v.reason as string)) w("ask_organizer needs a reason");
      if (v.confidence !== "not_found") w("ask_organizer confidence must be not_found");
      if (v.verify_with_local_lawyer !== true) w("ask_organizer must have verify_with_local_lawyer = true");
    } else w("status must be value or ask_organizer");
  });
  return e;
}

/** The JSON Schema document published beside the packs (generated from the same constants as the validator). */
export const PACK_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Townhall Records rule pack (registry, schema_version 1)",
  description: "Research data, not legal advice. A status=value entry MUST have at least one source URL; an entry without one is status=ask_organizer and carries no text.",
  type: "object",
  required: ["schema_version", "id", "pack_version", "country", "country_name", "states", "state_name", "body_type", "body_type_label", "effective_from", "effective_to", "origin", "notes", "disclaimer", "values"],
  properties: {
    schema_version: { const: REGISTRY_SCHEMA_VERSION },
    id: { type: "string", pattern: ID_RE.source },
    pack_version: { type: "integer", minimum: 1 },
    country: { type: "string", pattern: "^[A-Z]{2}$" },
    country_name: { type: "string", minLength: 1 },
    states: { type: "array", items: { type: "string", pattern: "^[A-Z0-9]{1,4}$" } },
    state_name: { type: ["string", "null"] },
    body_type: { type: "string", pattern: "^[a-z0-9-]+$" },
    body_type_label: { type: ["string", "null"] },
    effective_from: { type: ["string", "null"], pattern: ISO_DATE.source },
    effective_to: { type: ["string", "null"], pattern: ISO_DATE.source },
    origin: { type: "object", required: ["kind", "file", "records", "line_a_id"], properties: { kind: { enum: ["csv-countries", "csv-us-states", "line-a"] }, file: { type: "string" }, records: { type: "array", items: { type: "integer" } }, line_a_id: { type: ["string", "null"] } } },
    notes: { type: ["string", "null"] },
    disclaimer: { type: "string", minLength: 1 },
    values: {
      type: "array",
      items: {
        type: "object",
        required: ["field", "meeting_type", "status", "text", "typed", "source_urls", "citation", "source_year", "verified_how", "confidence", "confidence_original", "verify_with_local_lawyer", "source_scope", "reason", "flags", "note"],
        properties: {
          field: { enum: Object.keys(FIELDS) },
          meeting_type: { type: ["string", "null"] },
          status: { enum: ["value", "ask_organizer"] },
          text: { type: ["string", "null"] },
          typed: { oneOf: [{ type: "null" }, { type: "object", required: ["kind"], properties: { kind: { enum: ["boolean", "days", "number"] } } }] },
          source_urls: { type: "array", items: { type: "string", format: "uri", pattern: "^https?://" } },
          citation: { type: ["string", "null"] },
          source_year: { type: ["string", "null"] },
          verified_how: { type: ["string", "null"] },
          confidence: { enum: [...CONFIDENCES, "not_found"] },
          confidence_original: { type: ["string", "null"] },
          verify_with_local_lawyer: { type: "boolean" },
          source_scope: { enum: ["cell", "row", "leaf"] },
          reason: { enum: [...ASK_REASONS, null] },
          flags: { type: "array", items: { type: "string" } },
          note: { type: ["string", "null"] },
        },
        if: { properties: { status: { const: "value" } } },
        then: { properties: { source_urls: { minItems: 1 }, text: { type: "string", minLength: 1 }, confidence: { enum: [...CONFIDENCES] } } },
        else: { properties: { source_urls: { maxItems: 0 }, text: { type: "null" }, confidence: { const: "not_found" }, verify_with_local_lawyer: { const: true } } },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------------------------------------------------
// Registry + resolver
// ---------------------------------------------------------------------------------------------------------------------
/** YYYY-MM-DD that is a real calendar date (2026-13-45 and 2026-02-30 are refused) */
export function isRealDate(d: unknown): d is string {
  if (typeof d !== "string" || !ISO_DATE.test(d)) return false;
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, day));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
}
export class RegistryError extends Error {}

export interface Registry { packs: RegistryPack[] }

/** Validates every pack (throws RegistryError listing the problems) and refuses duplicate id+version. */
export function loadRegistry(packs: unknown[]): Registry {
  const problems: string[] = []; const seen = new Set<string>();
  for (const p of packs) {
    problems.push(...validatePack(p));
    const q = p as RegistryPack; const k = `${q?.id}@${q?.pack_version}`;
    if (seen.has(k)) problems.push(`duplicate pack ${k}`); seen.add(k);
  }
  if (problems.length) throw new RegistryError(problems.slice(0, 20).join("; ") + (problems.length > 20 ? `; and ${problems.length - 20} more` : ""));
  return { packs: packs as RegistryPack[] };
}

export interface PackQuery {
  country: string;
  /** state / province code or name; may be left out for a national pack */
  state?: string | null;
  /** body type slug; leave out if the Organizer has not said */
  bodyType?: string | null;
  /** the meeting date, YYYY-MM-DD */
  date: string;
}

export type PackResolution =
  | { status: "ok"; pack: RegistryPack; dateNote: string | null }
  | { status: "ambiguous"; candidates: Array<{ id: string; name: string }>; question: string }
  | { status: "no_pack"; question: string };

export type ValueResolution =
  | { status: "value"; values: RegistryValue[]; pack: RegistryPack; dateNote: string | null; /** non-null when any value has no typed reading, a note, confidence other than high, a lawyer-check flag, or the pack has a note: show the text AND the note, and ask the Organizer to confirm */ confirm: string | null }
  | { status: "ask_organizer"; question: string; reason: AskReason | "no_pack" | "ambiguous_pack"; packId: string | null; candidates?: Array<{ id: string; name: string }> };

const norm = (s: string) => s.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, " ").trim().toUpperCase();
const askQuestion = (field: string) => `What is ${FIELDS[field] ?? field}? The rule pack has no sourced value for this: ask the Organizer to enter it from the society's own bye-laws or a local lawyer.`;
/** true when the value must be shown with its text and note and confirmed by the Organizer: no typed reading, a note, confidence other than high, or a lawyer-check flag */
export const isQualified = (v: RegistryValue): boolean => v.note !== null || v.typed === null || v.confidence !== "high" || v.verify_with_local_lawyer;
/** Research text that is stored as JSON (line A) is shown as plain words: {"min":10,"max":50} -> "min 10, max 50"; true -> "yes". */
export const plainText = (t: string | null): string => {
  if (t === null) return "";
  let j: unknown; try { j = JSON.parse(t); } catch { return t; }
  const one = (x: unknown): string => x === true ? "yes" : x === false ? "no" : x === null ? "none stated" : Array.isArray(x) ? x.map(one).join(", ") : x && typeof x === "object" ? Object.entries(x).map(([k, y]) => `${k.replace(/([A-Z])/g, " $1").toLowerCase()} ${one(y)}`).join(", ") : String(x);
  return j !== null && typeof j === "object" || typeof j === "boolean" || typeof j === "number" ? one(j) : t;
};
const confirmText = (vals: RegistryValue[], pack: RegistryPack): string | null => {
  const q = vals.filter(isQualified);
  const packNote = pack.notes !== null && pack.notes.trim() !== "" ? pack.notes.trim() : null;
  if (!q.length && !packNote) return null;
  const parts = q.map((v) => `${FIELDS[v.field] ?? v.field}${v.meeting_type ? " (" + v.meeting_type + ")" : ""}: ${plainText(v.text)} [confidence: ${v.confidence}${v.verify_with_local_lawyer ? "; check with a local lawyer" : ""}]${v.note ? " Note: " + v.note : ""}`);
  return `This research carries a condition, a note or a doubt; do not use a number from it alone. Read the full text and ask the Organizer to confirm. ${parts.join(" | ")}${packNote ? " | Pack note: " + packNote : ""}`;
};
const label = (p: RegistryPack) => `${p.country_name}${p.state_name ? ", " + p.state_name : ""}${p.body_type_label ? ", " + p.body_type_label : ""}`;

/** Picks the pack by country + state + body type + date. Never guesses between equally good packs: it returns a question. */
export function resolvePack(reg: Registry, q: PackQuery): PackResolution {
  if (!isRealDate(q.date)) return { status: "no_pack", question: "Which date is the meeting on? The rule pack in force depends on the date." };
  const country = norm(q.country ?? "");
  const state = q.state ? norm(q.state) : "";
  const body = q.bodyType ? q.bodyType.trim().toLowerCase() : "";
  const inCountry = reg.packs.filter((p) => norm(p.country) === country || norm(p.country_name) === country);
  if (!inCountry.length) return { status: "no_pack", question: `The registry has no rule pack for ${q.country}. Ask the Organizer to enter the values from the society's bye-laws.` };
  // place: a pack that lists the state beats a national pack; a state pack for another state is out
  if (state === "" && inCountry.some((p) => p.states.length > 0)) {
    const states = [...new Set(inCountry.filter((p) => p.states.length > 0).map((p) => p.state_name ?? p.states.join("/")))].sort();
    return { status: "no_pack", question: `Which state or province is the society in? ${q.country} has rule packs per state (${states.length} states or provinces). Ask the Organizer; a country-wide pack is not used until the state is known.` };
  }
  const placed = inCountry.filter((p) => p.states.length === 0 || (state !== "" && (p.states.some((s) => norm(s) === state) || (p.state_name !== null && norm(p.state_name) === state))));
  if (!placed.length) return { status: "no_pack", question: state ? `The registry has no rule pack for ${q.country}, ${q.state}. Ask the Organizer to enter the values from the society's bye-laws.` : `Which state or province is the society in? ${q.country} has rule packs only per state.` };
  const bodied = body ? placed.filter((p) => p.body_type === body || p.body_type === "any") : placed;
  if (!bodied.length) return { status: "no_pack", question: `The registry has no rule pack for this kind of body (${q.bodyType}) in ${q.country}. Ask the Organizer to enter the values from the society's bye-laws.` };
  // date: in force on the date; the newest start date wins; undated packs lose to dated ones
  const inForce = bodied.filter((p) => (p.effective_from === null || p.effective_from <= q.date) && (p.effective_to === null || p.effective_to >= q.date));
  if (!inForce.length) return { status: "no_pack", question: `No rule pack for ${q.country} is in force on ${q.date}. Ask the Organizer to enter the values from the society's bye-laws.` };
  const byId = new Map<string, RegistryPack>();
  for (const p of inForce) {
    const cur = byId.get(p.id);
    if (!cur || (p.effective_from ?? "") > (cur.effective_from ?? "") || ((p.effective_from ?? "") === (cur.effective_from ?? "") && p.pack_version > cur.pack_version)) byId.set(p.id, p);
  }
  const score = (p: RegistryPack) => (p.states.length ? 2 : 0) + (body && p.body_type === body ? 1 : 0);
  const best = Math.max(...[...byId.values()].map(score));
  const top = [...byId.values()].filter((p) => score(p) === best).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (top.length > 1) return { status: "ambiguous", candidates: top.map((p) => ({ id: p.id, name: label(p) })), question: "More than one rule pack fits. Ask the Organizer which one applies (the kind of body decides)." };
  const pack = top[0]!;
  return { status: "ok", pack, dateNote: pack.effective_from === null ? "The research does not state from when this pack applies; the date was not checked against it." : null };
}

/** The values of one field (optionally one meeting type) from the pack the query resolves to, or a question for the Organizer. */
export function resolveValue(reg: Registry, q: PackQuery, field: string, meetingType: string | null = null): ValueResolution {
  const r = resolvePack(reg, q);
  if (r.status === "no_pack") return { status: "ask_organizer", question: r.question, reason: "no_pack", packId: null };
  if (r.status === "ambiguous") return { status: "ask_organizer", question: r.question, reason: "ambiguous_pack", packId: null, candidates: r.candidates };
  const all = r.pack.values.filter((v) => v.field === field && (meetingType === null || v.meeting_type === meetingType));
  const have = all.filter((v) => v.status === "value");
  if (have.length) return { status: "value", values: have, pack: r.pack, dateNote: r.dateNote, confirm: confirmText(have, r.pack) };
  return { status: "ask_organizer", question: askQuestion(field), reason: all[0]?.reason ?? "no_value_in_research", packId: r.pack.id };
}
