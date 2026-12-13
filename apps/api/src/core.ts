// Shared plumbing for the Pages Function: environment, D1 shapes, HTTP helpers, rate limits, sessions, mail, Turnstile, the log transaction.
import {
  appendEntry, flatProblem, scanPublic, hex, hmacHex, publicKeyFromPrivate, replayLog, sha256Hex, randomHex, MemoryPasscodeStore,
  type Actor, type EventState, type Json, type PasscodeRow, type PasscodeStore, type Purpose, type SignedEntry,
} from "../../../packages/engine/src";

export interface D1Stmt { bind(...v: unknown[]): D1Stmt; run(): Promise<any>; all<T = any>(): Promise<{ results: T[] }>; first<T = any>(): Promise<T | null> }
export interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<any[]> }
export interface Attachment { filename: string; content: Uint8Array; contentType: string }
export interface Mailer { name: string; send(to: string, subject: string, text: string, attachments?: Attachment[]): Promise<boolean> }

export interface Env {
  DB: D1;
  /** Ed25519 private key, PKCS8 base64url. The ONLY signing secret. */
  SIGNING_KEY: string;
  /** HMAC pepper for passcodes, blind indexes, rate-limit keys and session tokens. */
  PEPPER: string;
  /** Master secret that wraps the per-event data keys of the private store. */
  MASTER_SECRET: string;
  SUPER_EMAIL?: string; INTERNAL_SECRET?: string;
  /** "1" only in local/test. Enables the Turnstile stub token and the test payment confirm. Payments are TEST-only in this build. */
  TEST_MODE?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string; // DEC-P06-010: the check is on only when both the site key and the secret are set
  RESEND_API_KEY?: string; MAIL_FROM?: string; MAIL_DAILY_LIMIT?: string;
  /** Injected mailers (local file stub, second provider). */
  MAILER?: Mailer; MAILER2?: Mailer; MAIL_OWNER_RESERVE?: string; MAIL_CREATE_POOL?: string; MAIL_ALERT_POOL?: string; MAIL_NOTICE_POOL?: string; SECRET_MIN_ROLL?: string; CREATE_PER_ADDRESS?: string;
  RAZORPAY_WEBHOOK_SECRET?: string; OWNER_LEDGER_KEY?: string; GRIEVANCE_NAME?: string; GRIEVANCE_EMAIL?: string; PAY_SERVICE_KEY?: string; PAY_SERVICE_URL?: string; PAY_SITE?: string; PAY_WEBHOOK_SECRET?: string;
  PUBLIC_ORIGIN?: string;
  /** "1" = also write an audit row for anonymous reads of public pages (off by default: public data, read-heavy). */
  AUDIT_PUBLIC_READS?: string;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}
export const err = (status: number, code: string, message: string, extra?: Record<string, unknown>) => new ApiError(status, code, message, extra);

export const json = (o: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

export interface Ctx { wait?: (p: Promise<unknown>) => void; req: Request; env: Env; db: D1; now: number; url: URL; ip: string; body: any; deviceId: string; bsid: string; bid: string; client: Record<string, string | number | boolean>; cf: Record<string, string | number> | null; newBid?: string; auditId?: number; eventId?: string; actor?: { kind: string; ref: string | null }; lastSeq?: number }

export async function readBody(req: Request, max = 65_536): Promise<any> {
  if (req.method === "GET" || req.method === "HEAD") return {};
  const cl = Number(req.headers.get("content-length") ?? NaN); if (Number.isFinite(cl) && cl > max * 4) throw err(413, "too_large", "That request is too big."); /* refuse an announced huge body before reading it */
  const t = await req.text();
  if (t.length > max) throw err(413, "too_large", "That request is too big.");
  if (!t) return {};
  try { const v = JSON.parse(t); if (v === null || typeof v !== "object") throw 0; Object.defineProperty(v, "__raw", { value: t, enumerable: false }); return v; } catch { throw err(400, "bad_json", "The request body must be JSON."); }
}

// ---- small validators ----
export const str = (v: unknown, name: string, min = 1, max = 200): string => {
  if (typeof v !== "string") throw err(400, "bad_" + name.replace(/\s+/g, "_"), `${name} is required.`);
  const s = v.normalize("NFC").trim();
  if (s.length < min || s.length > max) throw err(400, "bad_" + name.replace(/\s+/g, "_"), `${name} must be ${min} to ${max} characters.`);
  return s;
};
export const optStr = (v: unknown, name: string, max = 200): string => (v === undefined || v === null || v === "" ? "" : str(v, name, 0, max));
export const int = (v: unknown, name: string, min = 0, max = 1e12): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw err(400, "bad_" + name, `${name} must be a whole number.`);
  return v;
};
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
export const email = (v: unknown): string => { const s = str(v, "email", 3, 254).toLowerCase(); if (!EMAIL_RE.test(s)) throw err(400, "bad_email", "That e-mail address does not look right."); return s; };

export const newId = (prefix: string, bytes = 8) => prefix + randomHex(bytes);

// ---- keys ----
let pubCache = new Map<string, string>();
export async function publicKey(env: Env): Promise<{ publicKey: string; kid: string }> {
  if (typeof env.SIGNING_KEY !== "string" || !env.SIGNING_KEY) throw err(503, "not_configured", "This service is not available right now. Please try again later.");
  let pk = pubCache.get(env.SIGNING_KEY);
  if (!pk) { pk = await publicKeyFromPrivate(env.SIGNING_KEY); pubCache.set(env.SIGNING_KEY, pk); }
  return { publicKey: pk, kid: (await sha256Hex(pk)).slice(0, 16) };
}
export const pepperHash = (env: Env, label: string, value: string) => {
  // 0.3.9: a missing pepper must never become the text "undefined" (fail closed).
  if (typeof env.PEPPER !== "string" || !env.PEPPER) throw err(503, "not_configured", "This service is not available right now. Please try again later.");
  return sha256Hex(`${env.PEPPER}|${label}|${value}`);
};
/** 0.3.9: the four secrets every route needs. A missing one is a set-up fault: the API answers 503 rather than working with a weak or empty secret. Names only, never values. */
export const REQUIRED_SECRETS = ["PEPPER", "MASTER_SECRET", "SIGNING_KEY", "INTERNAL_SECRET"] as const;
export const missingSecrets = (env: Env): string[] => REQUIRED_SECRETS.filter((k) => typeof (env as unknown as Record<string, unknown>)[k] !== "string" || !(env as unknown as Record<string, string>)[k]);

// ---- rate limits (fixed windows, keys are salted hashes) ----
export async function rateLimit(c: Ctx, kind: string, value: string, limit: number, windowSec: number): Promise<void> {
  const k = (await pepperHash(c.env, "rl:" + kind, value)).slice(0, 32);
  const bucket = Math.floor(c.now / (windowSec * 1000));
  await c.db.prepare("INSERT INTO rate_limits(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1").bind(k, bucket).run();
  const row = await c.db.prepare("SELECT n FROM rate_limits WHERE k=? AND bucket=?").bind(k, bucket).first<{ n: number }>();
  if ((row?.n ?? 0) > limit) throw err(429, "rate_limited", "Too many tries. Please wait a little and try again.", { retryAfterSec: windowSec });
}

// ---- failure counter that survives re-issue of a code (0.3.9, audit B1/B2/B3) ----
// A new code voids the old one and resets ITS tries, so tries alone cannot stop guessing. This counter is per SUBJECT (a person, a flat, the platform sign-in) and is never cleared by a new code.
// An attempt is RESERVED first with one atomic upsert (parallel guesses each take their own slot; none can read a stale count) and given back only when the code was right.
export interface AttemptToken { k: string; bucket: number; over?: boolean }
export async function reserveAttempt(c: Ctx, kind: string, subject: string, limit: number, windowSec = 3600, soft = false): Promise<AttemptToken> {
  // a TRUE sliding window: the window is cut into 6 parts and the last 6 parts are summed, so nothing can pass twice the limit at a boundary
  const k = (await pepperHash(c.env, "fail:" + kind, subject)).slice(0, 32); const step = Math.max(60, Math.floor(windowSec / 6)); const bucket = Math.floor(c.now / (step * 1000));
  await c.db.prepare("INSERT INTO rate_limits(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1").bind(k, bucket).run();
  const sum = await c.db.prepare("SELECT COALESCE(SUM(n),0) s FROM rate_limits WHERE k=? AND bucket>=? AND bucket<=?").bind(k, bucket - 5, bucket).first<{ s: number }>();
  const over = (sum?.s ?? 0) > limit;
  if (over && !soft) throw err(429, "rate_limited", "Too many tries. Please wait a little and try again.", { retryAfterSec: windowSec });
  return { k, bucket, over };
}
/** Counts one use and says whether it is still within the limit (never throws): used for caps that must slow things down but never reveal who exists. */
export async function bump(c: Ctx, kind: string, value: string, limit: number, windowSec = 3600): Promise<boolean> {
  const k = (await pepperHash(c.env, "bump:" + kind, value)).slice(0, 32); const bucket = Math.floor(c.now / (windowSec * 1000));
  await c.db.prepare("INSERT INTO rate_limits(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1").bind(k, bucket).run();
  return ((await c.db.prepare("SELECT n FROM rate_limits WHERE k=? AND bucket=?").bind(k, bucket).first<{ n: number }>())?.n ?? 0) <= limit;
}
/** A SLIDING window of `hours` hourly buckets (no midnight doubling): this hour's use plus the previous hours'. */
export async function reserveSliding(c: Ctx, kind: string, subject: string, limit: number, hours = 24, soft = false): Promise<AttemptToken> {
  const k = (await pepperHash(c.env, "fail:" + kind, subject)).slice(0, 32); const bucket = Math.floor(c.now / 3_600_000);
  await c.db.prepare("INSERT INTO rate_limits(k,bucket,n) VALUES(?,?,1) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1").bind(k, bucket).run();
  const s = await c.db.prepare("SELECT COALESCE(SUM(n),0) s FROM rate_limits WHERE k=? AND bucket>=? AND bucket<=?").bind(k, bucket - hours + 1, bucket).first<{ s: number }>();
  const over = (s?.s ?? 0) > limit;
  if (over && !soft) throw err(429, "rate_limited", "Too many tries. Please wait a little and try again.", { retryAfterSec: 3600 });
  return { k, bucket, over };
}
export async function refundAttempt(c: Ctx, t: AttemptToken): Promise<void> { await c.db.prepare("UPDATE rate_limits SET n=n-1 WHERE k=? AND bucket=? AND n>0").bind(t.k, t.bucket).run(); }

// ---- turnstile: fails closed when its keys are set; with no keys it is SKIPPED (DEC-P06-010, a documented deploy-gate risk) ----
export async function checkTurnstile(c: Ctx, token: unknown): Promise<void> {
  const t = typeof token === "string" ? token : "";
  // DEC-P06-010 (keeps the live rule of voter-list, FChecklist/voter-list 2614edc, src/auth.ts):
  // "not set up = no check". The check is on only when BOTH the site key and the secret are set.
  // Production has neither today, so sign-in works as it does live.
  if (!c.env.TURNSTILE_SECRET || !c.env.TURNSTILE_SITE_KEY) return;
  {
    try {
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `secret=${encodeURIComponent(c.env.TURNSTILE_SECRET)}&response=${encodeURIComponent(t)}&remoteip=${encodeURIComponent(c.ip)}` });
      const d: any = await r.json(); if (d?.success === true) return;
    } catch { /* fall through: closed */ }
    throw err(403, "turnstile", "Please complete the check and try again.");
  }
}

// ---- mail: interface, quota counter, second-provider slot ----
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const mailLimit = (env: Env) => Math.max(1, parseInt(env.MAIL_DAILY_LIMIT ?? "90", 10) || 90);

class ResendMailer implements Mailer {
  name = "resend";
  constructor(private key: string, private from: string) {}
  async send(to: string, subject: string, text: string, attachments: Attachment[] = []) {
    const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
    try { const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${this.key}`, "content-type": "application/json" }, signal: AbortSignal.timeout(10_000), body: JSON.stringify({ from: this.from, to: [to], subject, text, ...(attachments.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: b64(a.content) })) } : {}), headers: { "Auto-Submitted": "auto-generated" } }) }); return r.ok; } catch { return false; }
  }
}
/** Local stub: the mail stays in mail_outbox so tests and a developer can read it. Never used when a real provider is configured. */
class OutboxMailer implements Mailer {
  name = "outbox";
  constructor(private db: D1, private now: number) {}
  async send(to: string, subject: string, text: string, attachments: Attachment[] = []) {
    const note = attachments.map((a) => `\n[attachment ${a.filename} ${a.contentType} ${a.content.length} bytes]`).join("");
    await this.db.prepare("INSERT INTO mail_outbox(to_addr,subject,body,at_ms,sent,provider) VALUES(?,?,?,?,1,'outbox')").bind(to, subject, text + note, this.now).run(); return true;
  }
}
export async function mailsToday(c: Ctx): Promise<Array<{ provider: string; n: number }>> {
  return (await c.db.prepare("SELECT provider, n FROM mail_counter WHERE day=?").bind(dayOf(c.now)).all<{ provider: string; n: number }>()).results;
}
// Why: every page of the app shows the small mark १३९ at the top centre (see apps/api/public/*/index.html). The same mark goes at the top of every outgoing mail, so a person knows the mail is from Townhall.
// The three characters are written as code points (U+0967 U+0969 U+096F) so the file itself does not depend on how the editor shows Devanagari digits.
export const MAIL_MARK = "१३९";
/** Puts the mark on the first line of a mail body. There is no shared helper for this in the repo, so this is the one place it is done. */
export function markedMailBody(text: string): string {
  return MAIL_MARK + "\n" + text;
}

/** Sends one mail through the first provider with quota left. Over quota everywhere -> 503 mail_quota_reached (shown in the super console). */
/** 0.3.9: true when a real mail provider (or an injected one) is set, or when TEST_MODE is on (the local outbox is for tests only). */
export const mailConfigured = (env: Env): boolean => !!(env.MAILER || (env.RESEND_API_KEY && (env.MAIL_FROM || env.TEST_MODE === "1")) || env.TEST_MODE === "1"); // 0.3.9: the sender address is required in production (no placeholder sender)
/** 0.3.9: part of the daily mail quota is reserved for the owner (console codes, payment alerts), so voter or anonymous traffic can never starve it. */
export const ownerMailReserve = (env: Env) => (mailLimit(env) < 40 ? 0 : Math.min(Math.max(0, parseInt(env.MAIL_OWNER_RESERVE ?? "10", 10) || 0), Math.floor(mailLimit(env) / 4))); // a tiny limit (tests, trials) has no reserved pools
/** Event creation has its OWN small pool (anyone can start an event with any address, so it must not be able to starve sign-in mail). */
export const createMailReserve = (env: Env) => (mailLimit(env) < 40 ? 0 : Math.min(Math.max(0, parseInt(env.MAIL_CREATE_POOL ?? "10", 10) || 0), Math.floor(mailLimit(env) / 4)));
/** Security alerts (someone is guessing a code, a sign-in was unlocked) have their OWN small pool: they can never starve sign-in code mail. */
export const alertMailReserve = (env: Env) => (mailLimit(env) < 40 ? 0 : Math.min(Math.max(0, parseInt(env.MAIL_ALERT_POOL ?? "10", 10) || 0), Math.floor(mailLimit(env) / 4)));
/** Member notices (a title or place change mailed to up to 500 holders) have their OWN pool, so one edit can never starve the sign-in codes of the Organizer and Hosts. */
export const noticeMailReserve = (env: Env) => (mailLimit(env) < 40 ? 0 : Math.min(Math.max(0, parseInt(env.MAIL_NOTICE_POOL ?? "30", 10) || 0), Math.floor(mailLimit(env) / 4)));
export type MailPool = "owner" | "staff" | "create" | "alert" | "notice";
/** The counter row and the daily limit of one pool at one provider. With no reserves (tiny limits) every pool shares the whole limit. */
export function poolInfo(env: Env, pool: MailPool, provider: string): { key: string; limit: number } {
  const L = mailLimit(env); let o = ownerMailReserve(env), cr = createMailReserve(env), al = alertMailReserve(env), nt = noticeMailReserve(env);
  // the sign-in pool keeps at least a quarter of the day; the four reserves share the rest, scaled down when they would not fit, so the pools never add up to more than the day's limit
  const room = L - Math.ceil(L / 4), sum = o + cr + al + nt; if (sum > room && sum > 0) { const k = Math.max(0, room) / sum; o = Math.floor(o * k); cr = Math.floor(cr * k); al = Math.floor(al * k); nt = Math.floor(nt * k); }
  if (pool === "notice" && nt > 0) return { key: provider + ":notice", limit: nt };
  if (pool === "alert" && al > 0) return { key: provider + ":alert", limit: al };
  if (pool === "owner" && o > 0) return { key: provider + ":owner", limit: o };
  if (pool === "create" && cr > 0) return { key: provider + ":create", limit: cr };
  return { key: provider, limit: L - o - cr - al - nt };
}
export async function sendMail(c: Ctx, to: string, subject: string, text: string, attachments: Attachment[] = [], pool: MailPool = "staff"): Promise<void> {
  // 0.3.9: in production with no mail provider nothing is stored (the outbox would hold a login code in plain text) and the caller gets a neutral error.
  if (!mailConfigured(c.env)) throw err(503, "mail_unavailable", "We cannot send e-mail right now. Please try again later.");
  // Why: the mark is added here, once, so no caller can forget it. Mail is plain text, so the mark is plain text too.
  const body = markedMailBody(text);
  const providers: Mailer[] = [];
  if (c.env.MAILER) providers.push(c.env.MAILER);
  else if (c.env.RESEND_API_KEY) providers.push(new ResendMailer(c.env.RESEND_API_KEY, c.env.MAIL_FROM ?? "Townhall <noreply@example.com>"));
  else providers.push(new OutboxMailer(c.db, c.now));
  if (c.env.MAILER2) providers.push(c.env.MAILER2);
  const day = dayOf(c.now);
  let attempted = false; for (const p of providers) {
    const { key, limit } = poolInfo(c.env, pool, p.name);
    if (limit <= 0) continue;
    // audit Z1 (N1): the slot is taken BEFORE sending with one conditional statement, so concurrent requests can never go over the pool; it is given back if the provider refuses
    const got = await c.db.prepare("INSERT INTO mail_counter(day,provider,n) VALUES(?,?,1) ON CONFLICT(day,provider) DO UPDATE SET n=n+1 WHERE n<?").bind(day, key, limit).run();
    if ((got?.meta?.changes ?? 0) !== 1) continue;
    attempted = true;
    let sent = false;
    try { sent = await p.send(to, subject, body, attachments); } catch { sent = false; } finally { if (!sent) await c.db.prepare("UPDATE mail_counter SET n=n-1 WHERE day=? AND provider=? AND n>0").bind(day, key).run(); } // the slot always goes back when nothing was sent
    if (sent) return;
  }
  if (attempted) throw err(503, "mail_provider_failed", "We cannot send e-mail right now. Please try again later."); // a provider refused the mail: not a quota problem
  throw err(503, "mail_quota_reached", "We cannot send e-mail right now (daily limit reached). Please try again tomorrow.");
}
export async function mailQuotaLeft(c: Ctx, pool: MailPool = "staff"): Promise<boolean> {
  if (!mailConfigured(c.env)) return false;
  const day = dayOf(c.now);
  const rows = await mailsToday(c);
  const used = (p: string) => rows.find((r) => r.provider === p)?.n ?? 0;
  const names = [c.env.MAILER?.name ?? (c.env.RESEND_API_KEY ? "resend" : "outbox"), ...(c.env.MAILER2 ? [c.env.MAILER2.name] : [])].map((n) => ({ n, ...poolInfo(c.env, pool, n) }));
  void day; return names.some((x) => used(x.key) < x.limit);
}

// ---- passcode store on D1 ----
const toRow = (r: any): PasscodeRow => ({ id: r.id, eventId: r.event_id, purpose: r.purpose, subject: r.subject, hash: r.hash, uniqHash: r.uniq_hash, issuedMs: r.issued_ms, expiresMs: r.expires_ms, tries: r.tries, lockedUntilMs: r.locked_until_ms, usedMs: r.used_ms, voidedMs: r.voided_ms, issuedBy: r.issued_by });
export class D1PasscodeStore implements PasscodeStore {
  constructor(private db: D1) {}
  async forSubject(e: string, p: Purpose, s: string) { return (await this.db.prepare("SELECT * FROM passcodes WHERE event_id=? AND purpose=? AND subject=? ORDER BY issued_ms, rowid").bind(e, p, s).all()).results.map(toRow); }
  async uniqueTaken(e: string, p: Purpose, u: string, now: number) { return !!(await this.db.prepare("SELECT 1 x FROM passcodes WHERE event_id=? AND purpose=? AND uniq_hash=? AND used_ms IS NULL AND voided_ms IS NULL AND expires_ms>?").bind(e, p, u, now).first()); }
  async insert(r: PasscodeRow) { await this.db.prepare("INSERT INTO passcodes(id,event_id,purpose,subject,hash,uniq_hash,issued_ms,expires_ms,tries,locked_until_ms,used_ms,voided_ms,issued_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(r.id, r.eventId, r.purpose, r.subject, r.hash, r.uniqHash, r.issuedMs, r.expiresMs, r.tries, r.lockedUntilMs, r.usedMs, r.voidedMs, r.issuedBy).run(); }
  /** Single use, atomically: only one of several parallel correct guesses can claim the row. */
  async claim(r: PasscodeRow) { return ((await this.db.prepare("UPDATE passcodes SET used_ms=? WHERE id=? AND used_ms IS NULL").bind(r.usedMs, r.id).run())?.meta?.changes ?? 0) === 1; }
  async save(r: PasscodeRow) { await this.db.prepare("UPDATE passcodes SET tries=?, locked_until_ms=?, used_ms=?, voided_ms=? WHERE id=?").bind(r.tries, r.lockedUntilMs, r.usedMs, r.voidedMs, r.id).run(); }
}
export { MemoryPasscodeStore };

// ---- sessions ----
export interface Session { tokenHash: string; kind: "staff" | "voter" | "super"; eventId: string | null; personId: string | null; flatNo: string | null }
export async function createSession(c: Ctx, s: { kind: Session["kind"]; eventId: string | null; personId: string | null; flatNo: string | null }, ttlMs: number): Promise<string> {
  const token = randomHex(32);
  const h = await pepperHash(c.env, "session", token);
  await c.db.prepare("INSERT INTO sessions(token_hash,event_id,person_id,flat_no,kind,created_ms,expires_ms) VALUES(?,?,?,?,?,?,?)").bind(h, s.eventId, s.personId, s.flatNo, s.kind, c.now, c.now + ttlMs).run();
  return token;
}
export async function requireSession(c: Ctx, kind: Session["kind"]): Promise<Session> {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(c.req.headers.get("authorization") ?? "");
  if (!m) throw err(401, "not_signed_in", "Please sign in.");
  const h = await pepperHash(c.env, "session", m[1]!);
  const r = await c.db.prepare("SELECT * FROM sessions WHERE token_hash=? AND kind=? AND expires_ms>?").bind(h, kind, c.now).first<any>();
  if (!r) throw err(401, "not_signed_in", "Please sign in again.");
  if (r.device_hash) { // bound session: this phone (device id) or this browser (server-issued cookie) must be the one that was linked
    const sameDevice = !!c.deviceId && (await pepperHash(c.env, "dev", c.deviceId)) === r.device_hash;
    const sameBrowser = !!c.bid && !!r.browser_hash && (await pepperHash(c.env, "bid", c.bid)) === r.browser_hash;
    if (!sameDevice && !sameBrowser) throw err(403, "wrong_device", "This session belongs to another phone. Ask the Attendance Officer to link this phone.");
  }
  return { tokenHash: h, kind: r.kind, eventId: r.event_id, personId: r.person_id, flatNo: r.flat_no };
}

// ---- the log transaction ----
export const insertEntry = (db: D1, se: SignedEntry) => db.prepare("INSERT INTO log_entries(event_id,seq,hash,prev_hash,entry_json,sig) VALUES(?,?,?,?,?,?)").bind(se.entry.eid, se.entry.seq, se.hash, se.entry.prev, JSON.stringify(se.entry), se.sig);
export async function loadEntries(db: D1, eid: string): Promise<SignedEntry[]> {
  const rows = (await db.prepare("SELECT entry_json, hash, sig FROM log_entries WHERE event_id=? ORDER BY seq").bind(eid).all<{ entry_json: string; hash: string; sig: string }>()).results;
  return rows.map((r) => ({ entry: JSON.parse(r.entry_json), hash: r.hash, sig: r.sig }));
}

/** One atomic write: new log entries (each signed on top of the previous) + the record rows that belong to them, in a single D1 batch. */
/** audit AG2: flat numbers written to the log (the roll, a check-in ...) are not free text: they are checked by flatStr and are allowed through the phone scan, so a roll with a flat numbered 7000123456 saves. */
const flatNumbersIn = (p: any): string[] => { const out: string[] = []; if (p && typeof p === "object") { if (typeof p.flatNo === "string") out.push(p.flatNo); if (typeof p.subject === "string" && p.subjectKind === "flat") out.push(p.subject); if (Array.isArray(p.flats)) for (const f of p.flats) if (f && typeof f.flatNo === "string") out.push(f.flatNo); if (p.diff && typeof p.diff === "object") for (const k of ["addedFlats", "removedFlats"]) if (Array.isArray(p.diff[k])) for (const f of p.diff[k]) { const v = typeof f === "string" ? f : f && typeof f.flatNo === "string" ? f.flatNo : ""; if (v) out.push(v); } if (Array.isArray(p.refs)) for (const r of p.refs) if (typeof r === "string" && r.startsWith("f:")) out.push(r.slice(2)); } return out.filter((x) => x.length > 0 && !flatProblem(x)); };
export class Tx {
  entries: SignedEntry[]; stmts: D1Stmt[] = []; state!: EventState; private dirty = true;
  constructor(public c: Ctx, public eid: string, entries: SignedEntry[]) { this.entries = entries; }
  static async load(c: Ctx, eid: string): Promise<Tx> {
    const e = await loadEntries(c.db, eid);
    if (!e.length) throw err(404, "no_event", "No such event.");
    const tx = new Tx(c, eid, e); await tx.refresh(); return tx;
  }
  /** For a brand new event (no entries yet). */
  static fresh(c: Ctx, eid: string) { const tx = new Tx(c, eid, []); return tx; }
  async refresh() { this.state = await replayLog(this.entries); this.dirty = false; return this.state; }
  async st(): Promise<EventState> { return this.dirty ? this.refresh() : this.state; }
  async add(type: string, actor: Actor, payload: Record<string, Json>, rows: (seq: number) => D1Stmt[] = () => []): Promise<SignedEntry> {
    // every entry carries a keyed fingerprint of the IP address and device that caused it (never the values; includes eid+seq so entries cannot be linked to each other publicly)
    if (this.c.deviceId) payload = { ...payload, acc: await hmacHex(this.c.env.PEPPER, ["acc", this.eid, this.nextSeq, this.c.ip, this.c.deviceId].join("|")) };
    const se = await appendEntry({ eid: this.eid, prev: this.entries.at(-1) ?? null, type, actor, payload, ts: this.c.now, privateKey: this.c.env.SIGNING_KEY, scanAllow: [...this.allow(), ...flatNumbersIn(payload)] });
    this.entries.push(se); this.dirty = true;
    this.stmts.push(insertEntry(this.c.db, se), ...rows(se.entry.seq));
    return se;
  }
  private allow(): string[] { const reg = this.state?.created?.society.registrationNo; return [...(reg && !scanPublic(reg).length ? [reg] : []), ...this.regAllow.filter((x) => !scanPublic(x).length)]; } // plus the e-mail a staff member agreed to publish
  regAllow: string[] = [];
  get nextSeq() { return this.entries.length + 1; }
  async commit(extra: D1Stmt[] = []): Promise<void> {
    try { await this.c.db.batch([...this.stmts, ...extra]); } catch (e: any) {
      const m = String(e?.message ?? e);
      if (/UNIQUE|PRIMARY KEY|log chain/i.test(m)) throw err(409, "busy", "Someone else changed this at the same moment. Please try again.");
      throw e;
    }
    this.stmts = [];
    this.c.lastSeq = this.entries.at(-1)?.entry.seq;
  }
}

export const actorOf = (pid: string, role: string): Actor => ({ pid, role });
export const maskedActor = (state: EventState, pid: string): Actor => ({ pid, role: state.people.get(pid)?.roles[0] ?? "none" });
export { hex };
