// Townhall API: one framework-free entry point, `handle(request, env, now)`. The Pages Function only forwards to it.
// Routes and rules: docs/design/API.md. There is no DELETE route and no route that edits history.
import rulePacks from "../../../docs/research/rule-packs.json";
import extraPacks from "../../../docs/research/rule-packs-extra.json";
import {
  type Bytes, BRAND, journeyFor, OFFICIAL_GROUPS, OFFICIAL_GROUP_IDS, OUTCOMES, REASON_CODES, REASON_IDS, postponeQuote, anyOfficer, ROLE_LIMITS, roleCounts, appointProblem, missingChecks, geoFlags, buildRollTemplateXlsx, readPdfTable, parseRollTable, diffRoll, type SheetFlat, HANDSHAKE_MAX_TRIES, HANDSHAKE_TTL_MS, codeHash, openLink, voterConfirm, monitorConfirm, type Handshake, hmacHex, newSerial, paperToken, parsePaperToken, paperLayout, renderPaperSvg, LANGUAGES, coverage, dictionary, isLang, playbook,
  defaultSchedule, validateSchedule, type Schedule, TERMS_VERSION, TERMS_TEXT, termsSha256, priceFor, isCountry, formatPrice, renderReportPdf, pdfSha256, extractSeal, normalizeBallotDesign, defaultBallotDesign, ballotInstruction, type Actor,
  CUSTOM_WORLD_PACK, OPTIONS, PARAMS, RuleError, aesDecrypt, aesEncrypt, applyRecommended, b64url, buildReportModel, canAmendPoint, canChangeRoll, canChangeRule, canDo, canVote, cloneTemplate,
  deriveKey32, replayLog, ATTENDANCE_CHECKS, flatProblem, cleanSchedule, scanPublic, effectiveWeight, extractData, fromB64url, issuePasscode, loadAllPacks, maskEmail, maskName, maskPhone, newRuleSet, parseMajority, progressOf, proxyAllowed, randomHex, renderReportHtml,
  sealReport, setOption, validateBallot, canonical, verifyReportHtml, verifyEmbedded, validateParam, verifyPasscode, LOGIN_TTL_MS, sha256Hex, type EnginePack, type EventState, type PointDef, type RuleSet, type Json, type Role,
} from "../../../packages/engine/src";import { agendaPayload, openPointPayload, receiptOf, resultPayload, sealBoxPayload, type BoxBallot } from "../../../packages/engine/src/commands";
import { verifyChain } from "../../../packages/engine/src";
import { maskOfficialEntries, officialNames, maskOfficialNamesInHtml, maskOfficialNamesInModel, officialNameMap, maskTypedEntries, typedSnapshot, maskProblems, indexEntriesFor, ngramKeys, PUBLIC_OFFICIAL_NOTICE, PUBLIC_VIEW_NOTICE, sameSecret } from "./public-mask";
import { paperFlatOk } from "../../../packages/engine/src/paper";
import { alertOwner, centralConfigured, centralOrder, centralVerify, handleRazorpayWebhook, ownerLedger, pushSiteSummary, recordAttempt, hmacHex as payHmac, same as paySame } from "./payments";
import {
  ApiError, D1PasscodeStore, Tx, missingSecrets, mailConfigured, reserveAttempt, reserveSliding, refundAttempt, bump, type AttemptToken, actorOf, checkTurnstile, createSession, err, int, json, loadEntries, mailLimit, mailQuotaLeft, mailsToday, newId, optStr, pepperHash, publicKey, rateLimit, readBody, requireSession,
  sendMail, str, email as emailOf, type Ctx, type D1Stmt, type Env, normaliseEmailForReuse,
} from "./core";

export const PACKS: Map<string, EnginePack> = loadAllPacks(rulePacks, [], extraPacks);
const EVENT_TYPES = ["agm", "sgm", "monthly", "committee", "custom"];
const PRICES_PUBLIC = { india: { meeting: priceFor("meeting", "IN"), election: priceFor("election", "IN") }, world: { meeting: priceFor("meeting", "US"), election: priceFor("election", "US") } };
const STAFF_TTL = 12 * 3600_000, VOTER_TTL = 8 * 3600_000;
const _unused = 0; void _unused;
const ENTRY_ACTOR = (st: EventState, pid: string) => actorOf(pid, st.people.get(pid)?.roles[0] ?? "none");

type Handler = (c: Ctx, m: RegExpMatchArray) => Promise<Response>;
const routes: Array<{ method: string; re: RegExp; h: Handler }> = [];
/** audit AI: the words that appear in the route table. The audit log stores the path of every request, so any other segment (client text) is stored as :x. */
const KNOWN_WORDS = new Set<string>();
const route = (method: string, path: string, h: Handler) => { for (const w of path.split("/")) if (w && !w.startsWith(":")) KNOWN_WORDS.add(w); routes.push({ method, re: new RegExp("^" + path.replace(/:(\w+)/g, "([^/]+)") + "/?$"), h }); };

// ------------------------------------------------------------------------------------------------ private store
async function wrapKey(env: Env) { return deriveKey32(env.MASTER_SECRET, "wrap"); }
async function newEventKeyStmt(c: Ctx, eid: string): Promise<D1Stmt> {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const wrapped = await aesEncrypt(await wrapKey(c.env), b64url(key), eid);
  return c.db.prepare("INSERT INTO event_keys(event_id,wrapped_key,created_ms,destroyed_ms) VALUES(?,?,?,NULL)").bind(eid, wrapped, c.now);
}
async function eventKey(c: Ctx, eid: string): Promise<Bytes> {
  const r = await c.db.prepare("SELECT wrapped_key FROM event_keys WHERE event_id=?").bind(eid).first<{ wrapped_key: string | null }>();
  if (!r?.wrapped_key) throw err(410, "data_erased", "The private details of this event have been erased.");
  return fromB64url(await aesDecrypt(await wrapKey(c.env), r.wrapped_key, eid));
}
interface Contact { name: string; email: string; phone: string }
/** One random key per person ('p:<id>') and per flat's attendee ('f:<flat>'), wrapped under the event key. Throwing the wrapped key away erases that one subject for ever. */
async function subjectKey(c: Ctx, eid: string, ref: string, create: boolean, evKey?: Bytes): Promise<Bytes | null> {
  const r = await c.db.prepare("SELECT wrapped_key FROM subject_keys WHERE event_id=? AND ref=?").bind(eid, ref).first<{ wrapped_key: string | null }>();
  const ek = evKey ?? (r || create ? await eventKey(c, eid) : null);
  if (r) { if (!r.wrapped_key) throw err(410, "subject_erased", "These details have been erased."); return fromB64url(await aesDecrypt(ek!, r.wrapped_key, eid + "|subj|" + ref)); }
  if (!create) return null;
  const k = crypto.getRandomValues(new Uint8Array(32));
  await c.db.prepare("INSERT OR IGNORE INTO subject_keys(event_id,ref,wrapped_key,created_ms,destroyed_ms) VALUES(?,?,?,?,NULL)").bind(eid, ref, await aesEncrypt(ek!, b64url(k), eid + "|subj|" + ref), c.now).run();
  return subjectKey(c, eid, ref, false, ek!); // read back what is really stored (another request may have won the race)
}
/** Keys already claimed by the request being served (so a roll import may add one address for several flats). */
const sameRequest = new WeakMap<object, Set<string>>();
/** The hashed name index (owner decision, FIX6): for every person a set of one-way KEYED fingerprints (HMAC with the server secret PEPPER, one salt per event) of the folded name, its orders and its parts of 3+ letters, each with the
 *  masked form to show. It is NOT under the subject key, so erasing the person or shredding the event does not remove it: that is the point, a name typed LATER can still be hidden. It stays for the life of the event (nothing deletes an event today). */
const nameIdxKeys = new Map<string, Promise<CryptoKey>>(); // the imported HMAC key, once per server secret (importing it for every word would be slow)
async function nameIndexKey(c: Ctx, eid: string, key: string): Promise<string> {
  // a real HMAC-SHA-256 under the server secret PEPPER; the event id is part of the message (a per-event salt). Not under any subject key.
  let k = nameIdxKeys.get(c.env.PEPPER); if (!k) { k = crypto.subtle.importKey("raw", new TextEncoder().encode(c.env.PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); nameIdxKeys.set(c.env.PEPPER, k); }
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await k, new TextEncoder().encode("aoa-rwa/name-idx/v1|" + eid + "|" + key)));
  return "nameidx:" + eid + ":" + Array.from(sig.slice(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
}
async function indexNameStmts(c: Ctx, eid: string, name: string): Promise<D1Stmt[]> {
  const out: D1Stmt[] = []; for (const [k, masked] of indexEntriesFor(name)) out.push(c.db.prepare("INSERT OR IGNORE INTO kv_state(k,v) VALUES(?,?)").bind(await nameIndexKey(c, eid, k), masked)); return out;
}
async function indexNames(c: Ctx, eid: string, names: string[]): Promise<void> { for (const n of names) for (const s of await indexNameStmts(c, eid, n)) await s.run(); }
/** every word-run (1 to 6 words, joined) of EVERY free-text string in the entries that the index knows -> its masked form; `any` = the event has an index at all */
async function indexHits(c: Ctx, eid: string, entries: Array<{ entry: { payload: unknown } }>): Promise<{ hits: Map<string, string>; any: boolean }> {
  const rows = (await c.db.prepare("SELECT k, v FROM kv_state WHERE k LIKE ?").bind("nameidx:" + eid + ":%").all<{ k: string; v: string }>()).results; const hits = new Map<string, string>(); if (!rows.length) return { hits, any: false };
  const known = new Map(rows.map((r) => [r.k, r.v])); const cands = new Set<string>();
  const walk = (v: unknown): void => { if (typeof v === "string") { for (const k of ngramKeys(v)) cands.add(k); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") for (const x of Object.values(v as object)) walk(x); };
  for (const e of entries) walk(e.entry.payload);
  const list = [...cands]; const keys = await Promise.all(list.map((k) => nameIndexKey(c, eid, k))); list.forEach((k, i) => { const m = known.get(keys[i]!); if (m) hits.set(k, m); });
  return { hits, any: true };
}
async function personStmts(c: Ctx, eid: string, pid: string, p: Contact, flatNo: string | null, key: Bytes): Promise<D1Stmt[]> {
  const sk = (await subjectKey(c, eid, "p:" + pid, true, key))!; const ct = await aesEncrypt(sk, JSON.stringify(p), eid + "|" + pid);
  const idx = p.email ? await pepperHash(c.env, "email:" + eid, p.email) : "";
  // Why (change FIX3): the sign-in guess budget and the staff-reset cap belong to a person id, so the same inbox must not get a NEW id (a fresh budget) within 24 hours of being added.
  // Every creator of a person goes through here (people, holders, roll import, clone, event creation). Two parts: the exact-address hash that private_contacts already holds, and a marker keyed on the NORMALISED address
  // (so name+1@ and dotted Gmail forms are the same inbox). The marker lives in kv_state and is written in the same commit as the person. Several persons with one address inside ONE request (a roll import) are allowed.
  const extra: D1Stmt[] = [];
  if (p.email) {
    const mk = "recent-contact:" + eid + ":" + (await pepperHash(c.env, "email-norm:" + eid, normaliseEmailForReuse(p.email))); const seen = (sameRequest.get(c) ?? new Set<string>());
    if (!seen.has(mk)) {
      const since = c.now - 24 * 3600_000; const marker = await kvGet(c, mk);
      const exact = await c.db.prepare("SELECT 1 x FROM private_contacts WHERE event_id=? AND email_idx=? AND created_ms>?").bind(eid, idx, since).first();
      if (exact || (marker && Number(marker) > since)) throw err(409, "contact_recent", "That email address was added to this event in the last 24 hours. Give the role to the person already added, or try again later.");
    }
    seen.add(mk); sameRequest.set(c, seen); extra.push(c.db.prepare("INSERT INTO kv_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(mk, String(c.now)));
  }
  return [...extra,
    ...(p.name ? await indexNameStmts(c, eid, p.name) : []), // the one-way name index is written in the same commit as the person
    c.db.prepare("INSERT INTO people(id,event_id,masked_name,masked_email,masked_phone,flat_no,created_ms) VALUES(?,?,?,?,?,?,?)").bind(pid, eid, maskName(p.name), p.email ? maskEmail(p.email) : "", p.phone ? maskPhone(p.phone) : "", flatNo, c.now),
    c.db.prepare("INSERT INTO private_contacts(person_id,event_id,ct,email_idx,created_ms) VALUES(?,?,?,?,?)").bind(pid, eid, ct, idx, c.now),
  ];
}
/** null when that person was erased. Contacts written before per-person keys existed still open with the event key. */
async function openContact(c: Ctx, eid: string, pid: string, ct: string): Promise<Contact | null> {
  try { const sk = await subjectKey(c, eid, "p:" + pid, false); return JSON.parse(await aesDecrypt(sk ?? (await eventKey(c, eid)), ct, eid + "|" + pid)); } catch (e) { if (e instanceof ApiError && e.status === 410) return null; throw e; }
}
/** Every name that must not show in full inside typed public text (labels, group labels, reasons): the officials' names in the log plus the names of the people of the event (decrypted here, never returned).
 *  An erased person is skipped (openContact answers null for them); any OTHER failure is not swallowed: the request fails (fail closed) instead of showing text unmasked.
 *  Once the event key is destroyed nothing can be decrypted; the pre-masked snapshot saved before that moment (saveTypedSnapshot) covers the people then.
 *  Cost: one small AES-GCM open per person of the event per public request (a society of a few hundred people is tens of milliseconds, not measured on the free plan); not cached on purpose, so an erased name never lingers in memory. */
async function publicNames(c: Ctx, eid: string, entries: Array<{ entry: { type: string; payload: unknown } }>): Promise<string[]> {
  const out = new Set<string>(officialNames(entries as any));
  const ek = await c.db.prepare("SELECT destroyed_ms FROM event_keys WHERE event_id=?").bind(eid).first<{ destroyed_ms: number | null }>();
  if (ek?.destroyed_ms) return [...out];
  for (const r of (await c.db.prepare("SELECT person_id, ct FROM private_contacts WHERE event_id=?").bind(eid).all<{ person_id: string; ct: string }>()).results) { const o = await openContact(c, eid, r.person_id, r.ct); if (o?.name && o.name.trim().length >= 2) out.add(o.name.trim()); }
  return [...out];
}
/** Pre-masked copies of the typed text, saved BEFORE a key is destroyed (person erase, whole-event shred, retention sweep): masked text only, so public paths never depend on a key that can be destroyed. */
async function saveTypedSnapshot(c: Ctx, eid: string, entries: Array<any>, namesBefore: string[]): Promise<void> {
  const old = await kvGet(c, "pubsnap:" + eid); const prev: Record<string, unknown> = old ? JSON.parse(old) : {};
  // an earlier snapshot (taken when other names were still readable) is the starting point, so a later one can only hide MORE, never put a name back
  const start = entries.map((se) => (prev[String(se.entry.seq)] ? { ...se, entry: { ...se.entry, payload: prev[String(se.entry.seq)] } } : se));
  const merged = { ...prev, ...typedSnapshot(start, namesBefore) };
  await kvSet(c, "pubsnap:" + eid, JSON.stringify(merged));
}
/** What the public reads of an event are built from: the log with every known name hidden inside the typed text, the model replayed from THAT log (so labels, reasons and group labels in the model are masked too), and the public log. `limit` = only the first N entries (the sealed report's length). */
async function publicBundle(c: Ctx, tx: Tx, limit?: number) {
  const base = limit ? tx.entries.slice(0, limit) : tx.entries;
  const names = await publicNames(c, tx.eid, tx.entries);
  const sn = await kvGet(c, "pubsnap:" + tx.eid); const snap = sn ? JSON.parse(sn) : null;
  const erased = !!(await c.db.prepare("SELECT 1 x FROM event_keys WHERE event_id=? AND destroyed_ms IS NOT NULL UNION ALL SELECT 1 FROM subject_keys WHERE event_id=? AND ref LIKE 'p:%' AND destroyed_ms IS NOT NULL LIMIT 1").bind(tx.eid, tx.eid).first());
  const ih = await indexHits(c, tx.eid, base); const typed = maskTypedEntries(base, names, snap, erased && !snap && !ih.any, ih.hits); // erased with no snapshot (events erased before this release): typed text is replaced, not shown
  const st = await replayLog(typed);
  const model = maskOfficialNamesInModel(buildReportModel(st), officialNameMap(base));
  return { model, st, typed, log: maskOfficialEntries(typed), names };
}
async function contactOf(c: Ctx, eid: string, pid: string): Promise<Contact> {
  const r = await c.db.prepare("SELECT ct FROM private_contacts WHERE person_id=? AND event_id=?").bind(pid, eid).first<{ ct: string }>();
  if (!r) throw err(404, "no_person", "No such person.");
  const o = await openContact(c, eid, pid, r.ct); if (!o) throw err(410, "subject_erased", "These details have been erased."); return o;
}
const statusStmt = (c: Ctx, eid: string, status: string, seq: number) => c.db.prepare("INSERT INTO event_status(event_id,status,log_seq,at_ms) VALUES(?,?,?,?)").bind(eid, status, seq, c.now);
const roleStmt = (c: Ctx, eid: string, pid: string, role: string, action: string, by: string | null, seq: number) => c.db.prepare("INSERT INTO role_assignments(event_id,person_id,role,action,appointed_by,log_seq,at_ms) VALUES(?,?,?,?,?,?,?)").bind(eid, pid, role, action, by, seq, c.now);

// ------------------------------------------------------------------------------------------------ terms (everyone ticks the box) and the access audit
async function requireTerms(c: Ctx): Promise<void> {
  if (c.body.acceptTerms !== true || c.body.termsVersion !== TERMS_VERSION) throw err(400, "terms_required", "Please read and tick the terms and conditions to continue.", { termsVersion: TERMS_VERSION });
}
const termsEntry = async (subject: "pid" | "flat", ref: string) => ({ subject, ref, version: TERMS_VERSION, termsSha256: await termsSha256() });
const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;
async function auditKey(c: Ctx, eid: string): Promise<{ key: Bytes | null; scope: "event" | "platform" }> {
  if (eid !== "platform") { try { return { key: await eventKey(c, eid), scope: "event" }; } catch { /* the key is destroyed (or never existed): NOTHING about the client is kept for this event any more (audit AL) */ return { key: null, scope: "platform" }; } }
  return { key: await deriveKey32(c.env.MASTER_SECRET, "platform-audit"), scope: "platform" };
}
/** Browser-side protection on every answer: no framing, no sniffing, HTTPS only, no referrer, camera and place only for our own pages, and a closed content policy (the sealed report is one self-contained page, so it may run its own inline code and nothing from elsewhere). */
function secureHeaders(res: Response): void {
  const h = res.headers; const html = (h.get("content-type") ?? "").includes("text/html");
  const set = (k: string, v: string) => { try { h.set(k, v); } catch { /* immutable response: skipped */ } };
  set("strict-transport-security", "max-age=63072000; includeSubDomains; preload"); set("x-content-type-options", "nosniff"); set("x-frame-options", "DENY"); set("referrer-policy", "no-referrer");
  set("permissions-policy", "geolocation=(self), camera=(self), microphone=(), payment=(self), usb=(), interest-cohort=()"); set("cross-origin-opener-policy", "same-origin"); set("cross-origin-resource-policy", "same-origin");
  set("content-security-policy", html ? "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" : "default-src 'none'; frame-ancestors 'none'");
}
const routeName = (path: string) => path.split("/").map((w) => (!w ? w : KNOWN_WORDS.has(w) ? w : /^[0-9a-f]{32,}$/.test(w) ? ":id" : /^p_[0-9a-f]{16}$/.test(w) ? ":pid" : /^pt_[0-9a-f]{16}$/.test(w) ? ":pt" : ":x")).join("/").slice(0, 120);
/** Writes one audit row. Choices, receipts and passcodes are never part of it. Throws if the row cannot be written (the caller then refuses the request). */
async function writeAudit(c: Ctx, phase: "request" | "result", status: number | null): Promise<number> {
  const eid = c.eventId ?? "platform"; const { key, scope } = await auditKey(c, eid); const h = c.req.headers;
  const everything = { ip: c.ip, device: c.deviceId || null, browserSession: c.bsid || null, browserCookie: c.bid || c.newBid || null, ua: (h.get("user-agent") ?? "").slice(0, 300), acceptLanguage: (h.get("accept-language") ?? "").slice(0, 120), referer: (h.get("referer") ?? "").slice(0, 200), secChUa: (h.get("sec-ch-ua") ?? "").slice(0, 200), secChUaPlatform: (h.get("sec-ch-ua-platform") ?? "").slice(0, 40), secChUaMobile: (h.get("sec-ch-ua-mobile") ?? "").slice(0, 8), client: c.client, network: c.cf, forwardedFor: (h.get("x-forwarded-for") ?? "").slice(0, 200) };
  // audit AP2: a request row keeps a client record only when it is tied to an event whose key is live (encrypted under it, so a shred destroys it) or is a genuinely platform-level route (console, owner, internal, payments, sign-in). A request whose event is not known when it arrives (creating an event, an unknown handshake link) keeps NO client record, so no platform-key row can lead back to an erased event.
  const platformPath = /^\/api\/(super|internal|owner|pay|auth)(\/|$)/.test(c.url.pathname);
  const erased = key === null || (c.req.method === "POST" && /\/crypto-shred$/.test(c.url.pathname)) || (eid === "platform" && !platformPath); /* the shred call itself is written without client data from the start */ // an event whose key is destroyed keeps only the masked route, the method, the kind of actor and the time
  const ct = erased || key === null ? "" : await aesEncrypt(key, JSON.stringify(everything), "audit|" + eid);
  const bidNow = erased ? "" : c.bid || c.newBid || "";
  const r = await c.db.prepare("INSERT INTO access_audit(at_ms,event_id,phase,ref_id,method,route,actor_kind,actor_ref,status,log_seq,ct,ip_idx,dev_idx,key_scope,bsid_idx,bid_idx) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id")
    .bind(c.now, eid, phase, phase === "result" && c.auditScope === scope + ":" + eid ? c.auditId ?? null : null, c.req.method, routeName(c.url.pathname), c.actor?.kind ?? "anon", erased ? null : c.actor?.ref ?? null, status, phase === "result" ? c.lastSeq ?? null : null, ct, erased ? "-" : (await pepperHash(c.env, "ip", c.ip)).slice(0, 24), erased ? "-" : (await pepperHash(c.env, "dev", c.deviceId || "none")).slice(0, 24), scope,
      !erased && c.bsid ? (await pepperHash(c.env, "bsid", c.bsid)).slice(0, 24) : null, bidNow ? (await pepperHash(c.env, "bid", bidNow)).slice(0, 24) : null).first<{ id: number }>();
  if (phase === "request") c.auditScope = scope + ":" + eid; // a result row points to its request row only when both are in the same scope
  return r!.id;
}
/** Whitelist of what the browser may tell us about itself (screen, language, time zone ...). Anything else is dropped. */
function sanitizeClient(raw: string | null): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}; if (!raw || raw.length > 1500) return out;
  let o: any; try { o = JSON.parse(raw); } catch { return out; } if (!o || typeof o !== "object") return out;
  for (const k of ["screen", "viewport", "dpr", "tz", "lang", "langs", "platform", "touch", "memory", "cores", "colorDepth", "orientation", "online", "connection", "standalone", "cookiesEnabled", "storage", "appVersion"]) { const v = o[k]; if (typeof v === "string") out[k] = v.slice(0, 80); else if (typeof v === "number" && Number.isFinite(v)) out[k] = v; else if (typeof v === "boolean") out[k] = v; }
  return out;
}
function pickCf(req: Request): Record<string, string | number> | null {
  const cf = (req as any).cf as Record<string, unknown> | undefined; const out: Record<string, string | number> = {};
  for (const k of ["country"]) { const v = cf?.[k]; if (typeof v === "string" || typeof v === "number") out[k] = typeof v === "string" ? v.slice(0, 80) : v; }
  const ipc = req.headers.get("cf-ipcountry"); if (ipc && !out.country) out.country = ipc.slice(0, 4);
  return Object.keys(out).length ? out : null;
}
const maskIp = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 2).join(":") + ":*" : ip.split(".").slice(0, 2).join(".") + ".*.*");
async function readAudit(c: Ctx, eid: string, full: boolean): Promise<any[]> {
  const rows = (await c.db.prepare("SELECT * FROM access_audit WHERE event_id=? AND phase='result' ORDER BY id DESC LIMIT 500").bind(eid).all<any>()).results;
  const out = []; const erasedEv = eid !== "platform" && (await eventKey(c, eid).then(() => false).catch(() => true));
  for (const r of rows) {
    let d: any = null;
    try { if (!r.ct) throw 0; if (r.key_scope !== "event" && eid !== "platform") throw 0; const k = r.key_scope === "event" ? await eventKey(c, eid) : await deriveKey32(c.env.MASTER_SECRET, "platform-audit"); d = JSON.parse(await aesDecrypt(k, r.ct, "audit|" + eid)); } catch { /* erased */ }
    if (erasedEv) { out.push({ id: r.id, at: r.at_ms, method: r.method, route: r.route, actor: r.actor_kind, status: r.status, logSeq: r.log_seq, erased: true }); continue; } // an erased event shows no fingerprints and no person id (audit AM)
    out.push({ id: r.id, at: r.at_ms, method: r.method, route: r.route, actor: r.actor_kind, ref: r.actor_ref, status: r.status, logSeq: r.log_seq, ...(d ? (full ? { ip: d.ip, device: d.device, userAgent: d.ua } : { ip: maskIp(d.ip), device: String(d.device ?? "").slice(0, 6) + "...", userAgent: String(d.ua).split(/[ /]/)[0] }) : { erased: true }), ipFingerprint: r.ip_idx.slice(0, 8), deviceFingerprint: r.dev_idx.slice(0, 8) });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ guards
async function staff(c: Ctx, eid: string, action?: Parameters<typeof canDo>[2], extra: Parameters<typeof canDo>[3] = {}): Promise<{ tx: Tx; pid: string }> {
  const s = await requireSession(c, "staff");
  if (s.eventId !== eid) throw err(403, "wrong_event", "This sign-in is for another event.");
  await rateLimit(c, "write", s.tokenHash, 120, 60);
  const tx = await Tx.load(c, eid);
  if (action) { const d = canDo(await tx.st(), s.personId, action, extra); if (!d.ok) throw err(403, d.code, d.message); }
  return { tx, pid: s.personId! };
}
const decide = (d: { ok: true } | { ok: false; code: string; message: string }, status = 403) => { if (!d.ok) throw err(d.code === "already_voted" ? 409 : status, d.code, d.message); };
const needPack = (id: unknown): EnginePack => { const p = PACKS.get(String(id)); if (!p) throw err(400, "bad_pack", "Unknown rule pack."); return p; };

// ------------------------------------------------------------------------------------------------ public reads
route("GET", "/api/health", async () => json({ ok: true }));
route("GET", "/api/terms", async () => json({ version: TERMS_VERSION, text: TERMS_TEXT, sha256: await termsSha256() }));
route("GET", "/api/pubkey", async (c) => json({ alg: "Ed25519", ...(await publicKey(c.env)) }));
route("GET", "/api/schema", async () => json({ params: PARAMS.map(({ requiredWhen, ...p }) => ({ ...p, conditional: !!requiredWhen })), options: OPTIONS, eventTypes: EVENT_TYPES, prices: PRICES_PUBLIC, priceText: { india: [formatPrice(priceFor("meeting", "IN")), formatPrice(priceFor("election", "IN"))], world: [formatPrice(priceFor("meeting", "US")), formatPrice(priceFor("election", "US"))] }, electionFormats: ["single_post", "ranked_posts", "top_n"], ballotDesign: defaultBallotDesign(), milestones: ["start", "votingStart", "votingEnd", "end"] }));
route("GET", "/api/packs", async () => json([...PACKS.values()].map((p) => ({ id: p.id, name: p.name, jurisdiction: p.jurisdiction, confidence: p.confidence, needsLawyer: p.needsLawyer, recommended: p.recommended }))));
route("GET", "/api/packs/:id", async (c, m) => json(needPack(m[1])));

route("GET", "/api/events/:id", async (c, m) => {
  const tx = await Tx.load(c, m[1]!); const st = await tx.st();
  // FIX2: this anonymous route masked nothing in the officials fields before; the name is already masked by the model, the designation, authority, note and the "Listed ..." lines are masked here.
  // FIX4: group labels, person labels and typed reasons also hide the known names typed inside them.
  return json({ model: (await publicBundle(c, tx)).model, progress: progressOf(st) }); // FIX5: replayed from the log with known names hidden inside typed text (labels, group labels, reasons)
});
route("GET", "/api/events/:id/log", async (c, m) => {
  const e = await loadEntries(c.db, m[1]!); if (!e.length) throw err(404, "no_event", "No such event.");
  // 0.3.9 (DEC-P06-001, option A): officials' names are masked on output; the stored chain is unchanged.
  return json({ head: { seq: e.length, hash: e.at(-1)!.hash }, entries: (await publicBundle(c, await Tx.load(c, m[1]!))).log, notice: PUBLIC_OFFICIAL_NOTICE, ...(await publicKey(c.env)) }); // FIX5: typed text masked, from the pre-masked snapshot once a key was destroyed
});
route("GET", "/api/events/:id/template", async (c, m) => {
  const pb = await publicBundle(c, await Tx.load(c, m[1]!)); // labels come from the replay of the masked log
  const t = cloneTemplate(pb.st, { cloneIsVerifiedOrganizerOfSource: false });
  // DEC-P06-001: officials are copied into a template only for the verified Organizer or Host of the source event (clone.ts), so this anonymous read gets none; the map only masks names if that ever changes.

  return json({ ...t, officials: t.officials.map((o) => ({ ...o, name: maskName(o.name) })) });
});
route("GET", "/api/events/:id/receipts/:pid", async (c, m) => {
  const st = await (await Tx.load(c, m[1]!)).st(); const seal = st.seals.get(m[2]!);
  if (!seal) throw err(404, "not_sealed", "The receipt list appears when voting on this point closes.");
  const q = c.url.searchParams.get("check");
  return json(q ? { found: seal.receipts.includes(q) } : { receipts: seal.receipts, digest: seal.digest });
});

route("GET", "/api/r/:id", async (c, m) => {
  // FIX5: the public page is rendered from the masked replay of the log (the sealed report's length when one exists), never from the stored sealed file, so labels, group labels and reasons are masked
  // from the pre-masked copy even after a key was destroyed. It has no seal block, as before it was not the sealed file. The sealed original stays available to the Organizer, byte for byte.
  const tx = await Tx.load(c, m[1]!); const rep = await c.db.prepare("SELECT html FROM reports WHERE event_id=? ORDER BY rev DESC LIMIT 1").bind(tx.eid).first<{ html: string }>();
  const pk = await publicKey(c.env); const pb = await publicBundle(c, tx, rep ? extractData(rep.html)?.log.length : undefined);
  // This public copy carries no seal, so the in-page "Verify" cannot work here: the button is hidden and the page says plainly where the record is checked instead of showing an internal error.
  const html = maskOfficialNamesInHtml(renderReportHtml(pb.model, pb.log, pk.publicKey, pk.kid), officialNames(tx.entries))
    .replace('<button class="noprint" id="vbtn" type="button"', '<span class="fine" data-testid="public-copy-check">This public copy has no seal, so it cannot be checked inside the page. To check the record, type the event code on the verify page.</span> <button class="noprint" id="vbtn" type="button" hidden')
    .replace('<span id="verify-out" role="status">Not checked yet.</span>', '<span id="verify-out" role="status"></span>');
  const dl = c.url.searchParams.get("download") === "1";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-disposition": `${dl ? "attachment" : "inline"}; filename="aoa-rwa-${m[1]!.slice(0, 8)}-public-view.html"`, "x-townhall-view": "public-masked", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:" } });
});
route("GET", "/api/r/:id/head", async (c, m) => {
  const last = await c.db.prepare("SELECT seq, hash FROM log_entries WHERE event_id=? ORDER BY seq DESC LIMIT 1").bind(m[1]!).first<{ seq: number; hash: string }>();
  if (!last) throw err(404, "no_event", "No such event.");
  const s = await c.db.prepare("SELECT status FROM event_status WHERE event_id=? ORDER BY id DESC LIMIT 1").bind(m[1]!).first<{ status: string }>();
  return json({ seq: last.seq, hash: last.hash, status: s?.status ?? "setup", serverNow: c.now });
});
/** 0.3.9 (coordinator, 13 Dec 2026): the public check runs on the SERVER over the raw stored chain and the sealed file. Only the result and masked text leave; names, raw log and sealed digest stay inside. */
route("GET", "/api/r/:id/check", async (c, m) => {
  const eid = m[1]!; const tx = await Tx.load(c, eid); const pk = await publicKey(c.env); const names = await publicNames(c, eid, tx.entries);
  const rep = await c.db.prepare("SELECT html FROM reports WHERE event_id=? ORDER BY rev DESC LIMIT 1").bind(eid).first<{ html: string }>();
  const model = buildReportModel(await tx.st());
  let afterSeal = 0; let ok: boolean, problems: string[], seal: boolean | null = null, chain: boolean, replayOk: boolean, keyMatches: boolean | null = null;
  if (rep) {
    const v = await verifyReportHtml(rep.html, { publicKey: pk.publicKey }); ok = v.ok; problems = [...v.problems]; seal = v.seal; chain = v.chain; replayOk = v.model; keyMatches = v.keyMatches;
    // 0.3.9: the STORED chain must still start with exactly the sealed log (entries added after publication, such as a platform action, are legitimate).
    const sealed = extractData(rep.html)?.log ?? []; const stored = tx.entries; afterSeal = Math.max(0, stored.length - sealed.length);
    const full = await verifyChain(stored, pk.publicKey); if (!full.ok) { ok = false; chain = false; problems.push("log chain fails: an entry added after publication does not fit with the entries around it"); }
    if (sealed.length > stored.length || sealed.some((s, i) => stored[i]?.hash !== s.hash || stored[i]?.sig !== s.sig || canonical(stored[i]!.entry as any) !== canonical(s.entry as any))) { ok = false; chain = false; problems.push("log chain fails: the stored record differs from the sealed record"); }
  }
  else { const v = await verifyEmbedded({ model, log: tx.entries, publicKey: pk.publicKey, kid: pk.kid }); ok = v.ok; problems = v.problems; chain = !v.problems.some((p) => /log chain/.test(p)); replayOk = !v.problems.some((p) => /replay|displayed figures/.test(p)); }
  const ts = tx.entries.map((e) => e.entry.ts);
  return json({ ok, problems: maskProblems(problems, names, (await indexHits(c, eid, [{ entry: { payload: { problems } } }])).hits), // officials, people and indexed (erased) names, any letter case
   seal, chain, model: replayOk, keyMatches, live: !rep, afterSeal, entries: tx.entries.length, firstTs: ts[0] ?? null, lastTs: ts.at(-1) ?? null, kid: pk.kid, head: { seq: tx.entries.length, hash: tx.entries.at(-1)!.hash }, officialsMasked: names.length > 0, notice: PUBLIC_OFFICIAL_NOTICE, viewNotice: PUBLIC_VIEW_NOTICE });
});
/** 0.3.9: the SEALED file, byte for byte as published, for the signed-in Organizer (or anyone who may edit the setup). This is the file whose seal verifies. */
route("GET", "/api/events/:id/report/original", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "read_contacts"); // Organizer or Host; still allowed after the event is closed
  const rep = await c.db.prepare("SELECT html FROM reports WHERE event_id=? ORDER BY rev DESC LIMIT 1").bind(tx.eid).first<{ html: string }>();
  if (!rep) throw err(409, "not_published", "The report is published when the event closes.");
  return new Response(rep.html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="aoa-rwa-${tx.eid.slice(0, 8)}-report.html"`, "x-townhall-view": "sealed-original", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:" } });
});
route("GET", "/api/r/:id/data", async (c, m) => { const tx = await Tx.load(c, m[1]!); const pk = await publicKey(c.env); const pb = await publicBundle(c, tx); return json({ model: pb.model, log: pb.log, notice: PUBLIC_OFFICIAL_NOTICE, ...pk }); });

// ------------------------------------------------------------------------------------------------ create event (and clone)
route("POST", "/api/events", async (c) => {
  const b = c.body;
  await rateLimit(c, "create-ip", c.ip, 5, 3600); await rateLimit(c, "create-ip-d", c.ip, 10, 86400);
  await checkTurnstile(c, b.turnstile);
  if (!(await mailQuotaLeft(c, "create"))) throw err(503, "mail_quota_reached", "We cannot send email right now (daily limit reached). Please try again tomorrow.");
  const kind = b.kind === "election" ? "election" : b.kind === "meeting" ? "meeting" : (() => { throw err(400, "bad_kind", "kind must be meeting or election."); })();
  const eventType = EVENT_TYPES.includes(b.eventType) ? (b.eventType as string) : (() => { throw err(400, "bad_event_type", "Unknown event type."); })();
  const o = b.organizer ?? {};
  const org = { name: str(o.name, "organizer name", 2, 80), email: emailOf(o.email), phone: optStr(o.phone, "phone", 20) };
  await rateLimit(c, "create-addr", await pepperHash(c.env, "create-addr", org.email), Math.max(1, parseInt(c.env.CREATE_PER_ADDRESS ?? "3", 10) || 3), 86400); // at most 3 events a day for one organizer address: nobody can use event creation to mail an address again and again

  // clone source (anyone may clone a public event; the private roll only for its verified Organizer or Host: isSrcOrg below also admits the "host" role)
  let tpl: ReturnType<typeof cloneTemplate> | null = null; let srcTx: Tx | null = null; let isSrcOrg = false;
  if (b.cloneFrom) {
    srcTx = await Tx.load(c, String(b.cloneFrom)); const sst = await srcTx.st();
    const m = /^Bearer ([0-9a-f]{64})$/.exec(c.req.headers.get("authorization") ?? "");
    if (m) { const sess = await c.db.prepare("SELECT person_id, event_id FROM sessions WHERE token_hash=? AND kind='staff' AND expires_ms>?").bind(await pepperHash(c.env, "session", m[1]!), c.now).first<any>(); isSrcOrg = !!sess && sess.event_id === srcTx.eid && !!(sst.people.get(sess.person_id)?.roles.includes("organizer") || sst.people.get(sess.person_id)?.roles.includes("host")) && !!sst.people.get(sess.person_id)?.verified; }
    tpl = cloneTemplate(sst, { cloneIsVerifiedOrganizerOfSource: isSrcOrg, wantPrivateRoll: sbool(b.privateRoll, "privateRoll", false) });
  }
  const soc = b.society ?? {};
  const society = {
    name: pstr(soc.name ?? tpl?.society.name, "society name", 2, 120), address: pstr(soc.address ?? tpl?.society.address, "society address", 2, 240),
    registrationNo: pstr(soc.registrationNo ?? tpl?.society.registrationNo, "registration number", 1, 60), kind: pstr(soc.kind ?? tpl?.society.kind ?? "AOA", "society kind", 2, 30),
  };
  const pack = needPack(b.packId ?? tpl?.packId);
  const country = (isCountry(b.country) ? b.country : pack.jurisdiction.split("-")[0]!).toUpperCase();
  if (!isCountry(country)) throw err(400, "bad_country", "Please choose the country of the society (two letters, for example IN or US).");
  const scheduledMs = int(b.schedule?.start?.atMs ?? b.scheduledMs, "scheduledMs", c.now - 86_400_000, c.now + 3 * 366 * 86_400_000);
  let schedule: Schedule = (b.schedule ? cleanSchedule(b.schedule) : null) ?? defaultSchedule(scheduledMs, pstr(b.venue, "venue", 2, 200));
  { const sv = validateSchedule(schedule); if (sv) throw err(400, "bad_schedule", sv); }
  const title = pstr(b.title ?? tpl?.title, "title", 3, 120), venue = pstr(b.venue, "venue", 2, 200), timezone = popt(b.timezone ?? tpl?.timezone, "timezone", 60) || "UTC";

  let rs: RuleSet = tpl ? { packId: pack.id, params: { ...tpl.params }, options: { ...tpl.options }, locked: { ...pack.locked } } : newRuleSet(pack, kind, eventType as any);
  if (b.useRecommended) rs = applyRecommended(rs);

  await requireTerms(c);
  const eid = randomHex(16), pid = newId("p_", 8);
  c.eventId = eid;
  const tx = Tx.fresh(c, eid);
  const stmts: D1Stmt[] = [];
  const { db } = c;
  await tx.add("event_created", { pid, role: "organizer" }, { kind, eventType, title, venue, scheduledMs: schedule.start.atMs, schedule: schedule as any, country, packId: pack.id, timezone, society, createdFrom: tpl ? tpl.createdFrom : null } as any,
    () => [
      db.prepare("INSERT INTO societies(id,name,address,registration_no,kind,created_ms) VALUES(?,?,?,?,?,?)").bind(eid, society.name, society.address, society.registrationNo, society.kind, c.now),
      db.prepare("INSERT INTO events(id,society_id,kind,event_type,title,venue,scheduled_ms,pack_id,created_from_event_id,organizer_person_id,created_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(eid, eid, kind, eventType, title, venue, schedule.start.atMs, pack.id, tpl?.createdFrom ?? null, pid, c.now),
    ]);
  await tx.add("rules_initialized", { system: true }, { packId: rs.packId, packName: pack.name, packConfidence: pack.confidence, packNeedsLawyer: pack.needsLawyer, params: rs.params as any, options: rs.options as any, locked: rs.locked as any }, (seq) => [
    ...OPTIONS.map((o) => db.prepare("INSERT INTO event_options(event_id,key,value,locked,locked_reason,rev,log_seq) VALUES(?,?,?,?,?,1,?)").bind(eid, o.key, rs.options[o.key] === true ? 1 : 0, rs.locked[o.key] ? 1 : 0, rs.locked[o.key]?.reason ?? null, seq)),
    ...Object.entries(rs.params).filter(([, v]) => v !== null).map(([k, v]) => db.prepare("INSERT INTO event_rules(event_id,scope,param,value_json,rev,changed_by,reason,log_seq,at_ms) VALUES(?,?,?,?,1,?,?,?,?)").bind(eid, "event", k, JSON.stringify(v), pid, "initial", seq, c.now)),
  ]);
  const key = await eventKey2(c, eid, stmts);
  stmts.push(...(await personStmts(c, eid, pid, org, null, key)));
  await tx.add("role_appointed", { system: true }, { pid, role: "organizer", appointedBy: null, maskedName: maskName(org.name), maskedEmail: maskEmail(org.email) }, (seq) => [roleStmt(c, eid, pid, "organizer", "appoint", null, seq), statusStmt(c, eid, "setup", seq)]);
  await tx.add("terms_accepted", actorOf(pid, "organizer"), await termsEntry("pid", pid));
  if (tpl) {
    if (tpl.flats.length) await tx.add("roll_set", actorOf(pid, "organizer"), { rev: 1, flats: tpl.flats } as any, () => tpl!.flats.map((f) => db.prepare("INSERT INTO flats(event_id,flat_no,weight,eligible,rev) VALUES(?,?,?,?,1)").bind(eid, f.flatNo, f.weight, f.eligible ? 1 : 0)));
    for (const p of tpl.points) {
      const pointId = newId("pt_", 8);
      await tx.add("point_added", actorOf(pid, "organizer"), { pointId, ...p, rev: 1 } as any, (seq) => [pointStmt(c, eid, pointId, p, 1, seq)]);
    }
    for (const o of tpl.officials) await tx.add("official_set", actorOf(pid, "organizer"), { id: newId("of_", 6), ...o } as any);
    for (const r of tpl.customRules) await tx.add("custom_rule_set", actorOf(pid, "organizer"), r as any);
    for (const o of tpl.overrides) if (rs.locked[o.key]) await tx.add("option_overridden", actorOf(pid, "organizer"), { key: o.key, value: o.value, declaration: o.declaration, lawReason: rs.locked[o.key]!.reason } as any, (seq) => [db.prepare("INSERT INTO event_options(event_id,key,value,locked,locked_reason,rev,log_seq) VALUES(?,?,?,0,NULL,?,?)").bind(eid, o.key, o.value ? 1 : 0, 1000, seq)]);
    await tx.add("clone_linked", { system: true }, { direction: "from", eventId: tpl.createdFrom });
    if (tpl.includePrivateRoll && srcTx) {
      const rows = (await db.prepare("SELECT p.id, p.flat_no, c.ct FROM people p JOIN private_contacts c ON c.person_id=p.id WHERE p.event_id=? AND p.flat_no IS NOT NULL").bind(srcTx.eid).all<any>()).results;
      const srcKey = await eventKey(c, srcTx.eid);
      for (const r of rows) {
        const contact = await openContact(c, srcTx.eid, r.id, r.ct); if (!contact) continue; const hid = newId("p_", 8); void srcKey;
        stmts.push(...(await personStmts(c, eid, hid, contact, r.flat_no, key)));
        await tx.add("holder_added", actorOf(pid, "organizer"), { pid: hid, flatNo: r.flat_no, maskedName: maskName(contact.name) });
      }
    }
    // the clone link is recorded in BOTH logs
    await srcTx!.add("clone_linked", { system: true }, { direction: "to", eventId: eid });
    stmts.push(...srcTx!.stmts); srcTx!.stmts = [];
  }
  await tx.commit(stmts);
  // issue the email passcode (organizer must verify before anything else, including payment)
  try { await issueLogin(c, eid, pid, org.email, society.name, "create"); }
  catch (e) { if (!(e instanceof ApiError)) throw e; return json({ eventId: eid, personId: pid, mailSent: false, next: "The event was created but the code could not be emailed. Ask for a new code on the sign-in page with your email address." }, 201); } // the event exists, so the caller is told its id and the way back in (no orphan)
  return json({ eventId: eid, personId: pid, next: "Enter the 6-digit code we emailed you." }, 201);
});
async function eventKey2(c: Ctx, eid: string, stmts: D1Stmt[]): Promise<Bytes> {
  const key = crypto.getRandomValues(new Uint8Array(32));
  stmts.unshift(c.db.prepare("INSERT INTO event_keys(event_id,wrapped_key,created_ms,destroyed_ms) VALUES(?,?,?,NULL)").bind(eid, await aesEncrypt(await wrapKey(c.env), b64url(key), eid), c.now));
  return key;
}
const pointStmt = (c: Ctx, eid: string, pointId: string, p: any, rev: number, seq: number) =>
  c.db.prepare("INSERT INTO agenda_points(point_id,event_id,number,title,body,kind,options_json,max_choices,majority_class,secret,extra_json,rev,log_seq) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(pointId, eid, p.number, p.title, p.body, p.kind, JSON.stringify(p.options), p.maxChoices, p.majorityClass, p.secret ? 1 : 0, JSON.stringify({ labels: p.labels ?? {}, minChoices: p.minChoices ?? 1, format: p.format ?? null, seats: p.seats ?? [], topN: p.topN ?? null, design: p.design ?? null }), rev, seq);

/**
 * B1 (owner decision, 2 Nov 2026): once the notice has gone out, a change of title or place is mailed to the flat holders who have an email on the list, with the old and the new words,
 * so nobody turns up at the wrong place. Best effort: a mail problem (daily limit, provider down) never undoes the change; the counts come back to the Organizer.
 * Goes through sendMail, so with no provider configured the mails only land in the local outbox (nothing leaves the machine until the owner sets the mail sender).
 */
const NOTICE_MAX = 500;
async function mailDetailsChanged(c: Ctx, eid: string, society: string, kind: string, was: { title: string; venue: string }, now: { title: string; venue: string }, reason: string): Promise<{ mailed: number; mailFailed: number }> {
  const rows = (await c.db.prepare("SELECT id FROM people WHERE event_id=? AND flat_no IS NOT NULL ORDER BY id").bind(eid).all<{ id: string }>()).results;
  const out = { mailed: 0, mailFailed: 0 };
  // at most one notice batch per event per hour (a second edit inside the hour sends nothing more; the notice links to the full record with the old and the new words) and 3 batches a day
  if (!(await bump(c, "notice-hour", eid, 1, 3600)) || !(await bump(c, "notice-day", eid, 3, 86400))) return { ...out, coalesced: true } as any;
  const work = async () => {
    const seen = new Set<string>(); const to: string[] = [];
    for (const r of rows) {
      let ct: Contact | null = null; try { ct = await contactOf(c, eid, r.id); } catch { continue; } // erased or unreadable: skip
      const em = (ct.email ?? "").trim().toLowerCase(); if (!em || seen.has(em)) continue; seen.add(em); if (to.length < NOTICE_MAX) to.push(ct.email.trim());
    }
    if (seen.size > to.length) (out as any).omitted = seen.size - to.length; // the batch stops at 500: the Organizer is told how many were not mailed
    if (!to.length) return;
    const what = kind === "election" ? "election" : "meeting"; const origin = (c.env.PUBLIC_ORIGIN ?? c.url.origin).replace(/\/+$/, "");
    const lines = [`Dear member, a small but important note about the ${what} of ${society}.`, "", `The Organizer has changed its details. Please keep the new ones:`, ""];
    if (now.title !== was.title) lines.push(`Title: was "${was.title}", now "${now.title}"`);
    if (now.venue !== was.venue) lines.push(`Place: was "${was.venue}", now "${now.venue}"`);
    if (reason) lines.push("", `Reason: ${reason}`);
    lines.push("", `The full record, with the old and the new words, is here:`, `${origin}/e/${eid}`, "", `With thanks, ${BRAND}`);
    const subject = `Meeting details changed: ${now.title}`; const text = lines.join("\n") + "\n"; const batch = Math.floor(c.now / 3_600_000);
    for (let i = 0; i < to.length; i++) {
      const mark = "noticed:" + eid + ":" + batch + ":" + (await pepperHash(c.env, "noticed", to[i]!.toLowerCase())).slice(0, 24); // who was mailed in this batch (hashed): never twice
      if (await kvGet(c, mark)) continue;
      try { await sendMail(c, to[i]!, subject, text, [], "notice"); await kvSet(c, mark, String(c.now)); out.mailed++; }
      catch (e) { out.mailFailed++; if (e instanceof ApiError && e.code === "mail_quota_reached") { out.mailFailed += to.length - i - 1; break; } } // over the notice pool: the rest are not tried
    }
  };
  if (c.wait) { await defer(c, work); return { ...out, queued: true } as any; } // in production the mails go out after the answer
  await work(); return out;
}

// ------------------------------------------------------------------------------------------------ email passcode login
/** The epoch of a subject (a person, a flat, the console). The break-glass route raises it, which starts every counter of that subject from zero. */
const subjEpoch = async (c: Ctx, key: string) => key + "|e" + ((await kvGet(c, "epoch:" + key)) ?? "0");
/** The GUESS counters also depend on a second epoch that the staff reset raises: a staff reset frees a locked person but never gives back the code-request budget. */
const guessEpoch = async (c: Ctx, key: string) => (await subjEpoch(c, key)) + "|g" + ((await kvGet(c, "epoch:g:" + key)) ?? "0");
/**
 * 0.3.9: every passcode check goes through TWO counters of wrong guesses that a new code does not reset.
 * Tier 1: per subject AND client (hashed IP), strict: only the client that keeps guessing is blocked, nobody else.
 * Tier 2: per subject over everybody, loose: when it trips the person is told by email, and from then on only a code issued AFTER the trip can be tried (a new code by the email link works); it never refuses a new code.
 * A guess is reserved with one atomic upsert before the code is checked and given back only when the code was right.
 */
/** The one-tap link token of a code: stored (hashed) when the code is issued, compared in constant time. */
async function linkTokenOk(c: Ctx, codeId: string, tok: unknown): Promise<boolean> {
  if (typeof tok !== "string" || !/^[0-9a-f]{32}$/.test(tok)) return false;
  const v = await kvGet(c, "ltok:" + codeId); if (!v) return false;
  return sameSecret(await pepperHash(c.env, "ltok", tok), v.slice(v.indexOf(":") + 1));
}
/** A platform-level alert: logged and written to super_admin_actions, once per kind per day (never silent). */
async function platformAlert(c: Ctx, action: string, reason: string) {
  const first = ((await c.db.prepare("INSERT OR IGNORE INTO kv_state(k,v) VALUES(?,?)").bind("platalert:" + action + ":" + Math.floor(c.now / 86_400_000), String(c.now)).run())?.meta?.changes ?? 0) === 1; if (!first) return;
  console.error("townhall PLATFORM ALERT: " + action + ": " + reason);
  try { await c.db.prepare("INSERT INTO super_admin_actions(at_ms,actor_hash,action,event_id,reason,log_seq) VALUES(?,?,?,?,?,NULL)").bind(c.now, "system", action, "platform", reason.slice(0, 200)).run(); } catch { /* the log line stays */ }
}
type AlertWhy = "trip" | "burned";
/** Runs a notification after the answer when the host allows it (waitUntil), otherwise before; a failure is never the caller's problem. */
const defer = async (c: Ctx, fn: () => Promise<unknown>) => { const run = () => fn().catch((e) => console.error("townhall: notification failed: " + String((e as any)?.code ?? e).slice(0, 80))); if (c.wait) c.wait(new Promise((ok) => setTimeout(ok, 0)).then(run)); else await run(); }; // with a host context the work starts AFTER the answer has been returned
async function guardedVerify(c: Ctx, kind: string, subjectKey: string, a: Parameters<typeof verifyPasscode>[0], o: { t1: number; t2: number; daily: number; alert?: (why: AlertWhy) => Promise<void> }) {
  // 0.3.9 ROOT RULE: a guess is charged ONLY when it is made against a LIVE code (unused, unexpired, not locked). With no live code a guess cannot succeed, so it costs no budget anywhere and changes no state: a stranger who knows only public ids cannot lock anybody out of anything unless a live code exists, and then only for that code's life (the person asks for a new one, which needs the email address).
  const rows0 = (await a.store.forSubject(a.eventId, a.purpose, a.subject)).filter((r) => !r.voidedMs); const live0 = rows0[rows0.length - 1];
  if (!live0 || live0.usedMs || live0.expiresMs <= c.now || live0.lockedUntilMs > c.now) return verifyPasscode(a);
  const sk = await guessEpoch(c, subjectKey); const taken: AttemptToken[] = []; const giveBack = async () => { for (const t of taken) await refundAttempt(c, t); };
  const take = async (k: string, subj: string, limit: number, win: number, soft: boolean) => { const t = await reserveAttempt(c, k, subj, limit, win, soft); taken.push(t); return t; };
  const alertOnce = async (tripKey: string, why: AlertWhy) => { const first = ((await c.db.prepare("INSERT OR IGNORE INTO kv_state(k,v) VALUES(?,?)").bind(tripKey, String(c.now)).run())?.meta?.changes ?? 0) === 1; if (first && o.alert && (await bump(c, "alert-event", a.eventId, 10, 86400))) await defer(c, async () => { try { await o.alert!(why); } catch (e) { await c.db.prepare("DELETE FROM kv_state WHERE k=?").bind(tripKey).run(); throw e; } }); /* claimed atomically (one alert per subject per 24 hours); the claim is given back when the mail failed, so the next trip tries again */ return (await kvGet(c, tripKey)) ?? String(c.now); };
  const dayIdx = Math.floor(c.now / 86_400_000);
  try {
    await take(kind + "1", sk + "|" + c.ip, o.t1, 3600, false);
    const t2 = await take(kind + "2", sk, o.t2, 3600, true);
    const dayTok = await reserveSliding(c, kind + "D", sk, o.daily, 24, true); taken.push(dayTok);
    if (dayTok.over) {
      // Daily cap tripped: typed-code sign-in is OFF while it lasts (a sliding 24 hours). The ONLY way in is the emailed link: its token exists only in that email and is bound to the code issued with it. A right token costs nothing from any shared budget. A staff reset or the owner's break-glass also frees the subject.
      await alertOnce("tripD:" + dayTok.k + ":" + dayIdx, "trip");
      if (!(await linkTokenOk(c, live0.id, c.body?.linkToken))) throw err(429, "rate_limited", "Too many tries. Please use the link in your email, or ask for a new one.", { retryAfterSec: 86400 });
      await refundAttempt(c, dayTok); taken.splice(taken.indexOf(dayTok), 1); // a right link token is not counted against the daily cap (refunded exactly once)
    }
    if (t2.over) {
      const tripMs = await alertOnce("trip:" + t2.k + ":" + dayIdx, "trip");
      if (live0.issuedMs <= Number(tripMs)) throw err(429, "rate_limited", "Too many tries. Please wait a little and try again.", { retryAfterSec: 3600 });
    }
  } catch (e) { await giveBack(); throw e; } // a refused request is not counted as a guess
  const res = await verifyPasscode(a); if (res.ok) await giveBack();
  else if (res.lockedNow) await alertOnce("burn:" + sk + ":" + dayIdx, "burned"); // the code was burned by wrong guesses: the person is told ONCE
  return res;
}
/** True once the report is published: from then on the chain accepts only a few entry types (migrations 0004 and 0009), so sign-in bookkeeping is not appended (the request audit already records every sign-in). */
/** A flat number from the path: a malformed %-escape is a 400, never a 500. */
/** audit AG: a flat number is written into the public log and the roll, so it is limited to letters, digits, space, dot, slash and hyphen (24 characters at most), wherever it comes from. */
const flatStr = (v: unknown, name: string): string => { const f = str(v, name, 1, 24); if (flatProblem(f)) throw err(400, "bad_flat", "A flat number can hold letters, digits, space, dot, slash and hyphen only, and cannot look like a mobile number."); return f; };
/** audit AI: free text that is published is scanned (no allow list) and a refusal names the field. */
const textCheck = (r: string, name: string): string => { if (r && scanPublic(r).length) throw err(400, "text_has_contact", `${name} cannot hold an email address or a phone number.`); return r; };
const pstr = (v: unknown, name: string, min: number, max: number): string => textCheck(str(v, name, min, max), name);
const popt = (v: unknown, name: string, max: number): string => textCheck(optStr(v, name, max), name);
/** audit AJ: the reason a paper ballot was voided is one of a few fixed words (it is kept in a plain column, so it cannot be free text). */
const VOID_REASONS = ["spoiled", "wrong_flat", "damaged", "other"];
const voidReason = (v: unknown): string => { if (v === undefined || v === null || v === "") return "spoiled"; if (typeof v === "string" && VOID_REASONS.includes(v)) return v; throw err(400, "bad_void_reason", "The reason must be spoiled, wrong_flat, damaged or other."); };
/** audit AJ: the place-finding error is stored as one of a few fixed words, not as the browser's text. */
const geoCode = (v: unknown): string | null => { const t = typeof v === "string" ? v.toLowerCase() : ""; return !t ? null : /denied|permission/.test(t) ? "denied" : /time/.test(t) ? "timeout" : /support|unavail|position/.test(t) ? "unavailable" : "other"; };
/** audit AP: a yes/no field that changes who can vote, whether a ballot is secret or a privacy setting must be exactly true or false when it is sent; anything else is a 400, never a silent yes. */
const sbool = (v: unknown, name: string, dflt: boolean): boolean => { if (v === undefined) return dflt; if (typeof v === "boolean") return v; throw err(400, "bad_" + name, `${name} must be true or false.`); };
const decFlat = (s: string) => { let f: string; try { f = decodeURIComponent(s); } catch { throw err(400, "no_flat", "That flat is not on the list."); } if (flatProblem(f)) throw err(400, "no_flat", "That flat is not on the list."); return f; };
const published = async (c: Ctx, eid: string) => !!(await c.db.prepare("SELECT 1 x FROM reports WHERE event_id=?").bind(eid).first());
/** True when no attendance or sign-in bookkeeping may be written any more: the report is published, or the event is closed, cancelled or suspended. */
const eventClosed = async (c: Ctx, eid: string) => { if (await published(c, eid)) return true; const es = await c.db.prepare("SELECT status FROM event_status WHERE event_id=? ORDER BY id DESC LIMIT 1").bind(eid).first<{ status: string }>(); return !!es && ["closed", "cancelled", "suspended"].includes(es.status); };
const closedAttendance = () => err(409, "event_closed", "This event is closed, so attendance can no longer be marked.");
/** A code mail that could not be sent must not leave the person without a working code: the earlier codes come back and the new one is dropped. */
async function restoreCodes(c: Ctx, voidedIds: string[], newId: string) { try { for (const id of voidedIds) await c.db.prepare("UPDATE passcodes SET voided_ms=NULL WHERE id=?").bind(id).run(); await c.db.prepare("UPDATE passcodes SET voided_ms=? WHERE id=?").bind(c.now, newId).run(); } catch { /* best effort */ } }
/** One wrong guess is RESERVED in the database before the code is looked at (a conditional update that only succeeds while fewer than 5 are used), so parallel guesses cannot all pass on a stale count; a right code gives it back. When no try can be reserved the fresh row decides (dead, done, voided, expired). */
async function reserveTry(c: Ctx, h: Handshake, side: "voter" | "monitor"): Promise<{ h: Handshake; reserved: boolean }> {
  const col = side === "voter" ? "tries_voter" : "tries_monitor";
  const r = await c.db.prepare(`UPDATE handshakes SET ${col}=${col}+1 WHERE id=? AND completed_ms IS NULL AND voided_ms IS NULL AND ${col} < ?`).bind(h.id, HANDSHAKE_MAX_TRIES).run();
  if ((r?.meta?.changes ?? 0) === 1) return { h: side === "voter" ? { ...h, triesVoter: 0 } : { ...h, triesMonitor: 0 }, reserved: true };
  const row = await c.db.prepare("SELECT * FROM handshakes WHERE id=?").bind(h.id).first<any>(); return { h: row ? await hsFrom(c, row) : h, reserved: false };
}
const mailDown = () => err(503, "mail_unavailable", "We cannot send email right now. Please try again later.");
async function issueLogin(c: Ctx, eid: string, pid: string, to: string, society: string, pool: "staff" | "create" = "staff"): Promise<void> {
  if (!mailConfigured(c.env)) throw mailDown(); // 0.3.9: checked BEFORE any passcode or log entry is written
  if (!(await mailQuotaLeft(c, pool))) throw err(503, "mail_quota_reached", "We cannot send email right now (daily limit reached). Please try again tomorrow."); // before any write, the same for every address
  // 0.3.9: at most 2 code mails per person per hour and 6 a day from a device that has not signed in before (30 an hour from one that has), and 6 an hour from one address. Someone who knows a registered address can still use up these few mails; that is why sign-in codes have their own bounded pool and the person is told once an hour.
  const trusted = !!c.deviceId && (await kvGet(c, "trusted:" + (await pepperHash(c.env, "trusted", eid + "|" + pid + "|" + c.deviceId)))) !== null;
  // order matters: the person's own limit and the address limit are charged FIRST, the event-wide pool only for a request that passed them, so one address can use at most its own 2 an hour and 6 a day of the pool
  if (!(await bump(c, "reissue-person", await subjEpoch(c, eid + "|" + pid), trusted ? 30 : 2)) || (!trusted && !(await bump(c, "reissue-person-day", await subjEpoch(c, eid + "|" + pid), 6, 86400)))) {
    if (await bump(c, "reissue-alert", eid + "|" + pid, 1)) await sendMail(c, to, `Sign-in codes for ${BRAND}`, "Many sign-in codes were asked for your account in the last hour, so no more will be emailed for now. If it was not you, no action is needed. If you need to sign in, ask the organizer for a reset, or sign in again from the device you used before.\n", [], "alert").catch(() => {});
    return;
  }
  if (!trusted && !(await bump(c, "login-mail-ip", c.ip, 6, 3600))) return; // one address cannot ask for code mails for many people
  if (!(await bump(c, "login-mail-event", eid, 40, 86400))) return; // no single event can use more than 40 sign-in code mails a day of the pool that all events share
  const tx = await Tx.load(c, eid); const pub = await published(c, eid);
  const { code, voidedIds, row: codeRow } = await issuePasscode({ store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: eid, purpose: "login", subject: pid, nowMs: c.now, ttlMs: LOGIN_TTL_MS, newId: () => newId("pc_"), issuedBy: null });
  if (!pub) { await tx.add("passcode_issued", { system: true }, { purpose: "login", subjectKind: "person", subject: pid, voided: voidedIds.length }); await tx.commit(); }
  const linkTok = randomHex(16); await kvSet(c, "ltok:" + codeRow.id, c.now + ":" + (await pepperHash(c.env, "ltok", linkTok))); // the link token is bound to THIS code and lives only in this email
  const origin = (c.env.PUBLIC_ORIGIN ?? c.url.origin).replace(/\/+$/, "");
  try { await sendMail(c, to, `Your ${BRAND} code`, `Your 6-digit code for ${society} is ${code}.\nIt works once and expires in 15 minutes. Never share it.\n\nOr tap this one-tap link on the phone or laptop where you want to work:\n${origin}/desk/#e=${eid}&p=${pid}&c=${code}&t=${linkTok}\n`, [], pool); } catch (e) { await restoreCodes(c, voidedIds, codeRow.id); throw e; }
}
route("POST", "/api/auth/request", async (c) => {
  const { eventId, personId } = c.body; const eid = str(eventId, "eventId", 10, 64), pid = str(personId, "personId", 3, 40);
  await rateLimit(c, "auth-ip", c.ip, 20, 600); await rateLimit(c, "auth-person-ip", eid + pid + "|" + c.ip, 5, 600); await rateLimit(c, "auth-person-ip-h", eid + pid + "|" + c.ip, 3, 3600); await rateLimit(c, "auth-event-ip", eid + "|" + c.ip, 60, 600); if (!(await bump(c, "auth-event-all", eid, 300, 600))) console.error("townhall: heavy sign-in traffic on one event"); /* the event-wide figure is only an alert threshold */ // per client: one visitor cannot use up the requests of another
  await checkTurnstile(c, c.body.turnstile);
  if (!mailConfigured(c.env)) throw mailDown(); // same answer for every address: no account-existence oracle, nothing stored
  if (!(await mailQuotaLeft(c))) throw err(503, "mail_quota_reached", "We cannot send email right now (daily limit reached). Please try again tomorrow."); // same answer, known or not, before anything is written
  const job = async () => { // in production this runs after the answer is sent, so a known and an unknown person are answered at the same speed
    // 0.3.9: a code is mailed ONLY when the person id AND the registered email address match (the address is not public). The same work is done for every request, a mismatch costs no mail and no quota.
    const em = typeof c.body.email === "string" ? c.body.email.normalize("NFC").trim().toLowerCase() : ""; const idx = await pepperHash(c.env, "email:" + eid, em);
    const reg = await c.db.prepare("SELECT email_idx FROM private_contacts WHERE person_id=? AND event_id=?").bind(pid, eid).first<{ email_idx: string }>();
    const known = em.length > 3 && !!reg && sameSecret(idx, reg.email_idx);
    if (known) { const ct = await contactOf(c, eid, pid); const tx = await Tx.load(c, eid); await issueLogin(c, eid, pid, ct.email, (await tx.st()).created?.society.name ?? "your society"); }
  };
  if (c.wait) c.wait(job().catch((e) => console.error("townhall: sign-in mail failed: " + String((e as any)?.code ?? e).slice(0, 80)))); else await job();
  return json({ sent: true }); // same answer whether or not the person exists
});
/** Lost link? The event code plus the email the person was added with. Same answer whether or not it matches (no account oracle). */
route("POST", "/api/auth/lookup", async (c) => {
  const eid = str(c.body.eventId, "eventId", 10, 64); const em = emailOf(c.body.email);
  await rateLimit(c, "auth-ip", c.ip, 20, 600); await rateLimit(c, "auth-event-ip", eid + "|" + c.ip, 60, 600); if (!(await bump(c, "auth-event-all", eid, 300, 600))) console.error("townhall: heavy sign-in traffic on one event"); /* the event-wide figure is only an alert threshold */ await rateLimit(c, "auth-lookup", (await pepperHash(c.env, "lk", eid + em)) + "|" + c.ip, 5, 600); await rateLimit(c, "auth-lookup-h", (await pepperHash(c.env, "lk", eid + em)) + "|" + c.ip, 8, 3600);
  await checkTurnstile(c, c.body.turnstile);
  if (!mailConfigured(c.env)) throw mailDown();
  if (!(await mailQuotaLeft(c))) throw err(503, "mail_quota_reached", "We cannot send email right now (daily limit reached). Please try again tomorrow.");
  const job = async () => {
    const idx = await pepperHash(c.env, "email:" + eid, em);
    const row = await c.db.prepare("SELECT person_id FROM private_contacts WHERE event_id=? AND email_idx=? ORDER BY created_ms LIMIT 1").bind(eid, idx).first<{ person_id: string }>();
    if (row) { const tx = await Tx.load(c, eid).catch(() => null); if (tx) await issueLogin(c, eid, row.person_id, em, (await tx.st()).created?.society.name ?? "your society"); }
  };
  if (c.wait) c.wait(job().catch((e) => console.error("townhall: sign-in mail failed: " + String((e as any)?.code ?? e).slice(0, 80)))); else await job();
  return json({ sent: true });
});
route("POST", "/api/auth/verify", async (c) => {
  const eid = str(c.body.eventId, "eventId", 10, 64), pid = str(c.body.personId, "personId", 3, 40), code = typeof c.body.code === "string" ? c.body.code : "";
  await rateLimit(c, "auth-ip", c.ip, 20, 600); await rateLimit(c, "auth-event-ip", eid + "|" + c.ip, 60, 600); if (!(await bump(c, "auth-event-all", eid, 300, 600))) console.error("townhall: heavy sign-in traffic on one event"); /* the event-wide figure is only an alert threshold */
  await checkTurnstile(c, c.body.turnstile); // with the keys set this never fails open
  c.eventId = eid;
  { const pre = await Tx.load(c, eid).catch(() => null); const stp = pre ? await pre.st() : null; if (stp?.people.has(pid) && !stp.terms.has("pid:" + pid)) await requireTerms(c); } // checked BEFORE the code is used up
  const res = await guardedVerify(c, "login", eid + "|" + pid, { store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: eid, purpose: "login", subject: pid, code, nowMs: c.now }, { t1: 10, t2: 100, daily: 20, alert: async (why) => { if (why === "burned") { const c0 = await contactOf(c, eid, pid); await sendMail(c, c0.email, "Your sign-in code was locked", "Wrong codes were tried against your sign-in code, so it was locked. No action is needed unless it was you. Ask for a new code: you will be asked for your email address.\n", [], "alert"); return; } const ct = await contactOf(c, eid, pid); await sendMail(c, ct.email, "Someone is trying to sign in", "Someone is trying to sign in to your account by guessing the code. No action is needed unless it was you. To sign in yourself, ask for a new code: only a new code will work now.\n", [], "alert"); } });
  if (!res.ok) {
    if (res.lockedNow && !(await published(c, eid))) { const tx = await Tx.load(c, eid).catch(() => null); if (tx) { await tx.add("passcode_locked", { system: true }, { purpose: "login", subjectKind: "person", subject: pid }); await tx.commit(); } }
    throw err(401, "invalid_code", "That code did not work. Check it and try again, or ask for a new one.");
  }
  const tx = await Tx.load(c, eid); const st = await tx.st(); const person = st.people.get(pid);
  if (!person) throw err(401, "invalid_code", "That code did not work.");
  if (!(await published(c, eid))) { // after publication the chain accepts no sign-in entries (a person who signed in before keeps their verified and terms state)
    if (!st.terms.has("pid:" + pid)) await tx.add("terms_accepted", ENTRY_ACTOR(st, pid), await termsEntry("pid", pid));
    if (!person.verified) await tx.add("email_verified", ENTRY_ACTOR(st, pid), { pid }, (seq) => [c.db.prepare("INSERT INTO person_verifications(person_id,event_id,at_ms,log_seq) VALUES(?,?,?,?)").bind(pid, eid, c.now, seq)]);
    await tx.commit();
  }
  if (c.deviceId) await kvSet(c, "trusted:" + (await pepperHash(c.env, "trusted", eid + "|" + pid + "|" + c.deviceId)), "1"); // this device has signed in: its own code requests are served even when the hourly budget is used up
  const token = await createSession(c, { kind: "staff", eventId: eid, personId: pid, flatNo: null }, STAFF_TTL);
  return json({ token, roles: person.roles, verified: true });
});

// ------------------------------------------------------------------------------------------------ setup (options, rules, roll, points, people)
route("GET", "/api/events/:id/private", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!); const st = await tx.st();
  const me = st.people.get(pid)!;
  return json({ me: { pid, roles: me.roles, verified: me.verified }, progress: progressOf(st), model: buildReportModel(st), rules: st.rules, can: Object.fromEntries((["edit_setup", "pay", "publish_agenda", "start", "mark_attendance", "issue_voter_code", "close_event", "read_contacts"] as const).map((a) => [a, canDo(st, pid, a).ok])) });
});
route("PUT", "/api/events/:id/options", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  const want = c.body.options; if (!want || typeof want !== "object") throw err(400, "bad_options", "options is required.");
  let rs = st.rules!; const changed: Record<string, boolean> = {};
  try { for (const [k, v] of Object.entries(want)) { if (typeof v !== "boolean") throw err(400, "bad_options", "Each option must be yes or no."); rs = setOption(rs, k, v); changed[k] = v; } }
  catch (e) { if (e instanceof RuleError) throw err(e.code === "locked_by_law" ? 403 : 400, e.code, e.message); throw e; }
  const revs = new Map<string, number>();
  for (const k of Object.keys(changed)) revs.set(k, ((await c.db.prepare("SELECT MAX(rev) r FROM event_options WHERE event_id=? AND key=?").bind(tx.eid, k).first<{ r: number }>())?.r ?? 0) + 1);
  await tx.add("options_set", ENTRY_ACTOR(st, pid), { options: changed }, (seq) => Object.entries(changed).map(([k, v]) => c.db.prepare("INSERT INTO event_options(event_id,key,value,locked,locked_reason,rev,log_seq) VALUES(?,?,?,?,?,?,?)").bind(tx.eid, k, v ? 1 : 0, rs.locked[k] ? 1 : 0, rs.locked[k]?.reason ?? null, revs.get(k)!, seq)));
  await tx.commit();
  return json({ ok: true, progress: progressOf(await tx.st()) });
});
route("PUT", "/api/events/:id/rules", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "change_rules"); const st = await tx.st();
  const scope = typeof c.body.scope === "string" ? c.body.scope : "event"; const reason = publicReason(c.body.reason, 3);
  const changes = c.body.changes; if (!changes || typeof changes !== "object" || !Object.keys(changes).length) throw err(400, "bad_changes", "changes is required.");
  // audit AG: scope and every key and value are checked BEFORE anything is written, also on the refusal branch (a refused attempt is logged with these names)
  if (scope !== "event" && !st.points.has(scope)) throw err(400, "bad_scope", "That part of the event is not known.");
  try { for (const [k, v] of Object.entries(changes)) validateParam(k, v as Json); } catch (e) { if (e instanceof RuleError) throw err(400, e.code, e.message); throw e; }
  const d = canChangeRule(st, scope);
  if (!d.ok) { // O1: refused AND recorded, so the attempt is visible on the report
    for (const k of Object.keys(changes)) await tx.add("rule_change_rejected", ENTRY_ACTOR(st, pid), { scope, param: k, reason: d.code });
    await tx.commit(); throw err(403, d.code, d.message);
  }
  const olds = st.rules!.params;
  try { for (const [k, v] of Object.entries(changes)) validateParam(k, v as Json); } catch (e) { if (e instanceof RuleError) throw err(400, e.code, e.message); throw e; }
  for (const [k, v] of Object.entries(changes)) {
    const rev = ((await c.db.prepare("SELECT MAX(rev) r FROM event_rules WHERE event_id=? AND scope=? AND param=?").bind(tx.eid, scope, k).first<{ r: number }>())?.r ?? 0) + 1;
    await tx.add("rule_changed", ENTRY_ACTOR(st, pid), { scope, param: k, old: (olds[k] ?? null) as Json, new: v as Json, reason }, (seq) => [c.db.prepare("INSERT INTO event_rules(event_id,scope,param,value_json,rev,changed_by,reason,log_seq,at_ms) VALUES(?,?,?,?,?,?,?,?,?)").bind(tx.eid, scope, k, JSON.stringify(v), rev, pid, reason, seq, c.now)]);
  }
  await tx.commit(); return json({ ok: true, progress: progressOf(await tx.st()) });
});
route("PUT", "/api/events/:id/roll", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canChangeRoll(st));
  const flats = c.body.flats; if (!Array.isArray(flats) || flats.length < 1 || flats.length > 3000) throw err(400, "bad_flats", "Give 1 to 3000 flats.");
  const seen = new Set<string>(); const clean = flats.map((f: any) => {
    const flatNo = flatStr(f.flatNo, "flat number"); if (seen.has(flatNo)) throw err(400, "dup_flat", `Flat ${flatNo} is listed twice.`); seen.add(flatNo);
    return { flatNo, weight: f.weight === undefined ? 1 : int(f.weight, "weight", 1, 1_000_000_000), eligible: sbool(f.eligible, "eligible", true) };
  });
  const rev = st.rollRev + 1;
  await tx.add("roll_set", ENTRY_ACTOR(st, pid), { rev, flats: clean }, () => clean.map((f) => c.db.prepare("INSERT INTO flats(event_id,flat_no,weight,eligible,rev) VALUES(?,?,?,?,?)").bind(tx.eid, f.flatNo, f.weight, f.eligible ? 1 : 0, rev)));
  await tx.commit(); return json({ ok: true, flats: clean.length, anonymityWarning: !!st.rules?.options.weightage && !!st.rules?.options.secret_ballot });
});
// ---- the flat list as a PDF: download the Excel sheet, fill it, save it as PDF, upload that PDF. Manual entry and manual correction go through the same recorded path.
const PDF_MAX = 6_000_000;
type RollMeta = { source: "pdf" | "manual"; reason: string; op?: string; pdfSha256?: string; diff: ReturnType<typeof diffRoll> };
async function setRoll(c: Ctx, tx: Tx, st: EventState, pid: string, clean: Array<{ flatNo: string; weight: number; eligible: boolean }>, meta: RollMeta, names: SheetFlat[] = [], pdf?: { name: string; bytes: Uint8Array; sha: string }) {
  const rev = st.rollRev + 1;
  await tx.add("roll_set", ENTRY_ACTOR(st, pid), { rev, flats: clean, source: meta.source, reason: meta.reason, op: meta.op ?? "replace", pdfSha256: meta.pdfSha256 ?? null, diff: { added: meta.diff.added.length, removed: meta.diff.removed.length, changed: meta.diff.changed, addedFlats: meta.diff.added, removedFlats: meta.diff.removed } } as any,
    (seq) => [...clean.map((f) => c.db.prepare("INSERT INTO flats(event_id,flat_no,weight,eligible,rev) VALUES(?,?,?,?,?)").bind(tx.eid, f.flatNo, f.weight, f.eligible ? 1 : 0, rev)),
      ...(pdf ? [c.db.prepare("INSERT INTO roll_documents(event_id,rev,file_name,size,sha256,pdf,by_pid,at_ms,log_seq) VALUES(?,?,?,?,?,?,?,?,?)").bind(tx.eid, rev, "roll.pdf" /* audit AJ: the uploaded file name is client text and is not kept; the size and the fingerprint are */, pdf.bytes.length, pdf.sha, new Uint8Array(0) /* the PDF holds names: only its size and fingerprint are kept (the fingerprint is in the public log); the file itself is not stored, so there is nothing to erase */, pid, c.now, seq)] : [])]);
  await tx.commit();
  const have = new Set((await c.db.prepare("SELECT DISTINCT flat_no f FROM people WHERE event_id=? AND flat_no IS NOT NULL").bind(tx.eid).all<{ f: string }>()).results.map((r) => r.f)); let named = 0;
  const todo = names.filter((f) => f.name.length >= 2 && !have.has(f.flatNo)); const key = todo.length ? await eventKey(c, tx.eid) : null;
  if (todo.length) {
    const tx2 = await Tx.load(c, tx.eid); const st2 = await tx2.st();
    for (const f of todo) {
      const hid = newId("p_", 8); named++;
      const stmts = await personStmts(c, tx.eid, hid, { name: f.name, email: f.email, phone: f.mobile || undefined } as any, f.flatNo, key!);
      await tx2.add("holder_added", ENTRY_ACTOR(st2, pid), { pid: hid, flatNo: f.flatNo, maskedName: maskName(f.name), source: "roll_" + meta.source }); await tx2.commit(stmts);
    }
  }
  return { rev, named };
}
route("GET", "/api/events/:id/roll/template", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const n = Math.max(1, Math.min(3000, +(c.url.searchParams.get("flats") ?? st.roll.length) || 50));
  return new Response(buildRollTemplateXlsx({ flats: n }) as any, { status: 200, headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": 'attachment; filename="flat-list-template.xlsx"', "cache-control": "no-store" } });
});
route("POST", "/api/events/:id/roll/import", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canChangeRoll(st));
  const b64 = typeof c.body.pdfBase64 === "string" ? c.body.pdfBase64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "") : ""; if (!b64) throw err(400, "no_file", "Please choose the PDF file to upload.");
  let bytes: Uint8Array; try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)); } catch { throw err(400, "bad_file", "That file could not be read. Please choose the PDF again."); }
  if (bytes.length > PDF_MAX) throw err(413, "too_large", "The PDF is bigger than 6 MB. Save it again with fewer pages or smaller size.");
  if (String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") throw err(400, "not_pdf", "Only a PDF file is accepted. Fill the Excel sheet, then File > Save As > PDF, and upload that PDF.");
  const sha = await sha256Hex(bytes as Bytes); const res = parseRollTable(await readPdfTable(bytes));
  const clean = res.flats.map((f) => ({ flatNo: f.flatNo, weight: f.weight, eligible: f.eligible })); const diff = diffRoll(st.roll, clean);
  const preview = { fileSha256: sha, confirmCode: sha.slice(0, 8), ok: res.ok, problems: res.problems, flats: res.flats.length, eligible: res.eligibleCount, totalWeight: res.totalWeight, diff: { added: diff.added, removed: diff.removed, changed: diff.changed, same: diff.same }, rows: res.flats.slice(0, 500).map((f) => ({ flatNo: f.flatNo, name: f.name, weight: f.weight, eligible: f.eligible })), replacesExisting: st.roll.length > 0 };
  if (c.body.confirm === undefined) return json({ applied: false, ...preview, next: res.ok ? "Check the table. If it is right, send the same PDF again with confirm set to the confirmCode." : "Fix the sheet and upload the PDF again. Nothing was saved." });
  if (!res.ok) throw err(422, "sheet_has_problems", "The sheet still has problems. Nothing was saved. Fix them and upload again.");
  if (String(c.body.confirm) !== sha.slice(0, 8)) throw err(409, "confirm_mismatch", "The confirm code does not match this file. Upload the file again and check the table.");
  const reason = popt(c.body.reason, "reason", 200) ?? ""; if (reason && scanPublic(reason).length) throw err(400, "reason_has_contact", "A reason in the public record cannot hold an email address or a phone number."); if (st.roll.length && reason.length < 5) throw err(400, "reason_required", "This replaces the list you already have. Please write why (at least 5 letters).");
  const r = await setRoll(c, tx, st, pid, clean, { source: "pdf", reason: reason || "first upload", pdfSha256: sha, diff }, res.flats, { name: str(c.body.fileName ?? "flat-list.pdf", "fileName", 1, 120), bytes, sha });
  return json({ applied: true, rev: r.rev, flats: clean.length, namesAdded: r.named, pdfSha256: sha });
});
/** One flat at a time: add, change or remove. Every edit says why, and the earlier list stays in the log. */
route("POST", "/api/events/:id/roll/flat", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canChangeRoll(st));
  const op = String(c.body.op ?? ""); if (!["add", "change", "remove"].includes(op)) throw err(400, "bad_op", "op must be add, change or remove.");
  const flatNo = flatStr(c.body.flatNo, "flat number"); const reason = publicReason(c.body.reason);
  const cur = st.roll.find((f) => f.flatNo === flatNo); const next = st.roll.map((f) => ({ flatNo: f.flatNo, weight: f.weight, eligible: f.eligible }));
  if (op === "add") { if (cur) throw err(409, "dup_flat", `Flat ${flatNo} is already on the list.`); next.push({ flatNo, weight: c.body.weight === undefined ? 1 : int(c.body.weight, "weight", 1, 1_000_000_000), eligible: sbool(c.body.eligible, "eligible", true) }); }
  else if (!cur) throw err(404, "no_flat", `Flat ${flatNo} is not on the list.`);
  else if (op === "remove") next.splice(next.findIndex((f) => f.flatNo === flatNo), 1);
  else { const e = next.find((f) => f.flatNo === flatNo)!; if (c.body.weight === undefined && c.body.eligible === undefined) throw err(400, "nothing_to_change", "Say the new weight or whether the flat can vote."); if (c.body.weight !== undefined) e.weight = int(c.body.weight, "weight", 1, 1_000_000_000); if (c.body.eligible !== undefined) e.eligible = sbool(c.body.eligible, "eligible", true); }
  if (!next.length) throw err(400, "empty", "The list cannot be empty.");
  const diff = diffRoll(st.roll, next); const name = optStr(c.body.name, "name", 80);
  const r = await setRoll(c, tx, st, pid, next, { source: "manual", reason, op, diff }, op === "add" && name ? [{ flatNo, weight: 1, eligible: true, name, mobile: "", email: "", sheetRow: 0 }] : []);
  return json({ ok: true, rev: r.rev, flats: next.length, change: diff });
});
// ---- team size limits, and the Attendance Monitor's photo of the attendee (with time and place)
route("GET", "/api/events/:id/team", async (c, m) => {
  const { tx } = await staff(c, m[1]!); const st = await tx.st(); const n = roleCounts(st.people.values());
  return json({ counts: n, limits: ROLE_LIMITS, canAdd: { host: n.hostsInclOrganizer < ROLE_LIMITS.hostsInclOrganizer, attendance_officer: n.monitorsOnly < ROLE_LIMITS.monitorsOnly },
    note: "At most 1 Organizer and 5 Hosts (the Organizer counts as one). At most 10 Attendance Monitors besides them; the Organizer and Hosts may also act as monitors, so up to 15 monitors in all." });
});
const PHOTO_MAX = 400_000;
route("POST", "/api/events/:id/attendance/photo", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st();
  if (!st.rules?.options.attendance_photo) throw err(403, "evidence_off", "Photos are switched off for this event. Ask the Organizer to tick \"Photo of the attendee\".");
  const flatNo = flatStr(c.body.flatNo, "flatNo"); if (!st.roll.some((f) => f.flatNo === flatNo)) throw err(400, "no_flat", "That flat is not on the voting list.");
  if (c.body.consent !== true) throw err(400, "consent_needed", "Ask the person first. Tick \"The person agreed to the photo\" before taking it.");
  const raw = typeof c.body.photoBase64 === "string" ? c.body.photoBase64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "") : ""; if (!raw) throw err(400, "no_photo", "Please take the photo.");
  let bytes: Uint8Array; try { bytes = Uint8Array.from(atob(raw), (ch) => ch.charCodeAt(0)); } catch { throw err(400, "bad_photo", "The photo could not be read. Please take it again."); }
  if (bytes.length > PHOTO_MAX) throw err(413, "photo_too_big", "The photo is too big. Take it again at a lower size (under 400 KB).");
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? "image/jpeg" : bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? "image/png" : "";
  if (!mime) throw err(400, "not_a_photo", "Only a JPEG or PNG photo is accepted.");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const g = c.body.geo && typeof c.body.geo === "object" ? { lat: num(c.body.geo.lat), lon: num(c.body.geo.lon), accuracyM: num(c.body.geo.accuracyM) } : null;
  const client = g && g.lat !== null && g.lon !== null ? { lat: g.lat, lon: g.lon, accuracyM: g.accuracyM ?? undefined } : null;
  const nl = num(Number(((c.req as any).cf)?.latitude)), nn = num(Number(((c.req as any).cf)?.longitude)); const net = nl !== null && nn !== null ? { lat: nl, lon: nn } : null;
  const capturedMs = num(c.body.capturedAtMs); const flags = geoFlags(client, net, capturedMs, c.now);
  const sha = await sha256Hex(bytes as Bytes); const ct = await aesEncrypt((await subjectKey(c, tx.eid, "f:" + flatNo, true))!, JSON.stringify({ v: 2, p: raw, g: { lat: client?.lat ?? null, lon: client?.lon ?? null, accuracyM: client?.accuracyM ?? null, netLat: net?.lat ?? null, netLon: net?.lon ?? null } }), tx.eid + "|photo|" + sha); /* audit AK: the place goes inside the encrypted blob, so shredding the key erases it too; the plain columns stay empty */
  const checks = c.body.checks && typeof c.body.checks === "object" ? Object.fromEntries(Object.entries(c.body.checks).filter(([k, v]) => typeof v === "boolean" && ATTENDANCE_CHECKS.some((x) => x.id === k)).slice(0, 12)) : null;
  await tx.add("evidence_filed", ENTRY_ACTOR(st, pid), { flatNo, kind: "photo", sha256: sha, size: bytes.length, capturedMs, hasLocation: !!client, flags, by: pid } as any, (seq) => [
    c.db.prepare("INSERT INTO attendance_evidence(event_id,flat_no,kind,mime,sha256,size,ct,captured_ms,server_ms,lat,lon,accuracy_m,geo_error,net_lat,net_lon,flags,consent,checks_json,by_pid,log_seq) VALUES(?,?,'photo',?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)")
      .bind(tx.eid, flatNo, mime, sha, bytes.length, ct, capturedMs, c.now, null, null, null, geoCode(c.body.geoError), null, null, flags.join(","), checks ? JSON.stringify(checks) : null, pid, seq)]);
  await tx.commit(); return json({ ok: true, sha256: sha, flags, hasLocation: !!client, message: flags.includes("ok") ? "Photo saved with time and place." : "Photo saved. Please look at the notes: " + flags.join(", ") }, 201);
});
/** audit AK: opens the encrypted photo record. Version 2 holds the photo and the place together; an older record is just the photo. null once the key is shredded. */
async function openPhotoCt(c: Ctx, eid: string, flatNo: string, sha: string, ct: string): Promise<{ p: string; g: { lat: number | null; lon: number | null; accuracyM: number | null; netLat: number | null; netLon: number | null } | null } | null> {
  try { const fk = await subjectKey(c, eid, "f:" + flatNo, false); const txt = await aesDecrypt(fk ?? (await eventKey(c, eid)), ct, eid + "|photo|" + sha); if (txt.startsWith("{")) { const o = JSON.parse(txt); return { p: String(o.p ?? ""), g: o.g ?? null }; } return { p: txt, g: null }; } catch { return null; }
}
route("GET", "/api/events/:id/attendance/photos/:evid", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "read_contacts");
  const r = await c.db.prepare("SELECT flat_no, mime, sha256, ct FROM attendance_evidence WHERE id=? AND event_id=?").bind(+m[2]!, tx.eid).first<{ flat_no: string; mime: string; sha256: string; ct: string }>(); if (!r) throw err(404, "no_photo", "No such photo.");
  const opened = await openPhotoCt(c, tx.eid, r.flat_no, r.sha256, r.ct); if (!opened) throw err(410, "data_erased", "The private details of this event have been erased."); const b64 = opened.p; const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  return new Response(bin as any, { status: 200, headers: { "content-type": r.mime, "cache-control": "no-store", "x-content-sha256": r.sha256 } });
});
// ---- ending, stopping, cancelling, postponing: tick-boxes, an "are you sure", a 4-digit number typed by hand, and (for later postponements) a payment anyone can make
const INTENT_TTL = 10 * 60_000;
type Intent = { eid: string; pid: string; action: "complete" | "stop" | "cancel" | "postpone"; reasonCodes: string[]; reason: string; newSchedule?: Schedule; codeHash: string; tries: number; exp: number; paymentId?: string; done?: boolean };
const kvGet = async (c: Ctx, k: string) => (await c.db.prepare("SELECT v FROM kv_state WHERE k=?").bind(k).first<{ v: string }>())?.v ?? null;
const kvSet = (c: Ctx, k: string, v: string) => c.db.prepare("INSERT INTO kv_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();
const cleanReasons = (b: any) => {
  const codes = Array.isArray(b.reasonCodes) ? [...new Set((b.reasonCodes as unknown[]).filter((x): x is string => typeof x === "string"))] : [];
  if (codes.some((x) => !REASON_IDS.has(x))) throw err(400, "bad_reason", "One of the reasons ticked is not known."); const reason = optStr(b.reason, "reason", 200) ?? ""; if (reason && scanPublic(reason).length) throw err(400, "reason_has_contact", "A reason in the public record cannot hold an email address or a phone number.");
  return { codes, reason };
};
route("GET", "/api/events/:id/end-options", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!); const st = await tx.st(); const me = (a: Parameters<typeof canDo>[2]) => canDo(st, pid, a).ok;
  const everOpened = [...st.points.values()].some((p) => p.state !== "pending");
  const quote = postponeQuote(st.created!.kind, st.created!.country, st.created!.schedule.start.atMs, c.now, st.postponements.filter((x) => x.phase === "after_start").length);
  return json({
    status: st.status, outcome: st.outcome, reasons: REASON_CODES,
    choices: [
      { id: "complete", outcome: "completed", label: "Completed", allowed: st.status === "live" && me("close_event") },
      { id: "stop", outcome: "stopped", label: "Stopped in between", allowed: (st.status === "live" || st.status === "postponed") && me("end_event") },
      { id: "postpone", outcome: "postponed", label: "Postponed (give a new date, time and place)", allowed: me("postpone") && st.status !== "closed", quote },
      { id: "cancel", outcome: "cancelled", label: "Cancelled", allowed: me("end_event") && !everOpened && st.status !== "closed" },
    ].map((x) => ({ ...x, plain: OUTCOMES.find((o) => o.id === x.outcome)!.plain, whyNot: x.allowed ? null : st.status === "closed" ? "This event is already closed." : x.id === "cancel" && everOpened ? "Voting has already begun, so choose Stopped in between." : (x.id === "complete" || x.id === "stop") && st.status !== "live" ? "The meeting has not started yet. Choose Cancelled or Postponed." : "Only the Organizer or a Host can do this." })),
    note: "Choose one, tick the reasons, press Yes on the question, then type the 4-digit number shown on the screen.",
  });
});
route("POST", "/api/events/:id/intent", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!); const st = await tx.st(); await rateLimit(c, "intent", pid, 20, 600);
  const action = String(c.body.action ?? "") as Intent["action"]; if (!["complete", "stop", "cancel", "postpone"].includes(action)) throw err(400, "bad_action", "Choose complete, stop, cancel or postpone.");
  const need = action === "postpone" ? "postpone" : action === "complete" ? "close_event" : "end_event"; const d = canDo(st, pid, need); if (!d.ok) throw err(403, d.code, d.message);
  if (st.status === "closed") throw err(409, "already_over", "This event is already over.");
  if (action === "complete" && st.status !== "live") throw err(409, "not_live", "Only a meeting that is running can be completed.");
  if (action === "stop" && !(st.status === "live" || st.status === "postponed")) throw err(409, "not_started", "It has not started. Choose Cancelled or Postponed instead.");
  if (action === "cancel" && [...st.points.values()].some((p) => p.state !== "pending")) throw err(409, "has_votes", "Voting has already begun, so choose Stopped in between. Votes already cast stay on record.");
  const { codes, reason } = cleanReasons(c.body); if (action !== "complete" && !codes.length && !reason) throw err(400, "reason_needed", "Tick at least one reason, or write one.");
  let newSchedule: Schedule | undefined; let quote: ReturnType<typeof postponeQuote> | null = null;
  if (action === "postpone") {
    newSchedule = cleanSchedule(c.body.newSchedule); const why = validateSchedule(newSchedule); if (why) throw err(400, "bad_schedule", why);
    if (newSchedule.start.atMs <= c.now) throw err(400, "past_date", "The new date and time must be in the future.");
    quote = postponeQuote(st.created!.kind, st.created!.country, st.created!.schedule.start.atMs, c.now, st.postponements.filter((x) => x.phase === "after_start").length);
  }
  const id = newId("in_", 8); const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000));
  const intent: Intent = { eid: tx.eid, pid, action, reasonCodes: codes, reason, newSchedule, codeHash: await pepperHash(c.env, "intent", id + ":" + code), tries: 0, exp: c.now + INTENT_TTL };
  await kvSet(c, "intent:" + id, JSON.stringify(intent));
  const verb = { complete: "mark this as COMPLETED", stop: "STOP it in between", cancel: "CANCEL it", postpone: "POSTPONE it" }[action];
  return json({ intentId: id, areYouSure: `Are you sure you want to ${verb}? This is recorded on the public page and cannot be undone.`, confirmCode: code, enterThisNumber: "Type the 4-digit number below to confirm.", expiresMs: intent.exp, fee: quote ? { feeMinor: quote.feeMinor, currency: quote.currency, free: quote.free, why: quote.why } : null }, 201);
});
async function applyPostpone(c: Ctx, eid: string, it: Intent, paymentId: string | null, actorSystem: boolean) {
  const tx = await Tx.load(c, eid); const st = await tx.st(); const actor: Actor = actorSystem ? { system: true } : ENTRY_ACTOR(st, it.pid);
  const q = postponeQuote(st.created!.kind, st.created!.country, st.created!.schedule.start.atMs, c.now, st.postponements.filter((x) => x.phase === "after_start").length);
  const wasLive = st.status === "live"; const nextRev = st.scheduleChanges.length + 2;
  await tx.add("event_postponed", actor, { phase: q.phase, feeMinor: q.feeMinor, paymentId: q.feeMinor ? paymentId : null, reasonCodes: it.reasonCodes, reason: it.reason, newSchedule: it.newSchedule as any, by: it.pid, sitting: st.sitting } as any, (seq) => [
    ...(wasLive ? [statusStmt(c, eid, "postponed", seq)] : []),
    c.db.prepare("INSERT INTO event_rules(event_id,scope,param,value_json,rev,changed_by,reason,log_seq,at_ms) VALUES(?,?,?,?,?,?,?,?,?)").bind(eid, "event", "schedule", JSON.stringify(it.newSchedule), nextRev, it.pid, "postponed: " + (it.reason || it.reasonCodes.join(", ")), seq, c.now)]);
  await tx.commit();
}
route("POST", "/api/events/:id/confirm", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!); await rateLimit(c, "confirm", pid, 30, 600);
  const id = str(c.body.intentId, "intentId", 4, 40); const raw = await kvGet(c, "intent:" + id); if (!raw) throw err(404, "no_intent", "That request has expired. Start again.");
  const it = JSON.parse(raw) as Intent; if (it.eid !== tx.eid || it.pid !== pid) throw err(403, "not_yours", "That request was made by someone else.");
  if (it.done) throw err(409, "already_done", "That was already done."); if (c.now > it.exp) throw err(410, "expired", "That request has expired. Start again.");
  await c.db.prepare("INSERT INTO kv_state(k,v) VALUES(?,'1') ON CONFLICT(k) DO UPDATE SET v=CAST(v AS INTEGER)+1").bind("itries:" + id).run(); const tn = Number((await kvGet(c, "itries:" + id)) ?? "0"); // counted in the database, so parallel guesses cannot all read the same count
  if (it.tries >= 5 || tn > 5) throw err(429, "too_many_tries", "Too many wrong numbers. Start again.");
  const code = str(c.body.code, "code", 4, 4);
  if ((await pepperHash(c.env, "intent", id + ":" + code)) !== it.codeHash) { it.tries++; await kvSet(c, "intent:" + id, JSON.stringify(it)); throw err(400, "wrong_code", `That number is not right. ${5 - it.tries} tries left.`); }
  const st = await tx.st(); const need = it.action === "postpone" ? "postpone" : it.action === "complete" ? "close_event" : "end_event"; const d = canDo(st, pid, need); if (!d.ok) throw err(403, d.code, d.message);
  if (it.action === "postpone") {
    const q = postponeQuote(st.created!.kind, st.created!.country, st.created!.schedule.start.atMs, c.now, st.postponements.filter((x) => x.phase === "after_start").length);
    if (q.feeMinor > 0) {
      let payId = it.paymentId; const paid = payId && (await tx.st()).payments.some((p) => p.paymentId === payId && p.state === "paid");
      if (!paid) {
        if (!payId) { payId = (await createPayment(c, tx, st, pid, "reschedule", q.feeMinor, q.currency)).paymentId; it.paymentId = payId; await kvSet(c, "intentpay:" + payId, id); await kvSet(c, "intent:" + id, JSON.stringify(it)); }
        return json({ awaitingPayment: true, feeMinor: q.feeMinor, currency: q.currency, why: q.why, payPath: await payPathFor(c, payId), message: "Postponing again costs half the price. Share the payment link; the new date takes effect as soon as it is paid." }, 202);
      }
    }
    it.done = true; await kvSet(c, "intent:" + id, JSON.stringify(it)); await applyPostpone(c, tx.eid, it, it.paymentId ?? null, false);
    return json({ ok: true, outcome: "postponed", newStart: it.newSchedule!.start.atMs, feeMinor: q.feeMinor });
  }
  const r = await closeAndPublish(c, tx, pid, { outcome: it.action === "complete" ? "completed" : it.action === "stop" ? "stopped" : "cancelled", reasonCodes: it.reasonCodes, reason: it.reason });
  it.done = true; await kvSet(c, "intent:" + id, JSON.stringify(it)); // marked done only AFTER the close worked: a failed close does not use up the request
  return json({ ok: true, outcome: it.action === "complete" ? "completed" : it.action === "stop" ? "stopped" : "cancelled", report: `/api/r/${tx.eid}`, pdf: `/api/r/${tx.eid}/pdf`, fileSha256: r.fileSha256, headSeq: r.headSeq });
});

// ---- payment links: the Organizer or a Host creates one, anyone can pay it (no sign-in), like the Corporate Tambola payment link
async function createPayment(c: Ctx, tx: Tx, st: EventState, pid: string, purpose: "event" | "reschedule", amountMinor: number, currency: string) {
  const paymentId = newId("pay_", 8); const mode = c.env.TEST_MODE === "1" ? "test" : "live";
  const o = await centralOrder(c, { paymentId, kind: st.created!.kind, purpose, amountMinor, currency, eventId: tx.eid, label: `${st.created!.kind}: ${st.created!.title}`, userRef: pid });
  await tx.add("payment_state", ENTRY_ACTOR(st, pid), { paymentId, state: "created", amountMinor, currency, mode, purpose, txnId: o.txnId, orderId: o.orderId } as any, (seq) => [c.db.prepare("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms,txn_id) VALUES(?,?,'created',?,?,?,?,?,?,?,?)").bind(paymentId, tx.eid, mode, o.orderId, amountMinor, currency, purpose, seq, c.now, o.txnId)]);
  await tx.commit(); return { paymentId, orderId: o.orderId, keyId: o.keyId, txnId: o.txnId };
}
const payTokenFor = async (c: Ctx, paymentId: string) => paymentId + "." + (await pepperHash(c.env, "paylink", paymentId)).slice(0, 20);
const payPathFor = async (c: Ctx, paymentId: string) => "/pay/" + (await payTokenFor(c, paymentId));
async function payByToken(c: Ctx, token: string, allowClosed = false) {
  const [paymentId, mac] = token.split("."); if (!paymentId || !mac || !paySame(mac, (await pepperHash(c.env, "paylink", paymentId)).slice(0, 20))) throw err(404, "no_link", "This payment link is not valid.");
  const row = await c.db.prepare("SELECT event_id, order_id FROM payments WHERE payment_id=? AND state='created'").bind(paymentId).first<{ event_id: string; order_id: string | null }>(); if (!row) throw err(404, "no_link", "This payment link is not valid.");
  { const es = await c.db.prepare("SELECT status FROM event_status WHERE event_id=? ORDER BY id DESC LIMIT 1").bind(row.event_id).first<{ status: string }>(); if (!allowClosed && es && ["closed", "cancelled", "suspended"].includes(es.status)) throw err(409, "event_closed", "This event is closed, so this payment can no longer be taken."); } // 0.3.9: no NEW checkout on a closed event; the reply of a checkout that already happened is still recorded (held)
  const tx = await Tx.load(c, row.event_id); const st = await tx.st(); const pay = st.payments.find((p) => p.paymentId === paymentId && p.state === "created"); if (!pay) throw err(404, "no_link", "This payment link is not valid.");
  return { paymentId, eventId: row.event_id, orderId: row.order_id, st, pay, paid: st.payments.some((p) => p.paymentId === paymentId && p.state === "paid") };
}
route("POST", "/api/events/:id/pay-link", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  if (st.paid) throw err(409, "already_paid", "This event is already paid.");
  const existing = st.payments.find((p) => p.state === "created" && p.purpose === "event" && !st.payments.some((q) => q.paymentId === p.paymentId && q.state === "paid"));
  let paymentId = existing?.paymentId; const price = priceFor(st.created!.kind, st.created!.country);
  if (!paymentId) paymentId = (await createPayment(c, tx, st, pid, "event", price.amountMinor, price.currency)).paymentId;
  return json({ paymentId, payPath: await payPathFor(c, paymentId), amountMinor: price.amountMinor, currency: price.currency, price: formatPrice(price), note: "Send this link to anyone. They can pay without signing in." }, 201);
});
route("GET", "/api/pay/link/:token", async (c, m) => {
  const p = await payByToken(c, m[1]!); const cr = p.st.created!;
  return json({ event: { title: cr.title, society: cr.society.name, kind: cr.kind }, purpose: p.pay.purpose, amountMinor: p.pay.amountMinor, currency: p.pay.currency, paid: p.paid, orderId: p.orderId, mode: c.env.TEST_MODE === "1" ? "test" : "live", keyId: null, txnId: (await c.db.prepare("SELECT txn_id FROM payments WHERE payment_id=? AND state='created'").bind(p.paymentId).first<{ txn_id: string | null }>())?.txn_id ?? null, checkoutOrigin: centralConfigured(c.env) ? (c.env.PAY_SERVICE_URL ?? "https://itservices-rajat-agarwal.pages.dev").replace(/\/+$/, "") : null,
    note: p.pay.purpose === "reschedule" ? "This is the charge for postponing the meeting again. It is half the event price." : "This pays for the meeting or election. Anyone may pay." });
});
route("POST", "/api/pay/link/:token/payer", async (c, m) => {
  const p = await payByToken(c, m[1]!); await rateLimit(c, "paylink", p.paymentId, 20, 600);
  const who = { name: str(c.body.name, "name", 2, 80), email: emailOf(c.body.email), at: c.now };
  await kvSet(c, "payer:" + p.paymentId, await aesEncrypt(await eventKey(c, p.eventId), JSON.stringify(who), p.eventId + "|payer|" + p.paymentId)); return json({ ok: true });
});
route("POST", "/api/pay/link/:token/test-pay", async (c, m) => {
  if (c.env.TEST_MODE !== "1") throw err(404, "not_found", "Not found."); const p = await payByToken(c, m[1]!);
  c.eventId = p.eventId; await markPaid(c, p.eventId, p.paymentId, "pay-link"); return json({ ok: true });
});
// ---- the society's own rules: say where its bye-laws differ from the law pack, and add any rule the pack has no field for
route("POST", "/api/events/:id/options/override", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const key = str(c.body.key, "key", 2, 60);
  if (typeof c.body.value !== "boolean") throw err(400, "bad_value", "value must be yes or no."); const declaration = pstr(c.body.declaration, "declaration", 10, 400);
  const lock = st.rules && Object.prototype.hasOwnProperty.call(st.rules.locked, key) ? st.rules.locked[key] : undefined; if (!lock) throw err(409, "not_locked", "The law pack does not lock that option, so you can change it normally.");
  if (st.status === "live" || [...st.points.values()].some((x) => x.state !== "pending")) throw err(403, "frozen", "This cannot change once the event has started.");
  await tx.add("option_overridden", ENTRY_ACTOR(st, pid), { key, value: c.body.value, declaration, lawReason: lock.reason } as any, (seq) => [c.db.prepare("INSERT INTO event_options(event_id,key,value,locked,locked_reason,rev,log_seq) VALUES(?,?,?,0,NULL,?,?)").bind(tx.eid, key, c.body.value ? 1 : 0, 1000 + st.overrides.length, seq)]);
  await tx.commit(); return json({ ok: true, shownOnReport: true, message: "Recorded. The report will show what the law pack said and your declaration." });
});
route("POST", "/api/events/:id/custom-rules", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const title = pstr(c.body.title, "title", 2, 80);
  if (st.status === "live" || [...st.points.values()].some((x) => x.state !== "pending")) throw err(403, "frozen", "This cannot change once the event has started.");
  const remove = c.body.remove === true; const kind = String(c.body.kind ?? "text"); if (!["text", "number", "yes_no"].includes(kind)) throw err(400, "bad_kind", "kind must be text, number or yes_no.");
  if (!remove) { if (st.customRules.size >= 60 && !st.customRules.has(title)) throw err(400, "too_many", "That is enough extra rules (60)."); }
  const value = remove ? null : kind === "number" ? (Number.isFinite(Number(c.body.value)) && c.body.value !== "" && c.body.value !== null ? Number(c.body.value) : (() => { throw err(400, "bad_value", "Give a number."); })()) : kind === "yes_no" ? (typeof c.body.value === "boolean" ? c.body.value : (() => { throw err(400, "bad_value", "Give yes or no."); })()) : pstr(c.body.value, "value", 1, 1000);
  await tx.add("custom_rule_set", ENTRY_ACTOR(st, pid), { title, kind, value, note: popt(c.body.note, "note", 300) ?? "" } as any); await tx.commit();
  return json({ ok: true, count: (await tx.st()).customRules.size });
});
// ---- committee, returning officers, government officers, observers ... (all optional, all typed by the Organizer; attendance is marked; signature lines are printed)
route("GET", "/api/officials/groups", async () => json({ groups: OFFICIAL_GROUPS, note: "All optional. Write the name, designation and authority yourself; the same group can be used many times." }));
route("POST", "/api/events/:id/officials", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  if (st.status === "live" || st.status === "closed") throw err(403, "frozen", "The list of officials is published before the start and cannot change after it.");
  const remove = c.body.remove === true; const given = typeof c.body.id === "string" ? c.body.id : "";
  if (remove) { if (!st.officials.has(given)) throw err(404, "no_official", "No such entry."); await tx.add("official_removed", ENTRY_ACTOR(st, pid), { id: given } as any); await tx.commit(); return json({ ok: true, count: (await tx.st()).officials.size }); }
  const group = String(c.body.group ?? ""); if (!OFFICIAL_GROUP_IDS.has(group)) throw err(400, "bad_group", "Choose one of the groups, or Other and write the title yourself.");
  if (given && !st.officials.has(given)) throw err(404, "no_official", "No such entry."); if (!given && st.officials.size >= 60) throw err(400, "too_many", "That is enough entries (60).");
  const id = given || newId("of_", 6);
  // DEC-P06-001: the Organizer's edit form shows masked names. If the form sends back the masked form unchanged, keep the real name.
  const typedName = pstr(c.body.name, "name", 2, 120); const prevName = given ? st.officials.get(given)?.name : undefined;
  const entry = { id, group, groupLabel: popt(c.body.groupLabel, "groupLabel", 100) ?? "", name: prevName && typedName === maskName(prevName) ? prevName : typedName,designation: popt(c.body.designation, "designation", 160) ?? "", authority: popt(c.body.authority, "authority", 200) ?? "", note: popt(c.body.note, "note", 300) ?? "" };
  await tx.add("official_set", ENTRY_ACTOR(st, pid), entry as any); await tx.commit(); return json({ ok: true, id, count: (await tx.st()).officials.size }, given ? 200 : 201);
});
// DEC-P06-002 (step 1): staff-only read of the full officials list, free-text fields included. Public reads never show these fields once hiding is switched on.
route("GET", "/api/events/:id/officials/full", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  return json({ officials: [...st.officials.values()].sort((a, b) => a.seq - b.seq).map((o) => ({ id: o.id, group: o.group, groupLabel: o.groupLabel, name: o.name, designation: o.designation, authority: o.authority, note: o.note })) });
});
route("POST", "/api/events/:id/officials/:oid/attendance", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st(); if (!st.officials.has(m[2]!)) throw err(404, "no_official", "No such entry.");
  const mode = c.body.mode === "online" ? "online" : "physical"; const present = sbool(c.body.present, "present", true);
  await tx.add("official_attendance", ENTRY_ACTOR(st, pid), { id: m[2]!, present, mode } as any); await tx.commit(); return json({ ok: true, present });
});
/** "Make a new meeting or election from this old one": the Organizer or a Host of the old event gets a new event with the same society, rules, options, own rules, officials, agenda,
 *  flat list and (optionally) the private names and contacts. They give the new date, place and title and tick the terms again; the new Organizer then confirms by the usual emailed code. */
route("POST", "/api/events/:id/recreate", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const me = await contactOf(c, tx.eid, pid);
  const b = c.body; if (!b.schedule && !b.scheduledMs) throw err(400, "need_date", "Give the new date, time and place.");
  const kind = b.kind === "election" || b.kind === "meeting" ? b.kind : st.created!.kind;
  const sub = new Request(new URL("/api/events", c.url).toString(), { method: "POST", headers: new Headers({ "content-type": "application/json", authorization: c.req.headers.get("authorization") ?? "", "cf-connecting-ip": c.ip, "user-agent": c.req.headers.get("user-agent") ?? "", ...(c.deviceId ? { "x-device-id": c.deviceId } : {}) }),
    body: JSON.stringify({ kind, eventType: b.eventType ?? st.created!.eventType, title: b.title ?? st.created!.title, venue: b.venue ?? st.created!.schedule.start.place, schedule: b.schedule, scheduledMs: b.scheduledMs, cloneFrom: tx.eid, privateRoll: sbool(b.privateRoll, "privateRoll", false), organizer: { name: me.name, email: me.email, phone: me.phone }, turnstile: b.turnstile, acceptTerms: b.acceptTerms, termsVersion: b.termsVersion, useRecommended: false }) });
  const res = await handle(sub, c.env, c.now); const body: any = await res.clone().json().catch(() => ({}));
  return json({ ...body, copied: "society, rules, options, the society's own rules, officials, agenda, flat list" + (sbool(b.privateRoll, "privateRoll", false) ? " and the private names and contacts" : ""), notCopied: "votes, attendance, codes, payments, photos, dates, the team (appoint them again)", next: "The new Organizer confirms with the code emailed to them." }, res.status);
});
// ---- privacy rights (DPDP Act 2023 / GDPR): see what is held about you, ask for a correction, withdraw, erase ONE person, complain. Every step is logged.
const SUBJECT_TYPES = ["access", "correct", "erase", "withdraw", "grievance"];
async function subjectExport(c: Ctx, tx: Tx, st: EventState, pid: string) {
  const person = st.people.get(pid) ?? { roles: [] as string[], label: null, verified: false, appointedBy: {} }; if (!(await c.db.prepare("SELECT 1 x FROM people WHERE id=? AND event_id=?").bind(pid, tx.eid).first())) throw err(404, "no_person", "No such person.");
  let contact: Contact | null = null; try { contact = await contactOf(c, tx.eid, pid); } catch (e) { if (!(e instanceof ApiError && e.status === 410)) throw e; }
  const mine = st.attendanceLog.filter((a) => a.by === pid).length;
  const reqs = (await c.db.prepare("SELECT id, type, channel, at_ms FROM privacy_requests WHERE event_id=? AND subject_ref=? ORDER BY at_ms").bind(tx.eid, "p:" + pid).all<any>()).results;
  return { person: { id: pid, roles: person.roles, label: person.label, emailVerified: person.verified, flatNo: (await c.db.prepare("SELECT flat_no f FROM people WHERE id=?").bind(pid).first<{ f: string | null }>())?.f ?? null },
    stored: contact ? { name: contact.name, email: contact.email, phone: contact.phone } : "erased", appointedBy: person.appointedBy, attendanceMarkedByThem: mine, termsAccepted: st.terms.has("pid:" + pid),
    requests: reqs, why: "Your contact details are kept only to run this meeting or election, to email you a sign-in code and the report. They are never shown in full to anyone but the Organizer and Hosts.", rights: "You may ask for a correction, withdraw consent, ask for erasure, or complain, through the privacy request route." };
}
route("GET", "/api/me/data", async (c) => {
  const s = await requireSession(c, "staff"); const tx = await Tx.load(c, s.eventId!); const st = await tx.st();
  await tx.add("subject_access", ENTRY_ACTOR(st, s.personId!), { by: s.personId!, self: true } as any); await tx.commit(); return json(await subjectExport(c, tx, st, s.personId!));
});
/** audit AE: a reason taken from the address line goes into the public log, so it is capped at 200 characters and refused if it holds an email address or a phone number. */
const publicReason = (v: unknown, min = 5, max = 200): string => { const r = str(v, "reason", min, max); if (scanPublic(r).length) throw err(400, "reason_has_contact", "A reason in the public record cannot hold an email address or a phone number."); return r; };
route("GET", "/api/events/:id/privacy/export/:pid", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st(); const reason = publicReason(c.url.searchParams.get("reason")); if (!st.people.has(m[2]!)) throw err(404, "no_person", "No such person.");
  await tx.add("subject_access", ENTRY_ACTOR(st, pid), { by: pid, subject: m[2]!, reason } as any); await tx.commit(); return json(await subjectExport(c, tx, st, m[2]!));
});
/** A signed-in person (staff or voter) files a request about their own data; or anyone files one through the public form with an email the Organizer can reply to. */
async function fileRequest(c: Ctx, eid: string, channel: string, subjectRef: string | null, type: string, detail: Record<string, unknown>) {
  if (!SUBJECT_TYPES.includes(type)) throw err(400, "bad_type", "type must be access, correct, erase, withdraw or grievance.");
  const tx = await Tx.load(c, eid); const st = await tx.st(); const id = newId("pr_", 8);
  const ct = await aesEncrypt(await eventKey(c, eid), JSON.stringify(detail), eid + "|privacy|" + id);
  await tx.add("privacy_request", { system: true }, { requestId: id, type, channel } as any, (seq) => [c.db.prepare("INSERT INTO privacy_requests(id,event_id,type,channel,subject_ref,ct,at_ms,log_seq) VALUES(?,?,?,?,?,?,?,?)").bind(id, eid, type, channel, subjectRef, ct, c.now, seq)]);
  await tx.commit(); return id;
}
route("POST", "/api/privacy/request", async (c) => {
  const bearer = /^Bearer ([0-9a-f]{64})$/.exec(c.req.headers.get("authorization") ?? ""); if (!bearer) throw err(401, "not_signed_in", "Please sign in, or use the public form of the event.");
  const row = await c.db.prepare("SELECT kind, event_id, person_id, flat_no FROM sessions WHERE token_hash=? AND expires_ms>?").bind(await pepperHash(c.env, "session", bearer[1]!), c.now).first<any>(); if (!row) throw err(401, "not_signed_in", "Please sign in again.");
  const gm2 = c.env.GRIEVANCE_EMAIL ? " Write to the Grievance Officer: " + c.env.GRIEVANCE_EMAIL + "." : " Write to the Grievance Officer (the address is on the privacy page)."; const gx = { grievanceEmail: c.env.GRIEVANCE_EMAIL ?? null };
  try { await rateLimit(c, "privacy", row.event_id, 30, 3600); } catch (e) { if (e instanceof ApiError && e.status === 429) throw err(429, "rate_limited", "Too many privacy requests were sent for this event just now, so yours was NOT filed." + gm2, gx); throw e; } c.eventId = row.event_id;
  const ref = row.kind === "staff" ? "p:" + row.person_id : "f:" + row.flat_no; const id = await fileRequest(c, row.event_id, row.kind, ref, String(c.body.type ?? ""), { note: optStr(c.body.note, "note", 1000) ?? "" }).catch((e) => { if (e instanceof ApiError && e.status === 410) throw err(410, "data_erased", "The private details of this event have been erased, so this request cannot be filed here." + gm2, gx); throw e; });
  return json({ requestId: id, message: "Received. The Organizer will answer; the date of your request is on record." }, 201);
});
route("POST", "/api/events/:id/privacy/contact", async (c, m) => {
  try { await rateLimit(c, "privacy-pub", c.ip, 5, 3600); } catch (e) { if (e instanceof ApiError && e.status === 429) throw err(429, "rate_limited", "Too many privacy requests from this address just now, so yours was NOT filed." + (c.env.GRIEVANCE_EMAIL ? " Write to the Grievance Officer: " + c.env.GRIEVANCE_EMAIL + "." : " Write to the Grievance Officer (the address is on the privacy page)."), { grievanceEmail: c.env.GRIEVANCE_EMAIL ?? null }); throw e; }
  await checkTurnstile(c, c.body.turnstile); c.eventId = m[1]!;
  const detail = { name: str(c.body.name, "name", 2, 80), email: emailOf(c.body.email), note: str(c.body.note, "note", 3, 1000) };
  // 0.3.9: the public log cannot be filled by anonymous forms: a daily cap per event and one for the whole service; over the cap the answer stays the same and nothing is filed (a late request goes to the grievance email)
  const gm = c.env.GRIEVANCE_EMAIL ? " Write to the Grievance Officer: " + c.env.GRIEVANCE_EMAIL + "." : " Write to the Grievance Officer (the address is on the privacy page).";
  if (!(await bump(c, "privacy-event", m[1]!, 30, 86400)) || !(await bump(c, "privacy-all", "all", 500, 86400))) throw err(429, "rate_limited", "Too many privacy requests were sent for this event today, so yours was NOT filed here." + gm, { grievanceEmail: c.env.GRIEVANCE_EMAIL ?? null }); // never "received" for a request that was not filed
  const id = await fileRequest(c, m[1]!, "public_form", null, String(c.body.type ?? ""), detail).catch((e) => { if (e instanceof ApiError && e.status === 410) throw err(410, "data_erased", "The private details of this event have been erased, so this form cannot take your request." + gm, { grievanceEmail: c.env.GRIEVANCE_EMAIL ?? null }); throw e; }); return json({ requestId: id, message: "Received. The Organizer will reply to the email you gave." }, 201);
});
route("GET", "/api/events/:id/privacy/requests", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st(); const key = await eventKey(c, tx.eid);
  const rows = (await c.db.prepare("SELECT r.id, r.type, r.channel, r.subject_ref, r.ct, r.at_ms, (SELECT action FROM privacy_resolutions x WHERE x.request_id=r.id ORDER BY x.id DESC LIMIT 1) status FROM privacy_requests r WHERE r.event_id=? ORDER BY r.at_ms").bind(tx.eid).all<any>()).results;
  const out = []; for (const r of rows) out.push({ id: r.id, type: r.type, channel: r.channel, subject: r.subject_ref, atMs: r.at_ms, status: r.status ?? "open", ...(await (async () => { try { return JSON.parse(await aesDecrypt(key, r.ct, tx.eid + "|privacy|" + r.id)); } catch { return { erased: true }; } })()) });
  await tx.add("contacts_read", ENTRY_ACTOR(st, pid), { by: pid, scope: "privacy_requests" }); await tx.commit(); return json({ requests: out });
});
route("POST", "/api/events/:id/privacy/requests/:rid/resolve", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st(); const action = c.body.action === "refused" ? "refused" : c.body.action === "done" ? "done" : (() => { throw err(400, "bad_action", "action must be done or refused."); })();
  const note = str(c.body.note, "note", 5, 500); const r = await c.db.prepare("SELECT id FROM privacy_requests WHERE id=? AND event_id=?").bind(m[2]!, tx.eid).first(); if (!r) throw err(404, "no_request", "No such request."); const noteCt = await (async () => { try { return await aesEncrypt(await eventKey(c, tx.eid), note, tx.eid + "|privres|" + m[2]!); } catch { return "erased"; } })(); /* audit AJ: the note is private and is kept encrypted under the event key, so crypto-shredding erases it */
  await tx.add("privacy_resolved", ENTRY_ACTOR(st, pid), { requestId: m[2]!, action } as any, (seq) => [c.db.prepare("INSERT INTO privacy_resolutions(request_id,event_id,action,note,by_pid,at_ms,log_seq) VALUES(?,?,?,?,?,?,?)").bind(m[2]!, tx.eid, action, noteCt, pid, c.now, seq)]);
  await tx.commit(); return json({ ok: true });
});
/** Erase ONE person (their contact) and/or ONE flat's attendee data (photos and the name written at check-in). Organizer only; also after the event is over. The public record is unchanged. */
route("POST", "/api/events/:id/privacy/erase", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "erase_data"); const st = await tx.st(); const reason = publicReason(c.body.reason); const refs: string[] = [];
  const namesBefore = await publicNames(c, tx.eid, tx.entries); // taken while the keys still open: the pre-masked copy of the typed text is saved from these
  if (typeof c.body.personId === "string") { if (!(await c.db.prepare("SELECT 1 x FROM people WHERE id=? AND event_id=?").bind(c.body.personId, tx.eid).first())) throw err(404, "no_person", "No such person."); refs.push("p:" + c.body.personId); }
  if (typeof c.body.flatNo === "string") refs.push("f:" + flatStr(c.body.flatNo, "flatNo")); if (!refs.length) throw err(400, "nothing", "Say personId and/or flatNo.");
  await indexNames(c, tx.eid, namesBefore); await saveTypedSnapshot(c, tx.eid, tx.entries, namesBefore); // BEFORE any key is destroyed: name index and pre-masked snapshot are in place first, so a failure after this point cannot expose a name
  // ONE batch with the log entry (atomicity): the keys are destroyed in the same commit that writes the "person_erased" entry, so a failure cannot leave a destroyed key without its entry (the name index and the snapshot above are already in place).
  const destroy: D1Stmt[] = [];
  for (const ref of refs) destroy.push(c.db.prepare("INSERT INTO subject_keys(event_id,ref,wrapped_key,created_ms,destroyed_ms) VALUES(?,?,NULL,?,?) ON CONFLICT(event_id,ref) DO UPDATE SET wrapped_key=NULL, destroyed_ms=excluded.destroyed_ms").bind(tx.eid, ref, c.now, c.now));
  for (const ref of refs) if (ref.startsWith("f:")) destroy.push(c.db.prepare("UPDATE handshakes SET attendee_name='', voter_token=NULL WHERE event_id=? AND flat_no=?").bind(tx.eid, ref.slice(2))); /* the handshake name and hand-over token are sealed under the handshake key, not the flat key: erasing the flat clears them too */
  await tx.add("person_erased", ENTRY_ACTOR(st, pid), { refs, reason } as any); await tx.commit(destroy); await saveTypedSnapshot(c, tx.eid, tx.entries, namesBefore); return json({ ok: true, erased: refs, note: [refs.some((r) => r.startsWith("p:")) ? ERASE_PERSON : "", refs.some((r) => r.startsWith("f:")) ? ERASE_FLAT : ""].filter(Boolean).join(" ") + " The reason you typed is published in the public record. Only the Organizer can erase private details." });
});
/** The WORKING view: while an Attendance Monitor is checking a person in, they see that person's name in full to compare with the ID; the moment the flat is marked present it is hidden again. Every look is logged. */
route("GET", "/api/events/:id/verify/:flat", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st(); const flatNo = decFlat(m[2]!); const f = st.roll.find((x) => x.flatNo === flatNo);
  if (!f) throw err(404, "no_flat", "That flat is not on the list."); const present = st.attendance.has(flatNo);
  const rows = (await c.db.prepare("SELECT p.id, p.masked_name, p.masked_phone, c.ct FROM people p JOIN private_contacts c ON c.person_id=p.id WHERE p.event_id=? AND p.flat_no=?").bind(tx.eid, flatNo).all<any>()).results;
  const holders = []; for (const r of rows) { if (present) { holders.push({ name: r.masked_name, phone: r.masked_phone, hidden: true }); continue; } const ct = await openContact(c, tx.eid, r.id, r.ct); holders.push(ct ? { name: ct.name, phone: ct.phone, hidden: false } : { name: r.masked_name, phone: r.masked_phone, erased: true, hidden: true }); }
  await tx.add("contacts_read", ENTRY_ACTOR(st, pid), { by: pid, scope: "verify", flatNo } as any); await tx.commit();
  return json({ flatNo, weight: f.weight, eligible: f.eligible, alreadyPresent: present, holders, note: present ? "Already marked present: details are hidden again." : "Compare the name with the ID shown, or with the member in front of you. It is hidden again as soon as you mark this flat present." });
});
/** The buyer's checkout came back: the central service checks the signature and asks Razorpay what really happened; the attempt is filed in ledger C and, if paid, the payment is marked paid. Anyone holding the link may call it. */
route("POST", "/api/pay/link/:token/verify", async (c, m) => {
  const p = await payByToken(c, m[1]!, true); await rateLimit(c, "payverify", p.paymentId, 30, 600);
  const oid = str(c.body.razorpay_order_id, "order", 6, 60), pid2 = str(c.body.razorpay_payment_id, "payment", 6, 60), sig = str(c.body.razorpay_signature, "signature", 10, 200);
  const row = await c.db.prepare("SELECT order_id, txn_id FROM payments WHERE payment_id=? AND state='created'").bind(p.paymentId).first<{ order_id: string | null; txn_id: string | null }>();
  if (!row?.order_id || row.order_id !== oid) throw err(409, "wrong_order", "That payment belongs to a different order.");
  c.eventId = p.eventId; const d = await centralVerify(c, { orderId: oid, paymentId: pid2, signature: sig });
  // 0.3.9: the amount Razorpay holds must equal the amount of this payment BEFORE anything is written as paid. A reply with no amount is not enough: the signed webhook settles it instead.
  const paidAmount = typeof d.amount_minor === "number" ? d.amount_minor : null; const amountOk = !!d.paid && paidAmount === p.pay.amountMinor && (d.currency === undefined || String(d.currency) === p.pay.currency);
  // 0.3.9: "paid" is filed only AFTER the event accepted the payment. If it cannot (for example the report is already published) the attempt is filed as held for review, and Razorpay is not asked to retry.
  let settled = false, held = false, heldCode = "held_mark_failed";
  const dupPaid = !!d.paid && !!(await c.db.prepare("SELECT 1 x FROM payment_attempt WHERE payment_id=? AND status='paid' AND rzp_payment_id<>?").bind(p.paymentId, pid2).first()); // a second checkout for a payment that is already paid
  if (dupPaid) { held = true; heldCode = "held_second_payment"; }
  if (amountOk && !dupPaid) { try { await markPaid(c, p.eventId, p.paymentId, "central-verify"); settled = true; } catch (e5) { if (e5 instanceof ApiError && e5.code === "busy") throw e5; held = true; heldCode = e5 instanceof ApiError && e5.code === "event_closed" ? "held_event_closed" : "held_mark_failed"; } }
  await recordAttempt(c, { rzpPaymentId: pid2, rzpOrderId: oid, paymentId: p.paymentId, eventId: p.eventId, txnId: d.txn_id ?? row.txn_id, errorCode: held ? heldCode : d.paid && !amountOk ? "held_amount_mismatch" : null, status: d.paid ? (settled ? "paid" : "created") : d.status === "failed" ? "failed" : d.status === "authorized" ? "authorized" : "created", amountMinor: paidAmount ?? p.pay.amountMinor, currency: d.currency ? String(d.currency) : p.pay.currency, method: d.method ?? null, feeMinor: typeof d.fee_minor === "number" ? d.fee_minor : null, taxMinor: typeof d.tax_minor === "number" ? d.tax_minor : null, email: d.payer_email ?? null, atMs: c.now });
  if (!settled && (held || (d.paid && !amountOk))) await alertOwner(c, p.eventId, p.paymentId, held ? heldCode : "amount_mismatch", held ? `Payment ${p.paymentId} was captured (${heldCode}) and is held.` : `Payment ${p.paymentId} was captured with the wrong amount and is not marked paid.`);
  return json({ paid: settled, status: held ? "held_for_review" : d.paid && !amountOk ? "amount_not_confirmed" : d.status ?? null, txnId: d.txn_id ?? row.txn_id });
});
/** Ledger C for the owner: Bearer OWNER_LEDGER_KEY. ?month=YYYY-MM */
route("GET", "/api/owner/ledger", async (c) => json({ site: c.env.PAY_SITE ?? null, ledger: "C", rows: await ownerLedger(c, c.url.searchParams.get("month")) }));
/** The person to complain to about personal data (DPDP s.13 / GDPR art. 77): set by the deployer; the name defaults to the owner. */
route("GET", "/api/privacy/officer", async (c) => json({ grievanceOfficer: c.env.GRIEVANCE_NAME ?? "The Grievance Officer (name not set up yet)", configured: !!c.env.GRIEVANCE_NAME, email: c.env.GRIEVANCE_EMAIL ?? null, form: "POST /api/events/:id/privacy/contact", answerWithin: "30 days", note: "You may also write through the privacy form of any event." }));
function pointInput(b: any, cur?: any) {
  const kindIn = b.kind ?? cur?.kind;
  const kind = ["discussion", "resolution", "election_post"].includes(kindIn) ? (kindIn as string) : (() => { throw err(400, "bad_kind", "kind must be discussion, resolution or election_post."); })();
  const title = pstr(b.title ?? cur?.title, "title", 2, 200), body = popt(b.body ?? cur?.body, "body", 4000);
  let options: string[] = []; const labels: Record<string, string> = {};
  if (kind === "resolution") {
    const abstain = b.abstain !== undefined ? sbool(b.abstain, "abstain", true) : cur ? cur.options.includes("abstain") : true;
    options = ["yes", "no", ...(abstain ? ["abstain"] : [])]; labels.yes = "Yes"; labels.no = "No"; if (abstain) labels.abstain = "Abstain";
  } else if (kind === "election_post") {
    const raw = Array.isArray(b.candidates) ? b.candidates : cur ? cur.options.map((id: string) => ({ id, label: cur.labels?.[id] ?? id })) : [];
    const seenLabel = new Set<string>();
    for (const x of raw) {
      const label = pstr(typeof x === "string" ? x : x?.label, "candidate", 1, 80); const given = typeof x === "object" && x ? x.id : undefined;
      let id: string; if (given) { if (!cur?.options.includes(given)) throw err(400, "bad_candidate_id", "Unknown candidate id."); id = given; } else id = "c_" + randomHex(6);
      if (options.includes(id) || seenLabel.has(label.toLowerCase())) throw err(400, "dup_candidate", "Two candidates have the same name or id.");
      seenLabel.add(label.toLowerCase()); options.push(id); labels[id] = label;
    }
    if (options.length < 2) throw err(400, "bad_options", "An election post needs at least two candidates.");
  }
  const n = options.filter((o) => o !== "abstain").length;
  const maxChoices = kind === "election_post" ? int(b.maxChoices ?? cur?.maxChoices ?? 1, "maxChoices", 1, Math.max(1, n)) : 1;
  const minChoices = kind === "discussion" ? 0 : int(b.minChoices ?? cur?.minChoices ?? 1, "minChoices", 0, maxChoices);
  const majorityClass = typeof b.majorityClass === "string" ? b.majorityClass : cur?.majorityClass ?? "simple"; try { parseMajority(majorityClass); } catch { throw err(400, "bad_majority", "Unknown majority class."); }
  let format: string | null = null, seats: string[] = [], topN: number | null = null;
  if (kind === "election_post") {
    format = b.format ?? cur?.format ?? "single_post"; if (!["single_post", "ranked_posts", "top_n"].includes(format!)) throw err(400, "bad_format", "format must be single_post, ranked_posts or top_n.");
    if (format === "ranked_posts") { seats = (b.seats ?? cur?.seats ?? []).map((x: unknown) => pstr(x, "post name", 2, 60)); if (!seats.length || seats.length > n || new Set(seats.map((x) => x.toLowerCase())).size !== seats.length) throw err(400, "bad_seats", "Give the post names (President, Vice President ...): at least one, all different, no more than the candidates."); }
    if (format === "top_n") { topN = int(b.topN ?? cur?.topN, "topN", 1, n); }
  }
  let design; try { design = normalizeBallotDesign(b.design ?? cur?.design); } catch (e: any) { throw err(400, "bad_design", e.message); }
  return { kind, title, body, options, labels, maxChoices, minChoices, majorityClass, secret: b.secret !== undefined ? sbool(b.secret, "secret", false) : cur?.secret === true, format, seats, topN, design };
}
route("POST", "/api/events/:id/points", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canAmendPoint(st, null));
  const p = pointInput(c.body); const number = popt(c.body.number, "number", 12) || String(st.pointOrder.length + 1);
  if (p.kind === "election_post" && !st.rules?.options.secret_ballot && !p.secret) p.secret = false; // organizer's explicit choice stands unless the pack locks it
  if (st.rules?.locked.secret_ballot?.value && p.kind === "election_post") p.secret = true;
  const pointId = newId("pt_", 8);
  await tx.add("point_added", ENTRY_ACTOR(st, pid), { pointId, number, ...p, rev: 1 } as any, (seq) => [pointStmt(c, tx.eid, pointId, { number, ...p }, 1, seq)]);
  await tx.commit(); return json({ pointId, number }, 201);
});
route("PUT", "/api/events/:id/points/:pid", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canAmendPoint(st, m[2]!));
  const cur = st.points.get(m[2]!); if (!cur) throw err(404, "unknown_point", "No such agenda point.");
  const p = pointInput(c.body, cur.def); const number = popt(c.body.number, "number", 12) || cur.def.number; const rev = cur.def.rev + 1;
  await tx.add("point_amended", ENTRY_ACTOR(st, pid), { pointId: m[2]!, number, ...p, rev } as any, (seq) => [pointStmt(c, tx.eid, m[2]!, { number, ...p }, rev, seq)]);
  await tx.commit(); return json({ ok: true, rev });
});
route("PUT", "/api/events/:id/basics", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  if (st.status === "live" || st.status === "closed") throw err(403, "frozen", "The title and place can no longer be changed.");
  const title = c.body.title === undefined ? st.created!.title : pstr(c.body.title, "title", 3, 160), venue = c.body.venue === undefined ? st.created!.venue : pstr(c.body.venue, "venue", 2, 200);
  const was = { title: st.created!.title, venue: st.created!.venue }, why = popt(c.body.reason, "reason", 200) ?? "";
  await tx.add("basics_set", ENTRY_ACTOR(st, pid), { title, venue, reason: why, old: was } as any); // no row change: events is append-only (a trigger refuses UPDATE); the signed log is the record, and every page reads the replayed model
  await tx.commit();
  const changed = title !== was.title || venue !== was.venue; // members hear of it only once the notice has gone out (before that nobody has been told anything)
  const mail = changed && st.status !== "setup" ? await mailDetailsChanged(c, tx.eid, st.created!.society.name, st.created!.kind, was, { title, venue }, why) : { mailed: 0, mailFailed: 0 };
  return json({ ok: true, title, venue, ...mail, ...((mail as any).coalesced ? { note: "Members were already told about a change in the last hour. They will see this change on the event page; no second mail was sent." } : {}) });
});
route("POST", "/api/events/:id/points/:pid/remove", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); decide(canAmendPoint(st, m[2]!));
  const cur = st.points.get(m[2]!); if (!cur) throw err(404, "unknown_point", "No such agenda point.");
  // Before the notice went out the point is simply taken off. After that it is NEVER deleted: it becomes "Withdrawn", with a reason and the time, and stays on the record, in the report and in the minutes.
  if (st.status !== "setup") {
    const reason = popt(c.body.reason, "reason", 200); if (reason.trim().length < 3) throw err(400, "reason_needed", "The notice has already gone out, so say why this point is withdrawn (a few words).");
    await tx.add("point_withdrawn", ENTRY_ACTOR(st, pid), { pointId: m[2]!, number: cur.def.number, title: cur.def.title, reason: reason.trim() } as any);
    await tx.commit(); return json({ ok: true, withdrawn: true });
  }
  await tx.add("point_removed", ENTRY_ACTOR(st, pid), { pointId: m[2]!, number: cur.def.number, reason: popt(c.body.reason, "reason", 200) ?? "" } as any);
  await tx.commit(); return json({ ok: true, withdrawn: false });
});
route("POST", "/api/events/:id/flats/:flat/change-request", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st(); const flatNo = decFlat(m[2]!);
  if (!st.roll.some((f) => f.flatNo === flatNo)) throw err(404, "no_flat", "That flat is not on the list.");
  const reason = String(c.body.reason ?? ""); if (!["spelling", "owner_changed", "wrong_flat", "other"].includes(reason)) throw err(400, "bad_reason", "Choose why the name needs a correction.");
  await tx.add("name_change_requested", ENTRY_ACTOR(st, pid), { flatNo, reason } as any); await tx.commit(); return json({ ok: true });
});
route("POST", "/api/events/:id/people", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  const role = c.body.role as Role; if (!["host", "attendance_officer"].includes(role)) throw err(400, "bad_role", "role must be host or attendance_officer.");
  // "replaces": the Monitor is absent on the day. The old Monitor's role is taken away and the new one appointed in ONE request (two signed entries, the removal first so the limits hold), with the reason.
  const replaces = typeof c.body.replaces === "string" ? c.body.replaces : ""; let swapReason = "";
  if (replaces) {
    if (role !== "attendance_officer") throw err(400, "bad_replace", "Only an Attendance Monitor can be replaced this way.");
    const old = st.people.get(replaces); if (!old || !old.roles.includes("attendance_officer")) throw err(404, "no_role", "That person is not an Attendance Monitor.");
    if (replaces === c.body.personId) throw err(400, "bad_replace", "Choose a different person as the replacement.");
    swapReason = publicReason(c.body.reason, 3, 160);
  }
  { const people = [...st.people.values()].map((p) => (p.pid === replaces ? { ...p, roles: p.roles.filter((r) => r !== "attendance_officer") } : p)); const known = typeof c.body.personId === "string" ? people.find((p) => p.pid === c.body.personId) ?? null : null; const why = appointProblem(people, known, role); if (why) throw err(409, "role_limit", why + " Remove someone first, or give the role to a person who already has another role."); }
  const stmts: D1Stmt[] = []; let target = typeof c.body.personId === "string" ? c.body.personId : "";
  let to = "";
  if (target) { if (!st.people.has(target)) throw err(404, "no_person", "No such person."); to = (await contactOf(c, tx.eid, target)).email; }
  else {
    const p = { name: str(c.body.name, "name", 2, 80), email: emailOf(c.body.email), phone: optStr(c.body.phone, "phone", 20) };
    target = newId("p_", 8); to = p.email; stmts.push(...(await personStmts(c, tx.eid, target, p, (c.body.flatNo ? flatStr(c.body.flatNo, "flatNo") : null), await eventKey(c, tx.eid))));
    if (replaces) await tx.add("role_removed", ENTRY_ACTOR(st, pid), { pid: replaces, role: "attendance_officer", removedBy: pid, reason: "Replaced: " + swapReason }, (seq) => [roleStmt(c, tx.eid, replaces, "attendance_officer", "remove", pid, seq)]);
    const tt = target;
    await tx.add("role_appointed", ENTRY_ACTOR(st, pid), { pid: tt, role, appointedBy: pid, maskedName: maskName(p.name), maskedEmail: maskEmail(p.email) }, (seq) => [roleStmt(c, tx.eid, tt, role, "appoint", pid, seq)]);
  }
  if (c.body.personId) {
    if (replaces) await tx.add("role_removed", ENTRY_ACTOR(st, pid), { pid: replaces, role: "attendance_officer", removedBy: pid, reason: "Replaced: " + swapReason }, (seq) => [roleStmt(c, tx.eid, replaces, "attendance_officer", "remove", pid, seq)]);
    await tx.add("role_appointed", ENTRY_ACTOR(st, pid), { pid: target, role, appointedBy: pid, maskedName: st.people.get(target)!.maskedName, maskedEmail: st.people.get(target)!.maskedEmail }, (seq) => [roleStmt(c, tx.eid, target, role, "appoint", pid, seq)]);
  }
  if (c.body.label) {
    const label = pstr(c.body.label, "label", 2, 40);
    const rev = ((await c.db.prepare("SELECT MAX(rev) r FROM person_labels WHERE person_id=?").bind(target).first<{ r: number }>())?.r ?? 0) + 1;
    await tx.add("label_set", ENTRY_ACTOR(st, pid), { pid: target, label }, (seq) => [c.db.prepare("INSERT INTO person_labels(person_id,event_id,label,rev,log_seq) VALUES(?,?,?,?,?)").bind(target, tx.eid, label, rev, seq)]);
  }
  await tx.commit(stmts);
  const soc = (await tx.st()).created?.society.name ?? "a society";
  await issueLogin(c, tx.eid, target, to, soc).catch((e) => { if (!(e instanceof ApiError)) throw e; });
  return json({ personId: target, role }, 201);
});
route("POST", "/api/events/:id/people/:pid/remove", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  const role = c.body.role as Role; const p = st.people.get(m[2]!);
  if (!p || !p.roles.includes(role)) throw err(404, "no_role", "That person does not hold that role.");
  if (role === "organizer") throw err(403, "organizer_fixed", "The Organizer cannot be removed.");
  const why = popt(c.body.reason, "reason", 160); // optional: why the role ended (for example "absent on the day"); it is written in the signed log
  await tx.add("role_removed", ENTRY_ACTOR(st, pid), { pid: m[2]!, role, removedBy: pid, ...(why ? { reason: why } : {}) }, (seq) => [roleStmt(c, tx.eid, m[2]!, role, "remove", pid, seq)]);
  await tx.commit(); return json({ ok: true });
});
// The Attendance Monitor is absent on the day: an Organizer or Host takes the check-in over (or hands it back). Every change is a signed entry with the reason, shown in "Who did what".
route("POST", "/api/events/:id/checkin/takeover", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  if (st.status !== "agenda_published" && st.status !== "live" && st.status !== "postponed") throw err(409, "bad_state", "Check-in opens once the notice is published.");
  const on = sbool(c.body.on, "on", true);
  if (on) {
    if (!anyOfficer(st)) throw err(409, "no_monitor", "No Attendance Monitor is appointed, so the Organizer and Hosts already do the check-in.");
    if (st.checkinTakeover) throw err(409, "already_taken", "The check-in is already taken over.");
    const reason = popt(c.body.reason, "reason", 160).trim(); if (reason.length < 3) throw err(400, "reason_needed", "Say why you are taking the check-in over (for example: the Monitor is absent).");
    await tx.add("checkin_takeover", ENTRY_ACTOR(st, pid), { on: true, reason, by: pid });
  } else {
    if (!st.checkinTakeover) throw err(409, "not_taken", "The check-in has not been taken over.");
    const reason = popt(c.body.reason, "reason", 160).trim();
    await tx.add("checkin_takeover", ENTRY_ACTOR(st, pid), { on: false, by: pid, ...(reason ? { reason } : {}) });
  }
  await tx.commit(); return json({ ok: true, takenOver: on });
});
route("POST", "/api/events/:id/people/:pid/label", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const target = m[2]!;
  if (!st.people.has(target)) throw err(404, "no_person", "No such person.");
  const label = pstr(c.body.label, "label", 2, 40);
  const rev = ((await c.db.prepare("SELECT MAX(rev) r FROM person_labels WHERE person_id=?").bind(target).first<{ r: number }>())?.r ?? 0) + 1;
  await tx.add("label_set", ENTRY_ACTOR(st, pid), { pid: target, label }, (seq) => [c.db.prepare("INSERT INTO person_labels(person_id,event_id,label,rev,log_seq) VALUES(?,?,?,?,?)").bind(target, tx.eid, label, rev, seq)]);
  await tx.commit(); return json({ ok: true, rev });
});
route("POST", "/api/events/:id/holders", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  const flatNo = flatStr(c.body.flatNo, "flatNo"); if (!st.roll.some((f) => f.flatNo === flatNo)) throw err(400, "no_flat", "That flat is not on the list.");
  const p = { name: str(c.body.name, "name", 2, 80), email: c.body.email ? emailOf(c.body.email) : "", phone: optStr(c.body.phone, "phone", 20) };
  const hid = newId("p_", 8); const stmts = await personStmts(c, tx.eid, hid, p, flatNo, await eventKey(c, tx.eid));
  await tx.add("holder_added", ENTRY_ACTOR(st, pid), { pid: hid, flatNo, maskedName: maskName(p.name) }); await tx.commit(stmts);
  return json({ personId: hid }, 201);
});
route("GET", "/api/events/:id/contacts", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st();
  const key = await eventKey(c, tx.eid);
  const rows = (await c.db.prepare("SELECT p.id, p.flat_no, c.ct FROM people p JOIN private_contacts c ON c.person_id=p.id WHERE p.event_id=?").bind(tx.eid).all<any>()).results;
  const out = []; for (const r of rows) { const ct = await openContact(c, tx.eid, r.id, r.ct); out.push({ pid: r.id, flatNo: r.flat_no, roles: st.people.get(r.id)?.roles ?? [], ...(ct ?? { erased: true }) }); } void key;
  await tx.add("contacts_read", ENTRY_ACTOR(st, pid), { by: pid, scope: "all" }); await tx.commit();
  return json({ contacts: out });
});
route("GET", "/api/events/:id/audit", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "read_contacts"); return json({ note: "IP addresses are shortened here and the device code is shortened. The full values are released only on a lawful request.", rows: await readAudit(c, tx.eid, false) });
});
/** One short, generic statement of what an erasure does and does not remove (owner decision: one generic statement, not an itemised list). The exact technical list is only in docs/KNOWN_ISSUES.md.
 *  Plain English: the key is destroyed so the app cannot read the private details; some records stay by design. Official names are stored in the signed log and are only masked when shown (DEC-P06-001), so this text must not say the public record holds "masked names". */
const ERASE_REST = "Some records are kept by design and are not removed by an erasure, such as the signed public record, payment records and security logs. Ask the Grievance Officer for the exact list. A one-way fingerprint of each name is kept for the life of the event, so the name can still be hidden if someone types it later.";
const ERASE_EVENT = "Erasing destroys the key to the private details held for this event, so the app can no longer read them. " + ERASE_REST;
const ERASE_PERSON = "Erasing destroys the key to the contact details held for this person (email and phone), so the app can no longer read them. Their check-in name and photo stay readable until their flat or the whole event is erased. " + ERASE_REST; // scoped: a person erase destroys only the p:<pid> key
const ERASE_FLAT = "Erasing destroys the key to the check-in names and photos held for this flat, so the app can no longer read them. " + ERASE_REST; // scoped: a flat erase destroys only the f:<flat> key
route("POST", "/api/events/:id/crypto-shred", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "erase_data"); const st = await tx.st(); // organizer only, also after the event closed
  const namesBefore = await publicNames(c, tx.eid, tx.entries); await indexNames(c, tx.eid, namesBefore); await saveTypedSnapshot(c, tx.eid, tx.entries, namesBefore); // before the key is destroyed
  await tx.add("key_destroyed", ENTRY_ACTOR(st, pid), { by: pid });
  await tx.commit([c.db.prepare("UPDATE event_keys SET wrapped_key=NULL, destroyed_ms=? WHERE event_id=?").bind(c.now, tx.eid), c.db.prepare("UPDATE handshakes SET mobile_fp=NULL, mobile_masked=NULL, attendee_name='', voter_token=NULL, device_hash=NULL, ua_hash=NULL, ip_hash=NULL, browser_hash=NULL WHERE event_id=?").bind(tx.eid)]); /* audit AQ: the keyed hash of the phone number, the masked number, the sealed name and the device hashes of the handshakes are cleared with the key */
  await saveTypedSnapshot(c, tx.eid, tx.entries, namesBefore);
  return json({ ok: true, note: "Private details are kept until the Organizer erases them. " + ERASE_EVENT + " Only the Organizer can erase private details." });
});

// ------------------------------------------------------------------------------------------------ payment (TEST mode only in this build)
route("POST", "/api/events/:id/pay", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "pay"); const st = await tx.st();
  if (c.env.TEST_MODE !== "1" && !centralConfigured(c.env)) throw err(503, "pay_disabled", "Payments are not switched on yet.");
  if (st.paid) throw err(409, "already_paid", "This event is already paid.");
  const price = priceFor(st.created!.kind, st.created!.country); const p = await createPayment(c, tx, st, pid, "event", price.amountMinor, price.currency);
  return json({ paymentId: p.paymentId, amountMinor: price.amountMinor, currency: price.currency, price: formatPrice(price), mode: c.env.TEST_MODE === "1" ? "test" : "live", orderId: p.orderId, keyId: p.keyId, txnId: p.txnId, payPath: await payPathFor(c, p.paymentId) }, 201);
});
async function markPaid(c: Ctx, eid: string, paymentId: string, via: string): Promise<void> {
  const tx = await Tx.load(c, eid); const st = await tx.st();
  const created = st.payments.find((p) => p.paymentId === paymentId && p.state === "created"); if (!created) throw err(404, "no_payment", "No such payment.");
  if (st.payments.some((p) => p.paymentId === paymentId && p.state === "paid")) { if (created.purpose === "reschedule") await applyPendingPostpone(c, eid, paymentId); return; } // idempotent; a postponement that did not apply the first time is tried again on every redelivery
  { const es = await c.db.prepare("SELECT status FROM event_status WHERE event_id=? ORDER BY id DESC LIMIT 1").bind(eid).first<{ status: string }>(); // 0.3.9: no payment is accepted on a closed, cancelled or suspended event, or after the report is published (webhook and checkout reply alike)
    if ((es && ["closed", "cancelled", "suspended"].includes(es.status)) || (await c.db.prepare("SELECT 1 x FROM reports WHERE event_id=?").bind(eid).first())) throw err(409, "event_closed", "This event no longer accepts payments."); }
  await tx.add("payment_state", { system: true }, { paymentId, state: "paid", amountMinor: created.amountMinor, currency: created.currency, mode: created.mode, purpose: created.purpose }, (seq) => [c.db.prepare("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms) VALUES(?,?,'paid',?,NULL,?,?,?,?,?)").bind(paymentId, eid, created.mode, created.amountMinor, created.currency, via, seq, c.now)]);
  await tx.commit();
  if (created.purpose === "reschedule") await applyPendingPostpone(c, eid, paymentId); // the postponement the payment was waiting for takes effect now
}
/** The postponement waiting for a paid reschedule fee. Marked done only AFTER it applied; if it cannot (the event closed in between) the owner is told and the paid fee is not undone; a busy conflict is rethrown so the delivery is retried. */
async function applyPendingPostpone(c: Ctx, eid: string, paymentId: string): Promise<void> {
  const iid = await kvGet(c, "intentpay:" + paymentId); const raw = iid ? await kvGet(c, "intent:" + iid) : null;
  if (!iid || !raw) return; const it = JSON.parse(raw) as Intent; if (it.done) return;
  try { await applyPostpone(c, eid, it, paymentId, true); it.done = true; await kvSet(c, "intent:" + iid, JSON.stringify(it)); }
  catch (e) { if (e instanceof ApiError && e.code === "busy") throw e; await platformAlert(c, "postpone_not_applied", "payment " + paymentId + ": " + String((e as any)?.code ?? e).slice(0, 80)); }
}
route("POST", "/api/pay/test-confirm", async (c) => {
  if (c.env.TEST_MODE !== "1") throw err(404, "not_found", "Not found.");
  const eid = str(c.body.eventId, "eventId", 10, 64); const { pid } = await staff(c, eid, "pay");
  void pid; await markPaid(c, eid, str(c.body.paymentId, "paymentId", 3, 40), "test-confirm"); return json({ ok: true });
});
route("POST", "/api/pay/webhook", async (c) => {
  if (c.req.headers.get("x-razorpay-signature")) { // a delivery forwarded by IT Services (Razorpay's own signature over the raw body)
    const r = await handleRazorpayWebhook(c, String((c.body as any).__raw ?? JSON.stringify(c.body)), async (eid, pid2, via) => { c.eventId = eid; await markPaid(c, eid, pid2, via); }); return json({ ok: true, result: r.result });
  }
  const sig = c.req.headers.get("x-signature") ?? ""; const secret = c.env.PAY_WEBHOOK_SECRET;
  if (!secret || c.env.TEST_MODE !== "1") throw err(404, "not_found", "Not found.");
  const raw = String((c.body as any).__raw ?? JSON.stringify(c.body)); // the signature is over the exact bytes received
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw))), (x) => x.toString(16).padStart(2, "0")).join("");
  if (!paySame(mac, sig)) throw err(401, "bad_signature", "Bad signature."); // constant time (0.3.9)
  if (c.body.state === "paid") await markPaid(c, String(c.body.eventId), String(c.body.paymentId), "webhook");
  return json({ ok: true });
});

// ------------------------------------------------------------------------------------------------ life cycle
route("POST", "/api/events/:id/agenda/publish", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "publish_agenda"); const st = await tx.st();
  await tx.add("agenda_published", ENTRY_ACTOR(st, pid), agendaPayload(st, c.now), (seq) => [statusStmt(c, tx.eid, "agenda_published", seq)]);
  await tx.commit(); const s2 = await tx.st(); return json({ ok: true, notice: s2.agenda });
});
route("POST", "/api/events/:id/start", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "start"); const st = await tx.st();
  await tx.add("event_started", ENTRY_ACTOR(st, pid), {}, (seq) => [statusStmt(c, tx.eid, "live", seq)]); await tx.commit(); return json({ ok: true });
});
route("PUT", "/api/events/:id/schedule", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st();
  if (st.status === "live" || st.status === "closed") throw err(403, "frozen", "The schedule can no longer be changed once the event has started.");
  const schedule = cleanSchedule(c.body.schedule); const why = validateSchedule(schedule); if (why) throw err(400, "bad_schedule", why);
  const reason = publicReason(c.body.reason, 3);
  await tx.add("schedule_set", ENTRY_ACTOR(st, pid), { schedule: schedule as any, reason, old: st.created!.schedule as any });
  await tx.commit([c.db.prepare("INSERT INTO event_rules(event_id,scope,param,value_json,rev,changed_by,reason,log_seq,at_ms) VALUES(?,?,?,?,?,?,?,?,?)").bind(tx.eid, "event", "schedule", JSON.stringify(schedule), st.scheduleChanges.length + 2, pid, reason, tx.entries.length, c.now)]);
  return json({ ok: true, progress: progressOf(await tx.st()) });
});
const CHECKIN_METHODS = ["visual", "id_document", "known_person", "mutual_code_exchange", "officer_check"], CHECKIN_DOCS = ["Aadhaar card", "ID card", "Voter ID", "Driving licence", "Passport", "PAN card", "Other ID"];
route("POST", "/api/events/:id/attendance", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st();
  const flatNo = flatStr(c.body.flatNo, "flatNo"); const f = st.roll.find((x) => x.flatNo === flatNo);
  if (!f || !f.eligible) throw err(400, "no_flat", "That flat is not on the voting list.");
  const attendee = str(c.body.attendeeName, "attendeeName", 2, 80), mode = c.body.mode === "online" ? "online" : "physical";
  const method = str(c.body.method ?? "visual", "method", 2, 40), docType = optStr(c.body.docType, "docType", 30) || null, docLast4: string | null = null; if (!CHECKIN_METHODS.includes(method)) throw err(400, "bad_method", "That way of checking in is not known."); if (docType && !CHECKIN_DOCS.includes(docType)) throw err(400, "bad_doctype", "That kind of ID is not on the list."); /* audit AE2: both are published as typed, so only the values the app knows are accepted */ // an ID number, even its last digits, is never kept: only the kind of document and who checked it
  const evidenceHash = optStr(c.body.evidenceHash, "evidenceHash", 64) || null; if (evidenceHash && !/^[0-9a-f]{64}$/.test(evidenceHash)) throw err(400, "bad_evidence_hash", "The photo fingerprint is not in the right form."); const present = sbool(c.body.present, "present", true);
  const checks = c.body.checks && typeof c.body.checks === "object" ? Object.fromEntries(Object.entries(c.body.checks).filter(([, v]) => typeof v === "boolean").slice(0, 12)) as Record<string, boolean> : null;
  if (checks && Object.keys(c.body.checks).some((k) => !ATTENDANCE_CHECKS.some((x) => x.id === k))) throw err(400, "bad_checks", "One of the ticked boxes is not known."); /* audit AF2: the keys go into the public log, so only the known box ids are accepted */
  if (present && st.rules?.options.attendance_checklist) {
    const miss = missingChecks({ attendance_photo: !!st.rules.options.attendance_photo, id_check: !!st.rules.options.id_check }, checks);
    if (miss.length) throw err(400, "tick_all_boxes", "Please tick every box before marking present: " + miss.map((x) => x.label).join("; ") + ".");
    if (st.rules.options.attendance_photo && !(await c.db.prepare("SELECT 1 x FROM attendance_evidence WHERE event_id=? AND flat_no=?").bind(tx.eid, flatNo).first())) throw err(400, "photo_first", "Take the photo of the attendee first, then mark present.");
  }
  const independent = st.people.get(pid)!.roles.includes("attendance_officer");
  const key = (await subjectKey(c, tx.eid, "f:" + flatNo, true))!; const ct = await aesEncrypt(key, JSON.stringify({ attendee }), tx.eid + "|att|" + flatNo);
  await tx.add("attendance_marked", ENTRY_ACTOR(st, pid), { flatNo, mode, method, docType, docLast4, maskedName: maskName(attendee), by: pid, independent, evidenceHash, present, checks, idChecked: !!docType, idVerifiedBy: docType ? pid : null },
    (seq) => [c.db.prepare("INSERT INTO attendance(event_id,flat_no,attendee_masked_name,mode,method,doc_type,doc_last4,marked_by,independent,evidence_hash,supersedes_id,log_seq,at_ms) VALUES(?,?,?,?,?,?,?,?,?,?,NULL,?,?)").bind(tx.eid, flatNo, maskName(attendee), mode, method, docType, docLast4, pid, independent ? 1 : 0, evidenceHash, seq, c.now),
      c.db.prepare("INSERT INTO private_evidence(event_id,flat_no,kind,ct,evidence_hash,created_ms) VALUES(?,?,'attendee_name',?,?,?)").bind(tx.eid, flatNo, ct, evidenceHash ?? "", c.now)]);
  await tx.commit(); return json({ ok: true, independent, present: (await tx.st()).attendance.size });
});
route("POST", "/api/events/:id/passcodes/voter", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "issue_voter_code"); const st = await tx.st();
  const flatNo = flatStr(c.body.flatNo, "flatNo");
  if (!st.attendance.has(flatNo)) throw err(409, "not_present", "Mark this flat present before giving out a code.");
  const kind = c.body.kind === "proxy" ? "proxy" : "official";
  if (kind === "proxy") {
    const holder = await pepperHash(c.env, "proxy:" + tx.eid, str(c.body.holderRef, "holderRef", 2, 80).toLowerCase());
    const row = await c.db.prepare("SELECT v FROM kv_state WHERE k=?").bind("proxy:" + holder).first<{ v: string }>();
    const pa = proxyAllowed(st.rules!, parseInt(row?.v ?? "0", 10));
    if (!pa.ok) throw err(403, pa.reason!, pa.reason === "proxy_off" ? "Proxy voting is switched off for this event." : "That person already holds the most proxies allowed.");
    await c.db.prepare("INSERT INTO kv_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=CAST(v AS INTEGER)+1").bind("proxy:" + holder, "1").run();
  }
  const { code, row, voidedIds } = await issuePasscode({ store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: tx.eid, purpose: "voter", subject: flatNo, nowMs: c.now, ttlMs: 12 * 3600_000, newId: () => newId("pc_"), issuedBy: pid });
  await tx.add("passcode_issued", ENTRY_ACTOR(st, pid), { purpose: "voter", subjectKind: "flat", subject: flatNo, by: pid, kind, voided: voidedIds.length });
  await tx.commit([c.db.prepare("UPDATE passcodes SET kind=? WHERE id=?").bind(kind, row.id)]);
  return json({ code, flatNo, kind, note: "Shown once. Hand it to the voter." }, 201);
});

const minutesOf = (v: unknown, d = 30) => (v === undefined ? d : int(v, "minutes", 1, 720));
route("POST", "/api/events/:id/points/:pid/open", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "open_point", { pointId: m[2]!, adjourned: c.body.adjourned === true }); const st = await tx.st();
  // 0.3.9 small-cell rule for counts: a secret ballot over fewer eligible flats than the threshold (default 5) would show how individual flats voted, so such a point cannot be opened
  { const sp = st.points.get(m[2]!); const rr = Number(st.rules?.params["smallCell.threshold"] ?? 5), envN = c.env.SECRET_MIN_ROLL === undefined ? NaN : Number(c.env.SECRET_MIN_ROLL), base = Math.max(5, Number.isFinite(rr) ? rr : 5), thr = Number.isFinite(envN) && envN >= 0 ? (c.env.TEST_MODE === "1" ? envN : Math.max(base, envN)) : base; /* the floor is 5: the Organizer's rule and the deploy setting can only raise it; only TEST_MODE (tests) may lower it; a bad setting is ignored */ if (sp?.def.secret && st.roll.filter((f) => f.eligible).length < thr) throw err(409, "box_too_small", `A secret ballot needs at least ${thr} eligible flats, or how a flat voted could be traced.`); /* audit Y: with different weights the per-option weight totals and the voter list would reveal each flat's choice (subset sum), so a secret point needs every eligible flat to carry the same weight */ if (sp?.def.secret && st.rules?.options.weightage && new Set(st.roll.filter((f) => f.eligible).map((f) => effectiveWeight(f, true))).size > 1) throw err(409, "secret_weighted", "A secret ballot cannot be used when flats have different voting weights, because the totals could show how each flat voted. Use an open vote, or give every flat the same weight."); }
  const endsMs = c.now + minutesOf(c.body.minutes) * 60_000;
  await tx.add("point_opened", ENTRY_ACTOR(st, pid), await openPointPayload(st, m[2]!, endsMs), (seq) => [c.db.prepare("INSERT INTO point_state(point_id,event_id,state,ends_ms,log_seq,at_ms) VALUES(?,?,'open',?,?,?)").bind(m[2]!, tx.eid, endsMs, seq, c.now)]);
  await tx.commit(); return json({ ok: true, endsMs });
});
route("POST", "/api/events/:id/points/:pid/extend", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "extend_point", { pointId: m[2]!, nowMs: c.now }); const st = await tx.st();
  const reason = publicReason(c.body.reason, 3); const pt = st.points.get(m[2]!); if (!pt) throw err(404, "unknown_point", "No such agenda point.");
  const endsMs = (pt.endsMs ?? c.now) + (((st.rules!.params["window.extensionMinutes"] as number) ?? 30) * 60_000);
  await tx.add("point_extended", ENTRY_ACTOR(st, pid), { pointId: m[2]!, endsMs, reason }, (seq) => [c.db.prepare("INSERT INTO point_state(point_id,event_id,state,ends_ms,log_seq,at_ms) VALUES(?,?,'open',?,?,?)").bind(m[2]!, tx.eid, endsMs, seq, c.now)]);
  await tx.commit(); return json({ ok: true, endsMs });
});
async function closePoint(c: Ctx, tx: Tx, pid: string | null, pointId: string): Promise<void> {
  let st = await tx.st(); const actor: Actor = pid ? ENTRY_ACTOR(st, pid) : { system: true };
  await tx.add("point_closed", actor, { pointId, by: pid ?? "system" }, (seq) => [c.db.prepare("INSERT INTO point_state(point_id,event_id,state,ends_ms,log_seq,at_ms) VALUES(?,?,'closed',NULL,?,?)").bind(pointId, tx.eid, seq, c.now)]);
  // a point voted partly on paper stays open for COUNTING (photographing the returned papers) until finishCount; all other points are counted at once
  if (!(await paperStats(c, tx.eid, pointId))) await finishCount(c, tx, pid, pointId);
}
/** Seals the ballot box (secret points), then computes and records the result. For paper points the account of papers is part of the seal. */
async function finishCount(c: Ctx, tx: Tx, pid: string | null, pointId: string): Promise<void> {
  let st = await tx.st(); const pt = st.points.get(pointId)!;
  if (pt.def.secret) {
    const rows = (await c.db.prepare("SELECT receipt_hash, choice_json, weight, kind FROM ballot_box WHERE point_id=?").bind(pointId).all<any>()).results;
    const box: BoxBallot[] = rows.map((r) => ({ receipt: r.receipt_hash, choices: JSON.parse(r.choice_json), weight: r.weight, kind: r.kind }));
    const payload = await sealBoxPayload(st, pointId, box); const paper = await paperStats(c, tx.eid, pointId); if (paper) payload.paper = paper as any;
    await tx.add("ballot_box_sealed", { system: true }, payload, (seq) => [c.db.prepare("INSERT INTO box_seals(event_id,point_id,n,counts_json,digest,log_seq) VALUES(?,?,?,?,?,?)").bind(tx.eid, pointId, payload.n as number, JSON.stringify(payload.counts), payload.digest as string, seq)]);
    st = await tx.st();
  }
  await tx.add("result_computed", { system: true }, resultPayload(st, pointId)); void pid;
}
route("POST", "/api/events/:id/points/:pid/close", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "close_point", { pointId: m[2]!, nowMs: c.now });
  await closePoint(c, tx, pid, m[2]!); await tx.commit(); return json({ ok: true, result: (await tx.st()).results.get(m[2]!) });
});
/** Closes every open point, closes the event, builds + signs + stores the report, all in ONE atomic write. Used by the Host's button and by the automatic end-of-event tick. */
async function closeAndPublish(c: Ctx, tx: Tx, pid: string | null, end?: { outcome: "completed" | "stopped" | "cancelled"; reasonCodes: string[]; reason: string }): Promise<{ fileSha256: string; headSeq: number }> {
  let st = await tx.st();
  for (const id of st.pointOrder) if (st.points.get(id)!.state === "open") { await closePoint(c, tx, pid, id); st = await tx.st(); }
  for (const id of st.pointOrder) { const p = st.points.get(id)!; if (p.state === "closed" && !st.results.has(id) && p.def.kind !== "discussion") { await finishCount(c, tx, pid, id); st = await tx.st(); } }
  st = await tx.st(); const actor: Actor = pid ? ENTRY_ACTOR(st, pid) : { system: true };
  await tx.add("event_closed", actor, { headSeq: tx.nextSeq, auto: pid === null, outcome: end?.outcome ?? "completed", reasonCodes: end?.reasonCodes ?? [], reason: end?.reason ?? "" } as any, (seq) => [statusStmt(c, tx.eid, "closed", seq)]);
  st = await tx.st(); const model = buildReportModel(st); const pk = await publicKey(c.env);
  const { html, seal } = await sealReport(renderReportHtml(model, tx.entries, pk.publicKey, pk.kid), model, c.env.SIGNING_KEY, pk.kid);
  await tx.commit([
    c.db.prepare("INSERT INTO reports(event_id,rev,file_sha256,sig,head_seq,head_hash,html,published_ms) VALUES(?,1,?,?,?,?,?,?)").bind(tx.eid, seal.fileSha256, seal.sig, seal.headSeq, seal.headHash, html, c.now),
    c.db.prepare("INSERT INTO anchors(event_id,head_seq,head_hash,kind,sig,at_ms) VALUES(?,?,?,'report',?,?)").bind(tx.eid, seal.headSeq, seal.headHash, seal.sig, c.now),
    c.db.prepare("UPDATE handshakes SET voided_ms=? WHERE event_id=? AND voided_ms IS NULL AND completed_ms IS NULL").bind(c.now, tx.eid), // a handshake still open at the close can never complete
  ]);
  try { // best effort: the Organizer gets the PDF by email straight away; a mail problem never blocks or undoes the publication
    const org = [...st.people.values()].find((p) => p.roles.includes("organizer"));
    if (org) await emailReport(c, tx.eid, [(await contactOf(c, tx.eid, org.pid)).email], { system: true });
  } catch (e) { console.error("auto email of the report failed", String((e as any)?.message ?? e)); }
  return { fileSha256: seal.fileSha256, headSeq: seal.headSeq };
}
route("POST", "/api/events/:id/close", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "close_event");
  const r = await closeAndPublish(c, tx, pid);
  return json({ ok: true, report: `/api/r/${tx.eid}`, pdf: `/api/r/${tx.eid}/pdf`, fileSha256: r.fileSha256, headSeq: r.headSeq });
});
/** The scheduler (every minute) closes live events whose scheduled end has passed and publishes their reports: the report is out within about a minute of the end, well inside 120 seconds. */
route("POST", "/api/internal/tick", async (c) => {
  if (!c.env.INTERNAL_SECRET || !sameSecret(c.req.headers.get("x-internal-secret"), c.env.INTERNAL_SECRET)) throw err(404, "not_found", "Not found.");
  const live = (await c.db.prepare("SELECT event_id FROM event_status s WHERE id=(SELECT MAX(id) FROM event_status WHERE event_id=s.event_id) AND status='live'").all<{ event_id: string }>()).results;
  { // prune counters that can no longer matter (windows: 60 s, 10 min, 1 h, 1 day; the bucket size tells them apart)
    for (const [lo, hi, win] of [[0, 100_000, 86_400], [100_000, 1_200_000, 3_600], [1_200_000, 10_000_000, 600], [10_000_000, 1e12, 60]] as const) await c.db.prepare("DELETE FROM rate_limits WHERE bucket>=? AND bucket<? AND bucket < ?").bind(lo, hi, Math.floor(c.now / (win * 1000)) - (win === 3_600 ? 26 : win === 600 ? 8 : 2)).run(); // hourly buckets also carry the sliding 24 hours
    await c.db.prepare("DELETE FROM kv_state WHERE (k LIKE 'trip:%' OR k LIKE 'tripD:%' OR k LIKE 'alerted:%') AND CAST(v AS INTEGER) < ?").bind(c.now - 2 * 86_400_000).run();
    await c.db.prepare("DELETE FROM kv_state WHERE k LIKE 'ltok:%' AND CAST(substr(v,1,instr(v,':')-1) AS INTEGER) < ?").bind(c.now - 2 * 86_400_000).run();
  }
  const closed: string[] = []; const failed: string[] = [];
  for (const r of live) {
    try {
      const tx = await Tx.load(c, r.event_id); const st = await tx.st();
      if (st.status !== "live" || st.rules?.options.auto_publish === false || c.now < st.created!.schedule.end.atMs) continue;
      c.eventId = r.event_id; await closeAndPublish(c, tx, null); closed.push(r.event_id);
    } catch (e) { failed.push(r.event_id); await platformAlert(c, "tick_close_failed", "event " + r.event_id.slice(0, 8) + ": " + String((e as any)?.code ?? (e as any)?.message ?? e).slice(0, 80)); } // one failing event never stops the others
  }
  // retention: OFF unless the deployment sets RETENTION_SWEEP to "1". By default private details are kept until the Organizer erases them (the shred route); with the setting on, the private details of an event are erased once the rule privacy.retentionDays has passed (the event key is destroyed); the public record is unchanged
  const erased: string[] = [];
  const old = c.env.RETENTION_SWEEP !== "1" ? [] : (await c.db.prepare("SELECT r.event_id FROM reports r JOIN event_keys k ON k.event_id=r.event_id WHERE k.wrapped_key IS NOT NULL AND r.rev=(SELECT MAX(rev) FROM reports WHERE event_id=r.event_id) AND r.published_ms < ? LIMIT 25").bind(c.now - 30 * 86_400_000).all<{ event_id: string }>()).results;
  for (const r of old) {
    try {
      const tx = await Tx.load(c, r.event_id); const st = await tx.st(); const pub = st.closedInfo?.ts ?? 0; const params = st.rules?.params ?? {};
      const days = Math.max((params["privacy.retentionDays"] as number | null) ?? 365, (((params["retention.years"] as number | null) ?? 0) * 365));
      if (!pub || c.now < pub + days * 86_400_000) continue;
      c.eventId = r.event_id; const namesBefore = await publicNames(c, r.event_id, tx.entries); await indexNames(c, r.event_id, namesBefore); await saveTypedSnapshot(c, r.event_id, tx.entries, namesBefore); await tx.add("key_destroyed", { system: true }, { auto: true, reason: `automatic erasure after ${days} days (switched on by the deployment)` } as any);
      await tx.commit([c.db.prepare("UPDATE event_keys SET wrapped_key=NULL, destroyed_ms=? WHERE event_id=?").bind(c.now, r.event_id), c.db.prepare("UPDATE handshakes SET mobile_fp=NULL, mobile_masked=NULL, attendee_name='', voter_token=NULL, device_hash=NULL, ua_hash=NULL, ip_hash=NULL, browser_hash=NULL WHERE event_id=?").bind(r.event_id)]); await saveTypedSnapshot(c, r.event_id, tx.entries, namesBefore); erased.push(r.event_id);
    } catch (e) { failed.push(r.event_id); await platformAlert(c, "tick_erase_failed", "event " + r.event_id.slice(0, 8) + ": " + String((e as any)?.code ?? (e as any)?.message ?? e).slice(0, 80)); } // one failing event never stops the others or the site summary
  }
  const summaries = await pushSiteSummary(c).catch(() => 0);
  return json({ closed: closed.length, events: closed, failed: failed.length, erased: erased.length, summariesSent: summaries });
});
async function reportBytes(c: Ctx, eid: string, publicView = false): Promise<{ html: string; pdf: Uint8Array; pdfSha256: string; fileSha256: string }> {
  const rep = await c.db.prepare("SELECT html FROM reports WHERE event_id=? ORDER BY rev DESC LIMIT 1").bind(eid).first<{ html: string }>();
  if (!rep) throw err(409, "not_published", "The report is published when the event closes.");
  const data = extractData(rep.html)!, seal = extractSeal(rep.html);
  const pb = publicView ? await publicBundle(c, await Tx.load(c, eid), data.log.length) : null; // FIX5: the public PDF is built from the masked replay of the sealed length
  const pdf = await renderReportPdf(pb ? { ...data, model: pb.model, log: pb.log } : data, publicView ? null : seal, { publicView, reportUrl: `${(c.env.PUBLIC_ORIGIN ?? c.url.origin).replace(/\/+$/, "")}/api/r/${eid}` });
  return { html: rep.html, pdf, pdfSha256: await pdfSha256(pdf), fileSha256: seal?.fileSha256 ?? "" };
}
route("GET", "/api/r/:id/pdf", async (c, m) => {
  // 0.3.9: the public PDF is the masked public view. It neither prints nor sends the sealed file's digest.
  const b = await reportBytes(c, m[1]!, true);
  return new Response(b.pdf as unknown as BodyInit, { headers: { "content-type": "application/pdf", "cache-control": "no-store", "content-disposition": `attachment; filename="aoa-rwa-${m[1]!.slice(0, 8)}-public-view.pdf"`, "x-pdf-sha256": b.pdfSha256, "x-townhall-view": "public-masked", "x-content-type-options": "nosniff" } });
});
async function emailReport(c: Ctx, eid: string, to: string[], actor: Actor): Promise<void> {
  const tx = await Tx.load(c, eid); const st = await tx.st(); const b = await reportBytes(c, eid);
  const link = `${(c.env.PUBLIC_ORIGIN ?? c.url.origin).replace(/\/+$/, "")}/api/r/${eid}`;
  for (const addr of to) await sendMail(c, addr, `Report: ${st.created!.title}`, `The signed report of "${st.created!.title}" (${st.created!.society.name}) is attached as a PDF for signature by the Returning Officer.\nOnline record and verifier: ${link}\nReport fingerprint (SHA-256): ${b.fileSha256}\n`, [{ filename: `aoa-rwa-${eid.slice(0, 8)}-report.pdf`, content: b.pdf, contentType: "application/pdf" }]);
  await tx.add("report_emailed", actor, { count: to.length, recipients: to.map((x) => maskEmail(x)), pdfSha256: b.pdfSha256, reportSha256: b.fileSha256 });
  await tx.commit();
}
route("POST", "/api/events/:id/report/email", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st();
  await rateLimit(c, "report-email", tx.eid, 5, 3600);
  const to = Array.isArray(c.body.to) ? (c.body.to as unknown[]).map((x) => emailOf(x)) : []; if (!to.length || to.length > 10) throw err(400, "bad_recipients", "Give 1 to 10 email addresses.");
  await emailReport(c, tx.eid, [...new Set(to)], ENTRY_ACTOR(st, pid)); return json({ ok: true, sent: new Set(to).size });
});

// ------------------------------------------------------------------------------------------------ attendance handshake (two screens, two 4-digit codes)
// 0.3.9: the attendee name and the hand-over token of a handshake are stored encrypted ("enc1:" + AES under a key derived from MASTER_SECRET), not in plain text. Older plain rows are still read as they are.
const hsKey = (c: Ctx) => deriveKey32(c.env.MASTER_SECRET, "handshake");
const hsSeal = async (c: Ctx, id: string, v: string) => "enc1:" + (await aesEncrypt(await hsKey(c), v, "hs:" + id));
const hsOpen = async (c: Ctx, id: string, v: string | null) => (typeof v === "string" && v.startsWith("enc1:") ? aesDecrypt(await hsKey(c), v.slice(5), "hs:" + id) : v);
const hsFrom = async (c: Ctx, r: any): Promise<Handshake> => ({
  id: r.id, eventId: r.event_id, flatNo: r.flat_no, monitorPid: r.monitor_pid, monitorHash: r.monitor_hash, voterHash: r.voter_hash, linkHash: r.link_hash,
  deviceHash: r.device_hash, uaHash: r.ua_hash, ipHash: r.ip_hash, voterConfirmedMs: r.voter_confirmed_ms, monitorConfirmedMs: r.monitor_confirmed_ms, triesVoter: r.tries_voter, triesMonitor: r.tries_monitor,
  createdMs: r.created_ms, expiresMs: r.expires_ms, voidedMs: r.voided_ms, completedMs: r.completed_ms, kind: r.kind, attendeeName: (await hsOpen(c, r.id, r.attendee_name)) ?? "", mobileMasked: r.mobile_masked, mobileFp: r.mobile_fp, smsConfirmedMs: r.sms_confirmed_ms,
});
const hsSave = (c: Ctx, h: Handshake, prev?: Handshake) => c.db.prepare("UPDATE handshakes SET device_hash=?, ua_hash=?, ip_hash=?, voter_confirmed_ms=?, monitor_confirmed_ms=?, tries_voter=tries_voter+?, tries_monitor=tries_monitor+?, voided_ms=?, completed_ms=?, sms_confirmed_ms=? WHERE id=?")
  .bind(h.deviceHash, h.uaHash, h.ipHash, h.voterConfirmedMs, h.monitorConfirmedMs, prev ? h.triesVoter - prev.triesVoter : 0, prev ? h.triesMonitor - prev.triesMonitor : 0, h.voidedMs, h.completedMs, h.smsConfirmedMs, h.id).run(); // wrong guesses are ADDED in the database (parallel guesses cannot overwrite each other)
/** The two codes are derived from the handshake id with the server secret (so the officer's screen can show its code again after a reload) and only their hashes are compared. */
async function hsCodes(c: Ctx, id: string): Promise<{ monitor: string; voter: string }> {
  const hex = await hmacHex(c.env.PEPPER, "aoa-rwa/hs-codes/" + id); const out: string[] = [];
  for (let i = 0; i + 8 <= hex.length && out.length < 2; i += 8) { const n = parseInt(hex.slice(i, i + 8), 16); if (n < 4_294_960_000) out.push(String(n % 10_000).padStart(4, "0")); }
  if (out.length < 2) throw new Error("hs codes");
  return { monitor: out[0]!, voter: out[1]! };
}
const hsError = (reason: string): ApiError => err(reason === "wrong_code" ? 401 : reason === "wrong_device" || reason === "same_device" ? 403 : reason === "not_opened" ? 409 : 410,
  reason, ({ expired: "This handshake has expired. Ask the officer to start a new one.", voided: "This handshake was replaced by a newer one.", dead: "Too many wrong codes. Ask the officer to start a new handshake.", wrong_code: "That code is not right. Check the other person's screen.", wrong_device: "This link was opened on another phone.", same_device: "The officer's device and the voter's device must be different.", done: "This handshake is already complete.", not_opened: "The voter has not opened the link yet." } as Record<string, string>)[reason] ?? "Not possible.");
async function hsByToken(c: Ctx, token: string): Promise<Handshake> {
  const r = await c.db.prepare("SELECT * FROM handshakes WHERE link_hash=?").bind(await pepperHash(c.env, "hs-link", token)).first<any>();
  if (!r) throw err(404, "no_handshake", "This link is not valid."); c.eventId = r.event_id; return hsFrom(c, r);
}
/** Marks the flat present (method: mutual code exchange), binds the voter's device, ends any earlier binding for the flat, hands the voter session over once. */
async function hsComplete(c: Ctx, h: Handshake, monitorPid: string): Promise<void> {
  if (await eventClosed(c, h.eventId)) throw closedAttendance();
  const tx = await Tx.load(c, h.eventId); const st = await tx.st(); const actor = ENTRY_ACTOR(st, monitorPid);
  const independent = !!st.people.get(monitorPid)?.roles.includes("attendance_officer");
  const key = (await subjectKey(c, h.eventId, "f:" + h.flatNo, true))!; const ct = await aesEncrypt(key, JSON.stringify({ attendee: h.attendeeName }), h.eventId + "|att|" + h.flatNo);
  await tx.add("attendance_marked", actor, { flatNo: h.flatNo, mode: "physical", method: "mutual_code_exchange", docType: null, docLast4: null, maskedName: maskName(h.attendeeName), by: monitorPid, independent, evidenceHash: null, present: true, idChecked: false, idVerifiedBy: null },
    (seq) => [c.db.prepare("INSERT INTO attendance(event_id,flat_no,attendee_masked_name,mode,method,doc_type,doc_last4,marked_by,independent,evidence_hash,supersedes_id,log_seq,at_ms) VALUES(?,?,?,?,?,?,?,?,?,?,NULL,?,?)").bind(h.eventId, h.flatNo, maskName(h.attendeeName), "physical", "mutual_code_exchange", null, null, monitorPid, independent ? 1 : 0, null, seq, c.now),
      c.db.prepare("INSERT INTO private_evidence(event_id,flat_no,kind,ct,evidence_hash,created_ms) VALUES(?,?,'attendee_name',?,?,?)").bind(h.eventId, h.flatNo, ct, "", c.now)]);
  const prev = await c.db.prepare("SELECT COUNT(*) c FROM sessions WHERE kind='voter' AND event_id=? AND flat_no=? AND expires_ms>? AND device_hash IS NOT NULL").bind(h.eventId, h.flatNo, c.now).first<{ c: number }>();
  const replaced = (prev?.c ?? 0) > 0;
  await tx.add("device_bound", { flat: h.flatNo }, { flatNo: h.flatNo, handshakeId: h.id, replaced, kind: h.kind });
  const token = randomHex(32);
  await tx.commit([
    c.db.prepare("UPDATE sessions SET expires_ms=? WHERE kind='voter' AND event_id=? AND flat_no=? AND expires_ms>?").bind(c.now, h.eventId, h.flatNo, c.now), // the earlier session of this voter ends
    c.db.prepare("INSERT INTO sessions(token_hash,event_id,person_id,flat_no,kind,voter_kind,device_hash,ua_hash,created_ms,expires_ms) VALUES(?,?,NULL,?,'voter',?,?,?,?,?)").bind(await pepperHash(c.env, "session", token), h.eventId, h.flatNo, h.kind, h.deviceHash, h.uaHash, c.now, c.now + VOTER_TTL),
    c.db.prepare("UPDATE handshakes SET completed_ms=?, voter_token=? WHERE id=?").bind(c.now, await hsSeal(c, h.id, token), h.id),
    c.db.prepare("UPDATE sessions SET browser_hash=(SELECT browser_hash FROM handshakes WHERE id=?) WHERE token_hash=?").bind(h.id, await pepperHash(c.env, "session", token)),
  ]);
}
route("POST", "/api/events/:id/handshakes", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st();
  const flatNo = flatStr(c.body.flatNo, "flatNo"), f = st.roll.find((x) => x.flatNo === flatNo);
  if (!f || !f.eligible) throw err(400, "no_flat", "That flat is not on the voting list.");
  const attendeeName = str(c.body.attendeeName, "attendeeName", 2, 80), kind = c.body.kind === "proxy" ? "proxy" : "official";
  if (kind === "proxy") { const pa = proxyAllowed(st.rules!, 0); if (!pa.ok) throw err(403, pa.reason!, "Proxy voting is switched off for this event."); }
  let mobileMasked: string | null = null, mobileFp: string | null = null;
  if (c.body.mobile) { const mob = str(c.body.mobile, "mobile", 8, 20); mobileMasked = maskPhone(mob); mobileFp = await pepperHash(c.env, "mobile:" + tx.eid, mob.replace(/\D/g, "").slice(-10)); }
  const id = newId("hs_", 8), token = randomHex(24), mkHash = await pepperHash(c.env, "hs-link", token);
  { const bidMon = c.bid || (c.newBid = randomHex(16)); await kvSet(c, "hsmon:" + id, await pepperHash(c.env, "bid", bidMon)); } // the officer's browser (a cookie the SERVER issued, not a number the page made up) is remembered: that browser can never be the voter's side
  const codes = await hsCodes(c, id);
  const monitorHash = await codeHash(c.env.PEPPER, { id, eventId: tx.eid, flatNo, side: "monitor", code: codes.monitor }), voterHash = await codeHash(c.env.PEPPER, { id, eventId: tx.eid, flatNo, side: "voter", code: codes.voter });
  await c.db.batch([
    c.db.prepare("UPDATE handshakes SET voided_ms=? WHERE event_id=? AND flat_no=? AND voided_ms IS NULL AND completed_ms IS NULL").bind(c.now, tx.eid, flatNo), // one live handshake per flat
    c.db.prepare("INSERT INTO handshakes(id,event_id,flat_no,monitor_pid,monitor_hash,voter_hash,link_hash,created_ms,expires_ms,kind,attendee_name,mobile_masked,mobile_fp) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id, tx.eid, flatNo, pid, monitorHash, voterHash, mkHash, c.now, c.now + HANDSHAKE_TTL_MS, kind, await hsSeal(c, id, attendeeName), mobileMasked, mobileFp),
  ]);
  await tx.add("handshake_started", ENTRY_ACTOR(st, pid), { handshakeId: id, flatNo, by: pid }); await tx.commit();
  return json({ handshakeId: id, monitorCode: codes.monitor, token, linkPath: `/h/${token}`, expiresMs: c.now + HANDSHAKE_TTL_MS, smsHint: mobileFp ? "Ask the person to send an SMS from their own phone to yours; then use sms-confirm with the sender number you see." : null,
    instruction: "Read your code to the person. They open the link on THEIR phone, read you the code that shows there. Type their code here." }, 201);
});
route("GET", "/api/events/:id/handshakes/:hid", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "mark_attendance"); const r = await c.db.prepare("SELECT * FROM handshakes WHERE id=? AND event_id=?").bind(m[2]!, tx.eid).first<any>(); if (!r) throw err(404, "no_handshake", "No such handshake.");
  const h = await hsFrom(c, r), codes = await hsCodes(c, h.id);
  return json({ handshakeId: h.id, flatNo: h.flatNo, monitorCode: h.completedMs || h.voidedMs ? null : codes.monitor, voterOpened: !!h.deviceHash, voterConfirmed: !!h.voterConfirmedMs, monitorConfirmed: !!h.monitorConfirmedMs, complete: !!h.completedMs, expired: h.expiresMs <= c.now, voided: !!h.voidedMs, mobileMasked: h.mobileMasked, smsConfirmed: !!h.smsConfirmedMs });
});
route("POST", "/api/events/:id/handshakes/:hid/confirm", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance");
  const r = await c.db.prepare("SELECT * FROM handshakes WHERE id=? AND event_id=?").bind(m[2]!, tx.eid).first<any>(); if (!r) throw err(404, "no_handshake", "No such handshake.");
  let h = await hsFrom(c, r); if (h.monitorPid !== pid) throw err(403, "not_your_handshake", "Another officer started this one.");
  { const vb = (await c.db.prepare("SELECT browser_hash FROM handshakes WHERE id=?").bind(h.id).first<{ browser_hash: string | null }>())?.browser_hash; if (c.bid && vb && vb === (await pepperHash(c.env, "bid", c.bid))) throw hsError("same_device"); } // the officer cannot confirm from the browser that opened the voter's side
  await rateLimit(c, "hs-monitor", h.id, 30, 600); // at most 30 numbers per check-in per 10 minutes from the officer's side
  const rsv = await reserveTry(c, h, "monitor");
  const res = await monitorConfirm(rsv.h, c.now, c.env.PEPPER, typeof c.body.code === "string" ? c.body.code : "", await pepperHash(c.env, "dev", c.deviceId));
  if (rsv.reserved && res.ok) await c.db.prepare("UPDATE handshakes SET tries_monitor=tries_monitor-1 WHERE id=? AND tries_monitor>0").bind(h.id).run(); // a right number gives its try back
  await hsSave(c, res.h, res.h); if (!res.ok) throw hsError(res.reason);
  if (res.complete) { await hsComplete(c, res.h, pid); return json({ ok: true, complete: true, flatNo: h.flatNo }); }
  return json({ ok: true, complete: false, waitingFor: "voter" });
});
route("GET", "/api/h/:token", async (c, m) => {
  let h = await hsByToken(c, m[1]!); { const ek = await c.db.prepare("SELECT wrapped_key FROM event_keys WHERE event_id=?").bind(h.eventId).first<{ wrapped_key: string | null }>(); if (ek && ek.wrapped_key === null) throw hsError("expired"); } /* the event key is destroyed (shredded or erased): write no fingerprint, name or token; the answer is the one for an expired link */ if (!c.deviceId) throw err(400, "device_required", "A device identifier is required.");
  if (!c.bid) throw err(400, "cookie_required", "Please allow cookies for this page, then open the link again."); // the browser cookie is what tells the officer's browser from the voter's
  const devH = await pepperHash(c.env, "dev", c.deviceId); const bidNow = c.bid || (c.newBid = randomHex(16)); const bidH = await pepperHash(c.env, "bid", bidNow);
  const row = await c.db.prepare("SELECT browser_hash FROM handshakes WHERE id=?").bind(h.id).first<{ browser_hash: string | null }>();
  const byDevice = !!h.deviceHash && h.deviceHash === devH, byCookie = !!c.bid && !!row?.browser_hash && row.browser_hash === bidH;
  if (!h.completedMs && c.bid && (await kvGet(c, "hsmon:" + h.id)) === bidH) throw hsError("same_device"); // the officer's own browser cannot open the voter's side
  if (h.completedMs) { // the same link opened again after check-in: recognise the person and put them back where they left
    if (!byDevice && !byCookie) throw err(403, "not_recognised", "This link was used on another phone. Ask the Attendance Officer to link this phone.");
    const tx = await Tx.load(c, h.eventId); const st = await tx.st(); const token = randomHex(32);
    if (!(await published(c, h.eventId))) await tx.add("session_resumed", { flat: h.flatNo }, { flatNo: h.flatNo, handshakeId: h.id, via: byDevice && byCookie ? "device_and_browser" : byDevice ? "device" : "browser_cookie", deviceChanged: !byDevice });
    await tx.commit([
      c.db.prepare("UPDATE sessions SET expires_ms=? WHERE kind='voter' AND event_id=? AND flat_no=? AND expires_ms>?").bind(c.now, h.eventId, h.flatNo, c.now), // the earlier session ends: one live session per voter
      c.db.prepare("INSERT INTO sessions(token_hash,event_id,person_id,flat_no,kind,voter_kind,device_hash,ua_hash,browser_hash,created_ms,expires_ms) VALUES(?,?,NULL,?,'voter',?,?,?,?,?,?)").bind(await pepperHash(c.env, "session", token), h.eventId, h.flatNo, h.kind, devH, (await pepperHash(c.env, "ua", c.req.headers.get("user-agent") ?? "")).slice(0, 24), row?.browser_hash ?? bidH, c.now, c.now + VOTER_TTL),
    ]);
    c.eventId = h.eventId; c.actor = { kind: "voter", ref: h.flatNo };
    return json({ resume: true, eventId: h.eventId, token, flatNo: h.flatNo, kind: h.kind, journey: journeyFor(await tx.st(), h.flatNo, c.now), recognisedBy: byDevice && byCookie ? "device_and_browser" : byDevice ? "device" : "browser_cookie" });
  }
  if (h.deviceHash && !byDevice && byCookie) h = { ...h, deviceHash: devH }; // same browser, device id was cleared: keep the person, adopt the new device id
  const res = openLink(h, c.now, devH, (await pepperHash(c.env, "ua", c.req.headers.get("user-agent") ?? "")).slice(0, 24), (await pepperHash(c.env, "ip", c.ip)).slice(0, 24));
  if (!res.ok) throw hsError(res.reason);
  h = res.h; await hsSave(c, h, res.h); if (!row?.browser_hash) await c.db.prepare("UPDATE handshakes SET browser_hash=? WHERE id=?").bind(bidH, h.id).run();
  const tx = await Tx.load(c, h.eventId); const st = await tx.st(); const codes = await hsCodes(c, h.id);
  let smsLink: string | null = null; // optional number check: the voter sends an SMS from their own phone to the OFFICER's phone (no cost to the platform)
  if (h.mobileFp) { try { const ph = (await contactOf(c, h.eventId, h.monitorPid)).phone.replace(/[^\d+]/g, ""); if (ph) smsLink = `sms:${ph}?body=${encodeURIComponent("AOA " + h.id.slice(3, 9))}`; } catch { /* no officer phone known */ } }
  return json({ eventId: h.eventId, flatNo: h.flatNo, society: st.created?.society.name, title: st.created?.title, voterCode: codes.voter, smsLink, termsVersion: TERMS_VERSION, termsRequired: !st.terms.has("flat:" + h.flatNo), voterConfirmed: !!h.voterConfirmedMs, expiresMs: h.expiresMs,
    instruction: "Say this code to the officer. Type the code shown on the officer's screen below." });
});
route("POST", "/api/h/:token/confirm", async (c, m) => {
  const h0 = await hsByToken(c, m[1]!); await rateLimit(c, "hs-voter", h0.id, 30, 600);
  if (!c.bid) throw err(400, "cookie_required", "Please allow cookies for this page, then open the link again.");
  if (await eventClosed(c, h0.eventId)) throw closedAttendance(); // after close nothing about attendance can be recorded
  const tx = await Tx.load(c, h0.eventId); const st = await tx.st(); const needTerms = !st.terms.has("flat:" + h0.flatNo); if (needTerms) await requireTerms(c);
  const rsv = await reserveTry(c, h0, "voter");
  const res = await voterConfirm(rsv.h, c.now, c.env.PEPPER, typeof c.body.code === "string" ? c.body.code : "", await pepperHash(c.env, "dev", c.deviceId));
  if (rsv.reserved && res.ok) await c.db.prepare("UPDATE handshakes SET tries_voter=tries_voter-1 WHERE id=? AND tries_voter>0").bind(h0.id).run();
  await hsSave(c, res.h, res.h); if (!res.ok) { if (res.reason === "wrong_code" && ((await c.db.prepare("SELECT tries_voter t FROM handshakes WHERE id=?").bind(h0.id).first<{ t: number }>())?.t ?? 0) >= HANDSHAKE_MAX_TRIES) { await tx.add("passcode_locked", { system: true }, { purpose: "handshake", subjectKind: "flat", subject: h0.flatNo }); await tx.commit(); } throw hsError(res.reason); }
  if (needTerms) { await tx.add("terms_accepted", { flat: h0.flatNo }, await termsEntry("flat", h0.flatNo)); await tx.commit(); }
  if (res.complete) { await hsComplete(c, res.h, res.h.monitorPid); return json({ ok: true, complete: true }); }
  return json({ ok: true, complete: false, waitingFor: "officer" });
});
route("GET", "/api/h/:token/status", async (c, m) => {
  const r = await c.db.prepare("SELECT * FROM handshakes WHERE link_hash=?").bind(await pepperHash(c.env, "hs-link", m[1]!)).first<any>(); if (!r) throw err(404, "no_handshake", "This link is not valid.");
  c.eventId = r.event_id; const h = await hsFrom(c, r);
  if (!c.bid) throw err(400, "cookie_required", "Please allow cookies for this page, then open the link again.");
  if ((await kvGet(c, "hsmon:" + h.id)) === (await pepperHash(c.env, "bid", c.bid))) throw hsError("same_device"); // the officer's own browser is never given the voter's session
  if (!h.deviceHash || h.deviceHash !== (await pepperHash(c.env, "dev", c.deviceId))) throw err(403, "wrong_device", "This link was opened on another phone.");
  if (h.completedMs && r.voter_token && ((await c.db.prepare("UPDATE handshakes SET voter_token=NULL WHERE id=? AND voter_token IS NOT NULL").bind(h.id).run())?.meta?.changes ?? 0) === 1) { return json({ state: "complete", token: await hsOpen(c, h.id, r.voter_token), flatNo: h.flatNo, kind: h.kind }); } // handed over once
  const state = h.voidedMs ? "replaced" : h.completedMs ? "complete" : h.expiresMs <= c.now ? "expired" : h.triesVoter >= HANDSHAKE_MAX_TRIES || h.triesMonitor >= HANDSHAKE_MAX_TRIES ? "dead" : h.voterConfirmedMs ? "waiting_for_officer" : "waiting_for_you";
  return json({ state, flatNo: h.flatNo });
});
route("POST", "/api/events/:id/handshakes/:hid/sms-confirm", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "mark_attendance"); const st = await tx.st();
  const r = await c.db.prepare("SELECT * FROM handshakes WHERE id=? AND event_id=?").bind(m[2]!, tx.eid).first<any>(); if (!r) throw err(404, "no_handshake", "No such handshake.");
  const h = await hsFrom(c, r); if (!h.mobileFp) throw err(409, "no_mobile", "No mobile number was entered when this handshake started.");
  const typed = str(c.body.senderNumber, "senderNumber", 8, 20);
  if ((await pepperHash(c.env, "mobile:" + tx.eid, typed.replace(/\D/g, "").slice(-10))) !== h.mobileFp) throw err(409, "number_differs", "The number on the SMS is not the number entered for this person.");
  await tx.add("mobile_confirmed", ENTRY_ACTOR(st, pid), { handshakeId: h.id, flatNo: h.flatNo, maskedMobile: h.mobileMasked ?? "", method: "sms_from_voter_phone" });
  await tx.commit([c.db.prepare("UPDATE handshakes SET sms_confirmed_ms=? WHERE id=?").bind(c.now, h.id)]); return json({ ok: true, maskedMobile: h.mobileMasked });
});

// ------------------------------------------------------------------------------------------------ printed ballot papers
async function paperPoint(c: Ctx, tx: Tx, pointId: string, forScan = false) {
  const st = await tx.st(); const pt = st.points.get(pointId); if (!pt) throw err(404, "unknown_point", "No such agenda point.");
  const rules = pt.frozen ?? st.rules!; const mode = (rules.params["ballot.mode"] as string) ?? "online";
  if (mode === "online") throw err(403, "online_only", "This event uses online ballots only.");
  if (pt.def.kind === "discussion" || !pt.def.secret) throw err(409, "paper_needs_secret", "Only secret ballot points can be voted on paper.");
  if (st.seals.has(pointId)) throw err(409, "box_sealed", "Counting for this point is finished.");
  if (!forScan && pt.state !== "open") throw err(409, "point_not_open", "Voting on this point is not open.");
  if (forScan && pt.state === "pending") throw err(409, "point_not_open", "Voting on this point has not opened.");
  return { st, pt, rules };
}
const reissueKey = (eid: string, pointId: string, flat: string) => `reissue:${eid}:${pointId}:${flat}`;
route("POST", "/api/events/:id/points/:pid/paper", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "issue_voter_code"); const { st, pt, rules } = await paperPoint(c, tx, m[2]!);
  const flatNo = flatStr(c.body.flatNo, "flatNo"); if (!st.attendance.has(flatNo)) throw err(409, "not_present", "Mark this flat present before giving out a paper ballot.");
  const flat = st.roll.find((f) => f.flatNo === flatNo)!; const weight = effectiveWeight(flat, !!rules.options.weightage);
  const kind = c.body.kind === "proxy" ? "proxy" : "official"; if (kind === "proxy" && !proxyAllowed(rules, 0).ok) throw err(403, "proxy_off", "Proxy voting is switched off for this event.");
  const had = st.ledger.get(m[2]!)?.has(flatNo); const allowance = parseInt((await c.db.prepare("SELECT v FROM kv_state WHERE k=?").bind(reissueKey(tx.eid, m[2]!, flatNo)).first<{ v: string }>())?.v ?? "0", 10);
  if (had && allowance < 1) throw err(409, "already_voted", "This flat has already received a ballot for this point.");
  const serial = newSerial(), token = await paperToken(c.env.PEPPER, tx.eid, m[2]!, serial, flatNo);
  const stmts: D1Stmt[] = [c.db.prepare("INSERT INTO paper_serials(serial,event_id,point_id,weight,kind) VALUES(?,?,?,?,?)").bind(serial, tx.eid, m[2]!, weight, kind)];
  if (!had) await tx.add("paper_issued", ENTRY_ACTOR(st, pid), { pointId: m[2]!, flatNo, kind }, (seq) => [c.db.prepare("INSERT INTO voter_ledger(event_id,point_id,flat_no,kind,open_choice_json,voted_ms,log_seq,channel) VALUES(?,?,?,?,NULL,?,?,'paper')").bind(tx.eid, m[2]!, flatNo, kind, c.now, seq)]);
  else { await tx.add("paper_reissued", ENTRY_ACTOR(st, pid), { pointId: m[2]!, flatNo }); stmts.push(c.db.prepare("UPDATE kv_state SET v=CAST(v AS INTEGER)-1 WHERE k=?").bind(reissueKey(tx.eid, m[2]!, flatNo))); }
  await tx.commit(stmts);
  const design = pt.def.design!; const layout = paperLayout({ options: pt.def.options, labels: pt.def.labels, maxChoices: pt.def.maxChoices, minChoices: pt.def.minChoices ?? 1 }, design, ballotInstruction(pt.def.minChoices ?? 1, pt.def.maxChoices), pt.def.title);
  return json({ serial, token, qrText: token, svg: renderPaperSvg(layout, token, design), layout, note: "Do not write the voter's name or flat on the paper. The serial is not stored with the flat." }, 201);
});
route("GET", "/api/events/:id/points/:pid/paper/preview", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "edit_setup"); const st = await tx.st(); const pt = st.points.get(m[2]!); if (!pt) throw err(404, "unknown_point", "No such agenda point.");
  const design = pt.def.design!; const layout = paperLayout({ options: pt.def.options, labels: pt.def.labels, maxChoices: pt.def.maxChoices, minChoices: pt.def.minChoices ?? 1 }, design, ballotInstruction(pt.def.minChoices ?? 1, pt.def.maxChoices), pt.def.title);
  return json({ svg: renderPaperSvg(layout, "SAMPLE.0000000000000000", design, { sample: true }), layout });
});
route("POST", "/api/events/:id/points/:pid/paper/void", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "issue_voter_code"); const { st } = await paperPoint(c, tx, m[2]!, true); const vreason = voidReason(c.body.reason);
  const tk = await parsePaperToken(c.env.PEPPER, tx.eid, m[2]!, c.body.token); if (!tk.ok) throw err(400, "bad_token", "This QR code is not a ballot paper of this vote.");
  const flatNo = flatStr(c.body.flatNo, "flatNo"); if (!st.ledger.get(m[2]!)?.has(flatNo)) throw err(409, "no_paper_for_flat", "That flat was not given a paper ballot.");
  if (!(await paperFlatOk(c.env.PEPPER, tx.eid, m[2]!, String(c.body.token), flatNo))) throw err(409, "paper_not_for_flat", "This paper was not given to that flat."); // a paper can only be voided for the flat it was printed for
  if (await c.db.prepare("SELECT 1 x FROM paper_marks WHERE serial=?").bind(tk.serial).first()) throw err(409, "already_handled", "This paper was already counted or voided.");
  await tx.add("paper_voided", ENTRY_ACTOR(st, pid), { pointId: m[2]!, flatNo });
  await tx.commit([c.db.prepare("INSERT INTO paper_marks(event_id,point_id,serial,kind,reason,image_sha256,by_pid,at_ms) VALUES(?,?,?,'voided',?,NULL,?,?)").bind(tx.eid, m[2]!, tk.serial, vreason, pid, c.now),
    c.db.prepare("INSERT INTO kv_state(k,v) VALUES(?,'1') ON CONFLICT(k) DO UPDATE SET v=CAST(v AS INTEGER)+1").bind(reissueKey(tx.eid, m[2]!, flatNo))]);
  return json({ ok: true, note: "Another paper may now be given to this flat." });
});
route("POST", "/api/events/:id/points/:pid/paper/scan", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "issue_voter_code"); await rateLimit(c, "paper-scan", tx.eid, 600, 60);
  const { pt } = await paperPoint(c, tx, m[2]!, true);
  const tk = await parsePaperToken(c.env.PEPPER, tx.eid, m[2]!, c.body.token); if (!tk.ok) throw err(400, "bad_token", "This QR code is not a ballot paper of this vote.");
  // the flat part of the QR is NOT checked here (no flat is known when papers are counted); counting stays safe because every serial can be counted only once (a UNIQUE serial in paper_marks); the flat binding of the paper is checked when a paper is voided
  const sr = await c.db.prepare("SELECT weight, kind FROM paper_serials WHERE serial=? AND point_id=? AND event_id=?").bind(tk.serial, m[2]!, tx.eid).first<{ weight: number; kind: string }>(); if (!sr) throw err(400, "bad_token", "This paper was not issued for this vote.");
  if (await c.db.prepare("SELECT 1 x FROM paper_marks WHERE serial=?").bind(tk.serial).first()) throw err(409, "already_handled", "This paper was already counted or voided.");
  const image = optStr(c.body.imageSha256, "imageSha256", 64); if (!/^[0-9a-f]{64}$/.test(image)) throw err(400, "image_required", "Every paper must be photographed: send the photo's SHA-256.");
  let raw = c.body.choices; if (c.body.marks !== undefined) { const mk = c.body.marks; if (!mk || typeof mk !== "object" || Array.isArray(mk)) throw err(400, "bad_ballot", "marks must list each box as true or false."); raw = Object.entries(mk).filter(([, v]) => v === true).map(([k]) => k); for (const [k, v] of Object.entries(mk)) if (!pt.def.options.includes(k) || typeof v !== "boolean") throw err(400, "bad_ballot", "That box is not on this ballot."); }
  const bc = validateBallot(pt.def as PointDef, raw);
  if (!bc.ok) { await c.db.prepare("INSERT INTO paper_marks(event_id,point_id,serial,kind,reason,image_sha256,by_pid,at_ms) VALUES(?,?,?,'invalid',?,?,?,?)").bind(tx.eid, m[2]!, tk.serial, bc.reason, image, pid, c.now).run(); return json({ result: "invalid", reason: bc.reason, note: "Recorded as an invalid ballot and not counted." }); }
  const receipt = await receiptOf(m[2]!, bc.choices, await hmacHex(c.env.PEPPER, ["aoa-rwa/paper-receipt/v1", tx.eid, m[2]!, tk.serial].join("|"))); /* audit Y: a private 256-bit nonce, so the receipt cannot be searched from the printed serial */
  await c.db.batch([
    c.db.prepare("INSERT INTO ballot_box(receipt_hash,event_id,point_id,choice_json,weight,kind) VALUES(?,?,?,?,?,?)").bind(receipt, tx.eid, m[2]!, JSON.stringify(bc.choices), sr.weight, sr.kind),
    c.db.prepare("INSERT INTO paper_marks(event_id,point_id,serial,kind,reason,image_sha256,by_pid,at_ms) VALUES(?,?,?,'counted',NULL,?,?,?)").bind(tx.eid, m[2]!, tk.serial, image, pid, c.now),
  ]);
  return json({ result: "counted", receipt, note: "The receipt is the fingerprint of this paper; it appears in the public list when counting finishes." }, 201);
});
/** Stats of the paper ballots of a point, from the pool and the marks. */
async function paperStats(c: Ctx, eid: string, pointId: string): Promise<{ serials: number; counted: number; invalid: number; voided: number; uncounted: number; imagesDigest: string } | null> {
  const S = (await c.db.prepare("SELECT COUNT(*) c FROM paper_serials WHERE point_id=? AND event_id=?").bind(pointId, eid).first<{ c: number }>())!.c; if (!S) return null;
  const rows = (await c.db.prepare("SELECT kind, image_sha256 FROM paper_marks WHERE point_id=? AND event_id=?").bind(pointId, eid).all<{ kind: string; image_sha256: string | null }>()).results;
  const n = (k: string) => rows.filter((r) => r.kind === k).length;
  return { serials: S, counted: n("counted"), invalid: n("invalid"), voided: n("voided"), uncounted: S - rows.length, imagesDigest: await sha256Hex(rows.map((r) => r.image_sha256 ?? "").filter(Boolean).sort().join("\n")) };
}
route("POST", "/api/events/:id/points/:pid/count/finish", async (c, m) => {
  const { tx, pid } = await staff(c, m[1]!, "close_event"); const st = await tx.st(); const pt = st.points.get(m[2]!);
  if (!pt || pt.state !== "closed") throw err(409, "point_not_closed", "Close voting on this point first."); if (st.seals.has(m[2]!)) throw err(409, "box_sealed", "Counting for this point is already finished.");
  await finishCount(c, tx, pid, m[2]!); await tx.commit(); return json({ ok: true, result: (await tx.st()).results.get(m[2]!) });
});

// ------------------------------------------------------------------------------------------------ languages and step guides
route("GET", "/api/languages", async () => json({ languages: LANGUAGES, coverage: coverage(), note: "English and Hindi are complete. The others cover the core words and fall back to English; they are drafts for a native reader to check." }));
route("GET", "/api/i18n/:lang", async (c, m) => { if (!isLang(m[1])) throw err(404, "no_language", "No such language."); return json({ lang: m[1], dir: LANGUAGES.find((l) => l.code === m[1])!.dir, dictionary: dictionary(m[1]!) }); });
route("GET", "/api/guide/:role", async (c, m) => {
  if (!["organizer", "host", "attendance_officer", "voter"].includes(m[1]!)) throw err(404, "no_role", "No such role.");
  const lang = isLang(c.url.searchParams.get("lang")) ? c.url.searchParams.get("lang")! : "en"; const steps = playbook(m[1] as any, lang);
  const eid = c.url.searchParams.get("event"); let current: string | null = null;
  if (eid && /^[0-9a-f]{32}$/.test(eid) && m[1] === "organizer") { const pr = progressOf(await (await Tx.load(c, eid)).st()); current = pr.currentId; return json({ role: m[1], lang, steps: steps.map((s) => ({ ...s, status: pr.steps.find((x) => x.id === s.id)?.status ?? "todo" })), current, percent: pr.percent }); }
  return json({ role: m[1], lang, steps, current });
});

// ------------------------------------------------------------------------------------------------ resume and evidence per person
async function lastSeen(c: Ctx, eid: string, flatNo: string) {
  const r = await c.db.prepare("SELECT route, at_ms, status FROM access_audit WHERE event_id=? AND actor_kind='voter' AND actor_ref=? AND phase='result' AND route NOT LIKE '/api/vote/resume%' ORDER BY id DESC LIMIT 1").bind(eid, flatNo).first<any>();
  return r ? { route: r.route, atMs: r.at_ms, status: r.status } : null;
}
route("GET", "/api/vote/resume", async (c) => {
  const s = await requireSession(c, "voter"); const st = await (await Tx.load(c, s.eventId!)).st();
  return json({ eventId: s.eventId, journey: journeyFor(st, s.flatNo!, c.now), lastSeen: await lastSeen(c, s.eventId!, s.flatNo!) });
});
/** Everything the system knows about one flat's participation, built from the log and the audit trail. */
async function flatEvidence(c: Ctx, tx: Tx, flatNo: string, full: boolean) {
  const eid = tx.eid, st = await tx.st();
  const ledger = (await c.db.prepare("SELECT l.point_id, l.voted_ms, l.channel, l.log_seq, l.kind FROM voter_ledger l WHERE l.event_id=? AND l.flat_no=? ORDER BY l.id").bind(eid, flatNo).all<any>()).results;
  const hs = (await c.db.prepare("SELECT id, kind, created_ms, completed_ms, voter_confirmed_ms, monitor_confirmed_ms, tries_voter, tries_monitor, sms_confirmed_ms, mobile_masked, device_hash, browser_hash, voided_ms FROM handshakes WHERE event_id=? AND flat_no=? ORDER BY created_ms").bind(eid, flatNo).all<any>()).results;
  const ses = (await c.db.prepare("SELECT created_ms, expires_ms, device_hash, browser_hash, voter_kind FROM sessions WHERE event_id=? AND flat_no=? AND kind='voter' ORDER BY created_ms").bind(eid, flatNo).all<any>()).results;
  const att = (await c.db.prepare("SELECT at_ms, mode, method, marked_by, independent, log_seq FROM attendance WHERE event_id=? AND flat_no=? ORDER BY id").bind(eid, flatNo).all<any>()).results;
  const devs = [...new Set([...hs, ...ses].map((x) => (x.device_hash as string | null)?.slice(0, 24)).filter(Boolean))] as string[], bids = [...new Set([...hs, ...ses].map((x) => (x.browser_hash as string | null)?.slice(0, 24)).filter(Boolean))] as string[];
  const q = "SELECT * FROM access_audit WHERE event_id=? AND phase='result' AND (actor_ref=? " + (devs.length ? `OR dev_idx IN (${devs.map(() => "?").join(",")}) ` : "") + (bids.length ? `OR bid_idx IN (${bids.map(() => "?").join(",")}) ` : "") + ") ORDER BY id LIMIT 800";
  const rows = (await c.db.prepare(q).bind(eid, flatNo, ...devs, ...bids).all<any>()).results;
  const key = await auditKey(c, eid).then((k) => k.key).catch(() => null);
  const decode = async (r: any) => { try { if (!r.ct || (r.key_scope !== "event" && eid !== "platform")) return null; const k = r.key_scope === "event" ? await eventKey(c, eid) : await deriveKey32(c.env.MASTER_SECRET, "platform-audit"); return JSON.parse(await aesDecrypt(k, r.ct, "audit|" + eid)); } catch { return null; } };
  void key;
  const view = (d: any) => (!d ? { erased: true } : full ? d : { ip: maskIp(d.ip), device: String(d.device ?? "").slice(0, 6) + "...", browserSession: d.browserSession ? String(d.browserSession).slice(0, 4) + "..." : null, browser: String(d.ua ?? "").split(/[ /]/)[0], country: d.network?.country ?? null });
  const activity = []; const byLogSeq = new Map<number, any>();
  const erasedEv = await eventKey(c, eid).then(() => false).catch(() => true);
  for (const r of rows) { const a = erasedEv ? { id: r.id, atMs: r.at_ms, method: r.method, route: r.route, actor: r.actor_kind, status: r.status, logSeq: r.log_seq, erased: true } : { id: r.id, atMs: r.at_ms, method: r.method, route: r.route, actor: r.actor_kind, status: r.status, logSeq: r.log_seq, ipFingerprint: r.ip_idx.slice(0, 8), deviceFingerprint: r.dev_idx.slice(0, 8), browserSessionFingerprint: r.bsid_idx?.slice(0, 8) ?? null, browserCookieFingerprint: r.bid_idx?.slice(0, 8) ?? null, ...view(await decode(r)) }; activity.push(a); if (r.log_seq && r.route === "/api/vote/cast" && r.status === 201) byLogSeq.set(r.log_seq, a); }
  const journey = journeyFor(st, flatNo, c.now);
  const voted = ledger.map((l) => { const p = st.points.get(l.point_id)!; return { pointId: l.point_id, number: p?.def.number, title: p?.def.title, secret: !!p?.def.secret, votedMs: l.voted_ms, channel: l.channel, kind: l.kind, logSeq: l.log_seq, castRequest: byLogSeq.get(l.log_seq) ?? null, choice: p && !p.def.secret ? (st.ledger.get(l.point_id)?.get(flatNo)?.choices ?? null) : "secret ballot: never recorded with the person" }; });
  const sh = (h: string | null) => (h ? h.slice(0, 8) : null);
  return {
    flatNo, journey, statement: voted.length ? `Flat ${flatNo} is recorded as having voted on ${voted.map((v) => "point " + v.number).join(", ")}.` : `Flat ${flatNo} has not voted on any point yet.`,
    attendance: att.map((a) => ({ atMs: a.at_ms, mode: a.mode, method: a.method, independent: !!a.independent, logSeq: a.log_seq })),
    handshakes: hs.map((h) => ({ id: h.id, kind: h.kind, createdMs: h.created_ms, voterConfirmedMs: h.voter_confirmed_ms, monitorConfirmedMs: h.monitor_confirmed_ms, completedMs: h.completed_ms, voidedMs: h.voided_ms, wrongTries: { voter: h.tries_voter, officer: h.tries_monitor }, mobileConfirmed: !!h.sms_confirmed_ms, ...(erasedEv ? { erased: true } : { mobile: h.mobile_masked, deviceFingerprint: sh(h.device_hash), browserFingerprint: sh(h.browser_hash) }) })),
    sessions: ses.map((x) => ({ createdMs: x.created_ms, endedOrExpiresMs: x.expires_ms, kind: x.voter_kind, ...(erasedEv ? { erased: true } : { deviceFingerprint: sh(x.device_hash), browserFingerprint: sh(x.browser_hash) }) })),
    voted, activity,
    photos: await Promise.all((await c.db.prepare("SELECT id, mime, sha256, size, ct, captured_ms, server_ms, geo_error, flags, by_pid, checks_json, log_seq, flat_no FROM attendance_evidence WHERE event_id=? AND flat_no=? ORDER BY id").bind(eid, flatNo).all<any>()).results.map(async (x) => { const o = await openPhotoCt(c, eid, x.flat_no, x.sha256, x.ct); const g = o?.g ?? null; return { id: x.id, mime: x.mime, sha256: x.sha256, size: x.size, takenAtMs: x.captured_ms, savedAtMs: x.server_ms, place: g && g.lat !== null ? { lat: g.lat, lon: g.lon, accuracyM: g.accuracyM } : null, placeError: x.geo_error, networkPlace: g && g.netLat !== null ? { lat: g.netLat, lon: g.netLon } : null, flags: String(x.flags).split(","), takenBy: erasedEv ? null : x.by_pid, checks: x.checks_json ? JSON.parse(x.checks_json) : null, logSeq: x.log_seq, url: `/api/events/${eid}/attendance/photos/${x.id}` }; })),
    resumes: tx.entries.filter((e) => e.entry.type === "session_resumed" && (e.entry.payload as any).flatNo === flatNo).map((e) => ({ seq: e.entry.seq, atMs: e.entry.ts, via: (e.entry.payload as any).via, deviceChanged: (e.entry.payload as any).deviceChanged })),
  };
}
route("GET", "/api/vote/me", async (c) => {
  const s = await requireSession(c, "voter"); const tx = await Tx.load(c, s.eventId!); return json(await flatEvidence(c, tx, s.flatNo!, false));
});
route("GET", "/api/events/:id/flats/:flat/evidence", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "read_contacts"); return json(await flatEvidence(c, tx, decFlat(m[2]!), false)); // shortened addresses and ids for office-bearers
});
route("GET", "/api/super/events/:id/flats/:flat/dossier", async (c, m) => {
  await requireSession(c, "super"); const tx = await Tx.load(c, m[1]!); const reason = publicReason(c.url.searchParams.get("reason")); const flat = decFlat(m[2]!);
  await tx.add("platform_action", { system: true }, { action: "dossier_read", reason, flatNo: flat }, (seq) => [c.db.prepare("INSERT INTO super_admin_actions(at_ms,actor_hash,action,event_id,reason,log_seq) VALUES(?,?,?,?,?,?)").bind(c.now, "super", "dossier_read", tx.eid, reason, seq)]);
  await tx.commit(); return json(await flatEvidence(c, tx, flat, true)); // full values; the viewing is on the public page
});

// ------------------------------------------------------------------------------------------------ voter
route("POST", "/api/vote/login", async (c) => {
  const eid = str(c.body.eventId, "eventId", 10, 64), flatNo = flatStr(c.body.flatNo, "flatNo"), code = typeof c.body.code === "string" ? c.body.code : "";
  // a hall full of voters shares one Wi-Fi address, so the per-address limit is generous; guessing is stopped by the per-passcode lock (5 tries) and the per-address+flat limit
  await rateLimit(c, "vote-ip", c.ip, 400, 600); await rateLimit(c, "vote-ipflat", c.ip + "|" + flatNo, 20, 600); if (!(await bump(c, "vote-event-all", eid, 3000, 600))) console.error("townhall: heavy voter sign-in traffic on one event"); // alert threshold only; the per-address limits above are the refusal
  await checkTurnstile(c, c.body.turnstile);
  c.eventId = eid;
  const ptx = await Tx.load(c, eid); const pst = await ptx.st(); const needTerms = !pst.terms.has("flat:" + flatNo);
  if (needTerms) await requireTerms(c); // before the code is used up
  const res = await guardedVerify(c, "voter", eid + "|" + flatNo, { store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: eid, purpose: "voter", subject: flatNo, code, nowMs: c.now }, { t1: 10, t2: 100, daily: 20, alert: async () => { const st = await (await Tx.load(c, eid)).st(); const org = [...st.people.values()].find((p) => p.roles.includes("organizer")); if (org) { const ct = await contactOf(c, eid, org.pid); await sendMail(c, ct.email, "Voter sign-in attempts", "Someone is trying to guess a voter code for flat " + flatNo + ". No action is needed unless it was you. Give the voter a new code at the desk.\n", [], "alert"); } } });
  if (!res.ok) {
    if (res.lockedNow && !(await published(c, eid))) { const tx = await Tx.load(c, eid).catch(() => null); if (tx) { await tx.add("passcode_locked", { system: true }, { purpose: "voter", subjectKind: "flat", subject: flatNo }); await tx.commit(); } }
    throw err(401, "invalid_code", "That code did not work. Ask the person at the desk for a new one.");
  }
  if (needTerms && !(await published(c, eid))) { await ptx.add("terms_accepted", { flat: flatNo }, await termsEntry("flat", flatNo)); await ptx.commit(); }
  const kind = (await c.db.prepare("SELECT kind FROM passcodes WHERE id=?").bind(res.row.id).first<{ kind: string }>())?.kind ?? "official";
  const token = await createSession(c, { kind: "voter", eventId: eid, personId: null, flatNo }, VOTER_TTL);
  await c.db.prepare("UPDATE sessions SET voter_kind=? WHERE token_hash=?").bind(kind, await pepperHash(c.env, "session", token)).run();
  return json({ token, flatNo, kind });
});
route("GET", "/api/vote/points", async (c) => {
  const s = await requireSession(c, "voter"); const st = await (await Tx.load(c, s.eventId!)).st();
  return json({ eventId: s.eventId, flatNo: s.flatNo, points: st.pointOrder.map((id) => st.points.get(id)!).filter((p) => p.state === "open").map((p) => ({ pointId: p.def.pointId, number: p.def.number, title: p.def.title, body: p.def.body, kind: p.def.kind, options: p.def.options, maxChoices: p.def.maxChoices, secret: p.def.secret, endsMs: p.endsMs, labels: p.def.labels, minChoices: p.def.minChoices ?? 1, design: p.def.design, instruction: ballotInstruction(p.def.minChoices ?? 1, p.def.maxChoices), voted: !!st.ledger.get(p.def.pointId)?.has(s.flatNo!) })) });
});
const lockNumber = async (c: Ctx, tokenHash: string, pointId: string, choices: string[], nonce: string) => String(1000 + (parseInt((await pepperHash(c.env, "votelock", `${tokenHash}:${pointId}:${[...choices].sort().join("|")}:${nonce}`)).slice(0, 8), 16) % 9000));
/** Step 1 of locking: the voter's ballot is checked and shown back; a 4-digit number appears on the screen and must be typed into the cast call. Nothing is recorded yet. */
route("POST", "/api/vote/prepare", async (c) => {
  const s = await requireSession(c, "voter"); await rateLimit(c, "vote-prepare", s.tokenHash, 60, 60);
  const tx = await Tx.load(c, s.eventId!); const st = await tx.st(); const pointId = str(c.body.pointId, "pointId", 4, 64); const flatNo = s.flatNo!;
  const d = canVote(st, flatNo, pointId, c.now); if (!d.ok) throw err(d.code === "already_voted" ? 409 : 403, d.code, d.message);
  const pt = st.points.get(pointId)!; const rules = pt.frozen ?? st.rules!; if (!rules.options.vote_lock_code) throw err(409, "lock_off", "Locking is not switched on for this event; cast the ballot directly.");
  let rawChoices = c.body.choices;
  if (c.body.marks !== undefined) { const mk = c.body.marks; if (!mk || typeof mk !== "object" || Array.isArray(mk)) throw err(400, "bad_ballot", "The ticks could not be read."); for (const k of Object.keys(mk)) if (!pt.def.options.includes(k)) throw err(400, "bad_ballot", "That option is not on the ballot."); rawChoices = Object.entries(mk).filter(([, v]) => v === true).map(([k]) => k); }
  const bc = validateBallot(pt.def as PointDef, rawChoices); if (!bc.ok) throw err(400, "bad_ballot", "That ballot is not valid. " + (bc as any).reason);
  const nonce = randomHex(8); const exp = c.now + 5 * 60_000; const code = await lockNumber(c, s.tokenHash, pointId, bc.choices, nonce);
  await kvSet(c, `vl:${s.tokenHash}:${pointId}`, JSON.stringify({ nonce, exp, tries: 0 }));
  return json({ review: bc.choices.map((id) => ({ id, label: pt.def.labels?.[id] ?? id })), lockCode: code, expiresMs: exp, message: "Check your choice. To lock your vote, type this 4-digit number and press Cast." });
});
route("POST", "/api/vote/cast", async (c) => {
  const s = await requireSession(c, "voter"); await rateLimit(c, "vote-cast", s.tokenHash, 60, 60);
  const tx = await Tx.load(c, s.eventId!); const st = await tx.st(); const pointId = str(c.body.pointId, "pointId", 3, 40), flatNo = s.flatNo!;
  const d = canVote(st, flatNo, pointId, c.now);
  if (!d.ok) {
    if (["already_voted", "window_ended", "not_present", "point_closed"].includes(d.code) && st.points.has(pointId)) { await tx.add("vote_rejected", { flat: flatNo }, { pointId, flatNo, reason: d.code }); await tx.commit().catch(() => {}); }
    throw err(d.code === "already_voted" ? 409 : 403, d.code, d.message);
  }
  const pt = st.points.get(pointId)!;
  if (((pt.frozen ?? st.rules)?.params["ballot.mode"] ?? "online") === "printed") throw err(403, "printed_only", "This vote is on printed ballot papers only.");
  let rawChoices = c.body.choices;
  if (c.body.marks !== undefined) { // checkbox form: ticked = yes (selected), not ticked = no (not selected)
    const mk = c.body.marks; if (!mk || typeof mk !== "object" || Array.isArray(mk)) throw err(400, "bad_ballot", "marks must list each box as true or false.");
    for (const [k, v] of Object.entries(mk)) { if (!pt.def.options.includes(k)) throw err(400, "bad_ballot", "That box is not on this ballot."); if (typeof v !== "boolean") throw err(400, "bad_ballot", "Each box must be ticked (true) or not ticked (false)."); }
    rawChoices = Object.entries(mk).filter(([, v]) => v === true).map(([k]) => k);
  }
  const bc = validateBallot(pt.def as PointDef, rawChoices); if (!bc.ok) throw err(400, "bad_ballot", "That ballot is not valid: " + bc.reason);
  const rules = pt.frozen ?? st.rules!; const flat = st.roll.find((f) => f.flatNo === flatNo)!; const weight = effectiveWeight(flat, !!rules.options.weightage);
  if (rules.options.vote_lock_code) { // the voter reviewed the ballot and typed the 4-digit number shown to them: only then is it cast
    const raw = await kvGet(c, `vl:${s.tokenHash}:${pointId}`); const given = String(c.body.lockCode ?? "");
    if (!raw) throw err(409, "lock_required", "Review your ballot and lock it first: press Review, then type the 4-digit number shown.");
    const pre = JSON.parse(raw) as { nonce: string; exp: number; tries: number };
    if (c.now > pre.exp) throw err(410, "lock_expired", "That lock has expired. Review your ballot again.");
    if (pre.tries >= 5) throw err(429, "lock_too_many", "Too many wrong numbers. Review your ballot again.");
    // the number is recomputed from the ballot and a server secret, so nothing stored links this voter to a choice
    if (given !== (await lockNumber(c, s.tokenHash, pointId, bc.choices, pre.nonce))) { pre.tries++; await kvSet(c, `vl:${s.tokenHash}:${pointId}`, JSON.stringify(pre)); throw err(400, "wrong_lock_code", `That number is not right, or the ballot is not the one you reviewed. ${5 - pre.tries} tries left.`); }
    await kvSet(c, `vl:${s.tokenHash}:${pointId}`, ""); // used up (an empty value counts as no lock)
  }
  const kind = ((await c.db.prepare("SELECT voter_kind FROM sessions WHERE token_hash=?").bind(s.tokenHash).first<{ voter_kind: string }>())?.voter_kind === "proxy") ? "proxy" : "official";
  if (pt.def.secret) {
    const nonce = randomHex(16); const receipt = await receiptOf(pointId, bc.choices, nonce);
    await tx.add("vote_recorded", { flat: flatNo }, { pointId, flatNo, kind }, (seq) => [
      c.db.prepare("INSERT INTO voter_ledger(event_id,point_id,flat_no,kind,open_choice_json,voted_ms,log_seq) VALUES(?,?,?,?,NULL,?,?)").bind(tx.eid, pointId, flatNo, kind, c.now, seq),
      c.db.prepare("INSERT INTO ballot_box(receipt_hash,event_id,point_id,choice_json,weight,kind) VALUES(?,?,?,?,?,?)").bind(receipt, tx.eid, pointId, JSON.stringify(bc.choices), weight, kind)]);
    await tx.commit(); return json({ recorded: true, receipt, nonce, note: "Keep this code. After voting closes you can find the receipt in the public list." }, 201);
  }
  await tx.add("vote_cast_open", { flat: flatNo }, { pointId, flatNo, kind, choices: bc.choices }, (seq) => [c.db.prepare("INSERT INTO voter_ledger(event_id,point_id,flat_no,kind,open_choice_json,voted_ms,log_seq) VALUES(?,?,?,?,?,?,?)").bind(tx.eid, pointId, flatNo, kind, JSON.stringify(bc.choices), c.now, seq)]);
  await tx.commit(); return json({ recorded: true }, 201);
});

// ------------------------------------------------------------------------------------------------ super console (read-only plus logged support actions)
const superHash = (c: Ctx) => pepperHash(c.env, "super", c.env.SUPER_EMAIL ?? "").then((h) => h.slice(0, 16));
route("POST", "/api/super/request", async (c) => {
  // 0.3.9: one limit per IP for asking, one for trying, and a lock per TARGET (the platform sign-in itself): however many addresses an attacker uses, asking for a new code (which voids the old one and resets its tries) is limited as a whole.
  await rateLimit(c, "super-req-ip", c.ip, 6, 600); await rateLimit(c, "super-req-ip-h", c.ip, 12, 3600); if (!(await bump(c, "super-req-all-h", await subjEpoch(c, "platform-super"), 60, 3600))) console.error("townhall: many console code requests"); // over everybody this is only an alert threshold; per-client caps refuse, and the owner has the break-glass route
  await checkTurnstile(c, c.body.turnstile); // with the keys set this never fails open; without them it is a deploy-gate item (CHANGELOG)
  if (c.env.SUPER_EMAIL && !mailConfigured(c.env)) throw mailDown();
  // 0.3.9: the owner's email address is the second factor. EVERY request does the same work: it reads the owner mail pool, writes one counter (a dummy key when the address does not match) and compares in constant time; for a match the code is issued and mailed AFTER the answer (waitUntil), so the answer and its speed are the same either way.
  const given = typeof c.body.email === "string" ? c.body.email.normalize("NFC").trim().toLowerCase() : "";
  const gh = await pepperHash(c.env, "super-email", given), wh = await pepperHash(c.env, "super-email", (c.env.SUPER_EMAIL ?? "").normalize("NFC").trim().toLowerCase());
  const match = !!c.env.SUPER_EMAIL && given.length > 3 && sameSecret(gh, wh);
  const poolOk = !c.env.SUPER_EMAIL || (await mailQuotaLeft(c, "owner"));
  const ownerDev = !!c.deviceId && (await kvGet(c, "trusted-super:" + (await pepperHash(c.env, "trusted-super", c.deviceId)))) !== null; // a device that has signed in to the console before
  const cool = await bump(c, match ? "super-mail" : "super-mail-dummy", await subjEpoch(c, "platform-super"), 1, 600); // at most one code mail per 10 minutes whoever asks
  const dayOk = ownerDev || (await bump(c, match && cool ? "super-mail-day" : "super-mail-day-dummy", "platform-super", 4, 86400)); // only a request that really gets a mail counts toward the 4 // a caller that is not a known owner device gets at most 4 code mails a day, so someone who learns the owner's address cannot use up the owner pool
  const firstInWindow = cool && dayOk;
  if (!c.env.SUPER_EMAIL) await platformAlert(c, "super_email_missing", "SUPER_EMAIL is not set, so the console cannot send codes (deploy-gate setting)");
  else if (match && !poolOk) await platformAlert(c, "owner_mail_pool_exhausted", "the owner mail pool is used up; a console code could not be sent and the live code was left as it is"); // BEFORE issuing: a live code is never voided unless a new one is really sent
  if (match && poolOk && firstInWindow) {
    await defer(c, async () => {
      const { code, voidedIds, row: sRow } = await issuePasscode({ store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: "platform", purpose: "super_login", subject: "super", nowMs: c.now, ttlMs: LOGIN_TTL_MS, newId: () => newId("pc_") });
      try { await sendMail(c, c.env.SUPER_EMAIL!, "Console code", `Your console code is ${code}. It works once for 15 minutes.\n`, [], "owner"); }
      catch (e) { await restoreCodes(c, voidedIds, sRow.id); await platformAlert(c, "console_code_not_mailed", "the console code could not be mailed (" + String((e as any)?.code ?? e).slice(0, 60) + "); the earlier code was kept"); }
    });
  }
  return json({ sent: true });
});
route("POST", "/api/super/verify", async (c) => {
  await rateLimit(c, "super-ver-ip", c.ip, 6, 600); await checkTurnstile(c, c.body.turnstile);
  const res = await guardedVerify(c, "super", "platform-super", { store: new D1PasscodeStore(c.db), pepper: c.env.PEPPER, eventId: "platform", purpose: "super_login", subject: "super", code: typeof c.body.code === "string" ? c.body.code : "", nowMs: c.now }, { t1: 6, t2: 60, daily: 10, alert: async () => { if (c.env.SUPER_EMAIL) await sendMail(c, c.env.SUPER_EMAIL, "Console sign-in attempts", "Someone is trying to guess the console code. No action is needed unless it was you. Ask for a new code to sign in; only a new code will work now.\n", [], "owner"); } });
  if (!res.ok || !c.env.SUPER_EMAIL) throw err(401, "invalid_code", "That code did not work.");
  await sendMail(c, c.env.SUPER_EMAIL, "Console sign-in", `A console sign-in just succeeded (${new Date(c.now).toISOString()}).\n`, [], "owner").catch(() => {});
  if (c.deviceId) await kvSet(c, "trusted-super:" + (await pepperHash(c.env, "trusted-super", c.deviceId)), "1");
  return json({ token: await createSession(c, { kind: "super", eventId: null, personId: null, flatNo: null }, 2 * 3600_000) });
});
route("GET", "/api/super/overview", async (c) => {
  const s = await requireSession(c, "super"); await rateLimit(c, "super-read", s.tokenHash, 60, 60);
  const events = (await c.db.prepare("SELECT e.id, e.kind, e.title, e.pack_id, e.created_ms, so.name society, (SELECT status FROM event_status WHERE event_id=e.id ORDER BY id DESC LIMIT 1) status, (SELECT MAX(seq) FROM log_entries WHERE event_id=e.id) head_seq FROM events e JOIN societies so ON so.id=e.society_id ORDER BY e.created_ms DESC LIMIT 200").all()).results;
  const payments = (await c.db.prepare("SELECT payment_id, event_id, state, mode, amount_minor, at_ms FROM payments ORDER BY id DESC LIMIT 200").all()).results;
  const mail = await mailsToday(c); const limit = mailLimit(c.env);
  const storage = await c.db.prepare("SELECT (SELECT COUNT(*) FROM log_entries) log_entries, (SELECT COUNT(*) FROM private_evidence) evidence, (SELECT COALESCE(SUM(LENGTH(ct)),0) FROM private_evidence) evidence_bytes, (SELECT COUNT(*) FROM events) events").first();
  const anchors = (await c.db.prepare("SELECT event_id, head_seq, kind, at_ms FROM anchors ORDER BY id DESC LIMIT 50").all()).results;
  return json({ events, payments, mail: { today: mail, dailyLimit: limit, quotaReached: !(await mailQuotaLeft(c)) }, storage, anchors, health: { ok: true, testMode: c.env.TEST_MODE === "1" } });
});
route("POST", "/api/super/events/:id/suspend", async (c, m) => {
  const s = await requireSession(c, "super"); void s; const tx = await Tx.load(c, m[1]!); const st = await tx.st(); const reason = publicReason(c.body.reason);
  if (st.status !== "setup" && st.status !== "agenda_published") throw err(409, "not_future", "Only an event that has not started can be suspended.");
  const who = await superHash(c);
  await tx.add("platform_action", { system: true }, { action: "suspend", reason }, (seq) => [c.db.prepare("INSERT INTO super_admin_actions(at_ms,actor_hash,action,event_id,reason,log_seq) VALUES(?,?,?,?,?,?)").bind(c.now, who, "suspend", tx.eid, reason, seq)]);
  await tx.add("event_suspended", { system: true }, { reason }, (seq) => [statusStmt(c, tx.eid, "suspended", seq)]);
  await tx.commit(); return json({ ok: true });
});
route("GET", "/api/super/events/:id/audit", async (c, m) => {
  await requireSession(c, "super"); const tx = await Tx.load(c, m[1]!); const reason = publicReason(c.url.searchParams.get("reason"));
  await tx.add("platform_action", { system: true }, { action: "audit_read", reason }, (seq) => [c.db.prepare("INSERT INTO super_admin_actions(at_ms,actor_hash,action,event_id,reason,log_seq) VALUES(?,?,?,?,?,?)").bind(c.now, "super", "audit_read", tx.eid, reason, seq)]);
  await tx.commit(); return json({ rows: await readAudit(c, tx.eid, true) }); // every full read is itself on the public page
});
route("POST", "/api/super/payments/reconcile", async (c) => {
  await requireSession(c, "super"); const pid = str(c.body.paymentId, "paymentId", 3, 40), note = publicReason(c.body.note, 3);
  const p = await c.db.prepare("SELECT event_id, amount_minor, currency, mode FROM payments WHERE payment_id=? ORDER BY id DESC LIMIT 1").bind(pid).first<any>(); if (!p) throw err(404, "no_payment", "No such payment.");
  // 0.3.9: the reconcile is written to the event's log (a platform_action is accepted even after the report is published) and keeps the payment's own mode instead of "test".
  const tx = await Tx.load(c, p.event_id); const who = await superHash(c);
  await tx.add("platform_action", { system: true }, { action: "reconcile", reason: note }, (seq) => [
    c.db.prepare("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms) VALUES(?,?,'reconciled',?,NULL,?,?,?,?,?)").bind(pid, p.event_id, p.mode === "live" ? "live" : "test", p.amount_minor, p.currency, note, seq, c.now),
    c.db.prepare("INSERT INTO super_admin_actions(at_ms,actor_hash,action,event_id,reason,log_seq) VALUES(?,?,?,?,?,?)").bind(c.now, who, "reconcile", p.event_id, note, seq)]);
  await tx.commit();
  return json({ ok: true });
});
/** Break-glass for the owner (x-internal-secret): starts every guess and re-issue counter of one subject from zero. Body: {"kind":"console"} or {"eventId","personId"} or {"eventId","flatNo"}. Documented in the CHANGELOG. */
route("POST", "/api/internal/unlock", async (c) => {
  if (!c.env.INTERNAL_SECRET || !sameSecret(c.req.headers.get("x-internal-secret"), c.env.INTERNAL_SECRET)) throw err(404, "not_found", "Not found.");
  const b = c.body ?? {}; const key = b.kind === "console" ? "platform-super" : typeof b.eventId === "string" && typeof b.personId === "string" ? b.eventId + "|" + b.personId : typeof b.eventId === "string" && typeof b.flatNo === "string" ? b.eventId + "|" + b.flatNo : null;
  if (!key) throw err(400, "bad_unlock", "Say what to unlock: the console, a person or a flat.");
  await kvSet(c, "epoch:" + key, String(Number((await kvGet(c, "epoch:" + key)) ?? "0") + 1)); return json({ unlocked: true });
});
/** Why this exists: a staff reset starts the guess counters (and so the 24-hour guess budget) from zero. Without a cap, one account could reset again and again and so guess without limit.
 *  So each subject (a person or a flat) can be reset by staff at most 3 times in any sliding 24 hours. A refused reset changes nothing and gives the refused try back, so the window does not grow longer. The owner's break-glass route (/api/internal/unlock) is not capped.
 *  The request is still in the access audit like every request, refused ones included (the 429 is the result row). */
async function capStaffResets(c: Ctx, subject: string, what: "sign-in" | "voter code"): Promise<void> {
  const t = await reserveSliding(c, "staff-unlock", subject, 3, 24, true);
  if (t.over) {
    // the real wait: the oldest hour of use leaves the sliding 24 hours 24 hours after it started
    const oldest = (await c.db.prepare("SELECT MIN(bucket) b FROM rate_limits WHERE k=? AND bucket>=? AND n>0").bind(t.k, t.bucket - 23).first<{ b: number | null }>())?.b ?? t.bucket;
    const wait = Math.max(1, Math.ceil(((oldest + 24) * 3_600_000 - c.now) / 1000));
    await refundAttempt(c, t); throw err(429, "too_many_resets", `This ${what} was already unlocked 3 times in the last 24 hours. Try again later, or ask the platform owner to unlock it.`, { retryAfterSec: wait });
  }
}
/** Staff reset: the Organizer or a Host starts the guess and request counters of a person of THEIR OWN event from zero (audited like every request). If the Organizer is the one locked out, another Host or the owner's break-glass does it. */
route("POST", "/api/events/:id/people/:pid/unlock", async (c, m) => {
  const { tx, pid: by } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st(); const target = st.people.get(m[2]!); if (!target) throw err(404, "no_person", "No such person.");
  // The Organizer is never unlocked by staff (a Host could reset the Organizer for ever): the owner's break-glass does that. Only the GUESS counters are reset, never the code-request budget.
  if (target.roles.includes("organizer")) throw err(403, "not_allowed", "Only the platform owner can unlock the Organizer.");
  await capStaffResets(c, tx.eid + "|" + m[2]!, "sign-in"); // at most 3 resets per person per 24 hours
  const key = tx.eid + "|" + m[2]!; await kvSet(c, "epoch:g:" + key, String(Number((await kvGet(c, "epoch:g:" + key)) ?? "0") + 1));
  try { if (!(await bump(c, "unlock-mail", tx.eid + "|" + m[2]!, 1, 3600))) throw 0; /* one unlock mail per person per hour */ const ct = await contactOf(c, tx.eid, m[2]!); await sendMail(c, ct.email, "Your sign-in was unlocked", "Your sign-in was unlocked by the event team. If you did not expect this, tell the Organizer.\n", [], "alert"); } catch { /* the access audit still has the reset */ }
  void by; return json({ unlocked: true });
});
/** Staff reset for a FLAT's voter code: the Organizer or a Host of that event starts the guess counters of that flat from zero. Nothing is mailed (a flat has no mailbox of its own); the request is in the access audit like every request. */
/** Sign-out: the session of the bearer token ends now (staff, voter or console). */
route("POST", "/api/auth/logout", async (c) => {
  const bearer = /^Bearer ([0-9a-f]{64})$/.exec(c.req.headers.get("authorization") ?? ""); if (!bearer) throw err(401, "not_signed_in", "You are not signed in.");
  await c.db.prepare("UPDATE sessions SET expires_ms=? WHERE token_hash=? AND expires_ms>?").bind(c.now, await pepperHash(c.env, "session", bearer[1]!), c.now).run(); return json({ ok: true });
});
route("POST", "/api/events/:id/flats/:flat/unlock", async (c, m) => {
  const { tx } = await staff(c, m[1]!, "read_contacts"); const st = await tx.st(); const flatNo = decFlat(m[2]!); if (!st.roll.some((x) => x.flatNo === flatNo)) throw err(404, "no_flat", "That flat is not on the list.");
  await capStaffResets(c, tx.eid + "|" + flatNo, "voter code"); // at most 3 resets per flat per 24 hours
  const key = tx.eid + "|" + flatNo; await kvSet(c, "epoch:g:" + key, String(Number((await kvGet(c, "epoch:g:" + key)) ?? "0") + 1)); return json({ unlocked: true });
});
route("POST", "/api/internal/anchor", async (c) => {
  if (!c.env.INTERNAL_SECRET || !sameSecret(c.req.headers.get("x-internal-secret"), c.env.INTERNAL_SECRET)) throw err(404, "not_found", "Not found.");
  const live = (await c.db.prepare("SELECT event_id FROM event_status s WHERE id=(SELECT MAX(id) FROM event_status WHERE event_id=s.event_id) AND status='live'").all<{ event_id: string }>()).results;
  let n = 0;
  for (const r of live) {
    const tx = await Tx.load(c, r.event_id); const head = tx.entries.at(-1)!;
    const se = await tx.add("anchor", { system: true }, { headSeq: head.entry.seq, headHash: head.hash });
    await tx.commit([c.db.prepare("INSERT INTO anchors(event_id,head_seq,head_hash,kind,sig,at_ms) VALUES(?,?,?,'daily',?,?)").bind(r.event_id, head.entry.seq, head.hash, se.sig, c.now)]); n++;
  }
  return json({ anchored: n });
});

// ------------------------------------------------------------------------------------------------ entry point
/** localhost, 127.0.0.1, ::1 and *.localhost: the only hosts where TEST_MODE may run (it marks events paid on request and keeps login codes in plain text). */
const isLocalHost = (h: string) => h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1" || h.endsWith(".localhost");
export async function handle(req: Request, env: Env, now = Date.now(), ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  const url = new URL(req.url);
  try {
    if (req.method === "DELETE") throw err(405, "no_delete", "Nothing can be deleted here.");
    if (req.method === "OPTIONS") return new Response(null, { status: 204 });
    const hit = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
    if (!hit) throw err(404, "not_found", "Not found.");
    // 0.3.9: fail closed. Without PEPPER, MASTER_SECRET, SIGNING_KEY and INTERNAL_SECRET every route that needs them answers 503 (names are logged, never values).
    if (!/^\/api\/(health|terms|schema|packs)(\/|$)/.test(url.pathname)) { const miss = missingSecrets(env); if (miss.length) { console.error("townhall: missing secrets: " + miss.join(",")); throw err(503, "not_configured", "This service is not available right now. Please try again later."); } if (env.TEST_MODE === "1" && (env.RESEND_API_KEY || !isLocalHost(url.hostname) || (!!env.PUBLIC_ORIGIN && !isLocalHost((() => { try { return new URL(env.PUBLIC_ORIGIN!).hostname; } catch { return "bad.invalid"; } })())))) { console.error("townhall: TEST_MODE is on together with a real mail provider: refusing to run"); throw err(503, "not_configured", "This service is not available right now. Please try again later."); } }
    const body = await readBody(req, url.pathname.endsWith("/roll/import") && /^Bearer\s+[A-Za-z0-9._~+\/=-]{16,}$/.test(req.headers.get("authorization") ?? "") ? 9_000_000 : url.pathname.endsWith("/attendance/photo") && /^Bearer\s+[A-Za-z0-9._~+\/=-]{16,}$/.test(req.headers.get("authorization") ?? "") ? 600_000 : 65_536);
    const dev = req.headers.get("x-device-id") ?? (url.pathname === "/api/pay/webhook" && req.headers.get("x-razorpay-signature") ? "razorpay-forwarder-0001" : ""); // the webhook is HMAC-signed and has no browser: it needs no device id from the forwarder
    const c: Ctx = { req, env, db: env.DB, now, url, ip: (req.headers.get("cf-connecting-ip") ?? "local").slice(0, 64), body, deviceId: DEVICE_RE.test(dev) ? dev : "", bsid: /^[A-Za-z0-9_-]{8,64}$/.test(req.headers.get("x-browser-session") ?? "") ? req.headers.get("x-browser-session")! : "", bid: /(?:^|;\s*)tw_bid=([0-9a-f]{32})/.exec(req.headers.get("cookie") ?? "")?.[1] ?? "", client: sanitizeClient(req.headers.get("x-client-info")), cf: pickCf(req) };
    if (ctx) c.wait = (p) => ctx.waitUntil(p);
    if (!c.bid && url.pathname.startsWith("/api/")) c.newBid = randomHex(16); // every browser gets its (server-issued) browser cookie with its first answer
    if (req.method !== "GET") await rateLimit(c, "any-ip", c.ip, 600, 60); else await rateLimit(c, "read-ip", c.ip, 240, 60);
    c.eventId = /\/api\/(?:events|r|vote)\/([0-9a-f]{32})/.exec(url.pathname)?.[1] ?? (typeof body.eventId === "string" && /^[0-9a-f]{32}$/.test(body.eventId) ? body.eventId : undefined);
    if (!c.eventId) { const hm = /^\/api\/h\/([^/]+)/.exec(url.pathname); if (hm) { const hr = await env.DB.prepare("SELECT event_id FROM handshakes WHERE link_hash=?").bind(await pepperHash(env, "hs-link", hm[1]!)).first<{ event_id: string }>().catch(() => null); if (hr) c.eventId = hr.event_id; } } // a handshake link belongs to an event: audit it under that event's key
    const bearer = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get("authorization") ?? "");
    if (bearer) { const sr = await env.DB.prepare("SELECT kind, person_id, flat_no, event_id FROM sessions WHERE token_hash=? AND expires_ms>?").bind(await pepperHash(env, "session", bearer[1]!), now).first<any>(); if (sr) { c.actor = { kind: sr.kind, ref: sr.person_id ?? sr.flat_no ?? sr.kind }; c.eventId ??= sr.event_id ?? undefined; } }
    const mustAudit = req.method !== "GET" || !!bearer || url.pathname.startsWith("/api/h/") || env.AUDIT_PUBLIC_READS === "1";
    if (mustAudit) {
      // mandatory: every action carries a device identifier and an IP address, and is audited BEFORE it is processed
      if (!c.deviceId) { try { await writeAudit(c, "result", 400); } catch { /* nothing more to do */ } throw err(400, "device_required", "This action needs a device identifier (header x-device-id, 16 to 64 letters or digits)."); }
      try { c.auditId = await writeAudit(c, "request", null); } catch (e2) { console.error("audit write failed", String(e2)); throw err(503, "audit_unavailable", "We cannot record this action right now, so it was not carried out. Please try again."); }
    }
    let res: Response; let status = 500;
    try { res = await hit.h(c, url.pathname.match(hit.re)!); status = res.status; }
    catch (e3: any) { status = e3 instanceof ApiError ? e3.status : String(e3?.message ?? "").startsWith("log payload not masked") ? 400 : 500; if (mustAudit) await writeAudit(c, "result", status).catch(() => {}); throw e3; }
    if (mustAudit) await writeAudit(c, "result", status).catch((e4) => console.error("audit result failed", String(e4)));
    if (c.newBid) res.headers.append("set-cookie", `tw_bid=${c.newBid}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`); // recognises this browser when the same link is opened again
    secureHeaders(res);
    return res;
  } catch (e: any) {
    if (e instanceof ApiError) return json({ error: e.code, message: e.message, ...e.extra }, e.status);
    if (String(e?.message ?? "").startsWith("log payload not masked")) return json({ error: "contains_personal_data", message: "Please remove email addresses and phone numbers from the text you typed." }, 400);
    console.error("api error", String(e?.stack ?? e));
    return json({ error: "server_error", message: "Something went wrong on our side. Please try again." }, 500);
  }
}
export { CUSTOM_WORLD_PACK, extractData, sha256Hex, maskPhone, mailLimit };

