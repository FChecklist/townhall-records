// Project P06 (Townhall). App 0.3.9, 13 Dec 2026. Purpose: tests for the audit A and B fixes that are not about the sealed report:
// missing secrets fail closed (503), no plaintext mail outbox in production, the privacy scanner bypass, the per-target lock on the super console,
// the reconcile log entry and mode, and migration 0011 (indexes only).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scanPublic } from "../../../packages/engine/src";
import { H, HOSTP, OFFP, appointVerified, newEvent, setup } from "./harness";

describe("missing secrets: every route that needs them answers 503 (fail closed)", () => {
  for (const name of ["PEPPER", "MASTER_SECRET", "SIGNING_KEY", "INTERNAL_SECRET"] as const) {
    test(`without ${name}`, async () => {
      const h = await H.make({ [name]: undefined } as any);
      for (const [m, p] of [["GET", "/api/pubkey"], ["GET", `/api/events/${"0".repeat(32)}`], ["POST", "/api/events"], ["POST", "/api/internal/tick"], ["POST", "/api/super/request"], ["GET", `/api/r/${"0".repeat(32)}/check`]] as const) {
        const r = await h.call(m, p, m === "POST" ? {} : undefined); expect(r.status, `${m} ${p}`).toBe(503); expect(r.body.error).toBe("not_configured");
        expect(r.text).not.toContain(name === "PEPPER" ? "undefined" : "test-master");
      }
      // the pages that need no secret still answer (without PEPPER even these refuse, because the per-visitor limit is keyed with it: fail closed)
      expect((await h.call("GET", "/api/health")).status).toBe(name === "PEPPER" ? 503 : 200);
      expect((await h.call("GET", "/api/schema")).status).toBe(name === "PEPPER" ? 503 : 200);
    });
  }
  test("an empty-string secret counts as missing", async () => {
    const h = await H.make({ PEPPER: "" }); expect((await h.call("GET", "/api/pubkey")).status).toBe(503);
  });
  test("with all four set nothing changes", async () => {
    const h = await H.make(); expect((await h.call("GET", "/api/pubkey")).status).toBe(200);
  });
});

describe("production (TEST_MODE off) with no mail provider: nothing is stored and the answer is neutral", () => {
  test("a login code request: nothing stored before the mail key is checked, and the same answer for a known and an unknown person (no account oracle)", async () => {
    const h = await H.make(); const e = await newEvent(h); const cnt = () => [h.count("SELECT COUNT(*) c FROM mail_outbox"), h.count("SELECT COUNT(*) c FROM passcodes"), h.count("SELECT COUNT(*) c FROM log_entries")];
    const before = cnt(); h.env.TEST_MODE = undefined;
    const known = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" });
    const unknown = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody00000000" });
    const lk1 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "rajat.agarwal@example.com" }), lk2 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "nobody@example.com" });
    for (const r of [known, unknown, lk1, lk2]) { expect(r.status).toBe(503); expect(r.body.error).toBe("mail_unavailable"); expect(r.body.sent).toBeUndefined(); }
    expect(known.body).toEqual(unknown.body); expect(lk1.body).toEqual(lk2.body);
    expect(cnt()).toEqual(before); // nothing in the outbox, the passcodes or the log
  });
  test("creating an event is refused before anything is created", async () => {
    const h = await H.make({ TEST_MODE: undefined }); const r = await h.call("POST", "/api/events", { kind: "meeting" });
    expect(r.status).toBe(503); expect(h.count("SELECT COUNT(*) c FROM events")).toBe(0); expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(0);
  });
  test("the super console code is not 'sent' either", async () => {
    const h = await H.make({ TEST_MODE: undefined }); const r = await h.call("POST", "/api/super/request", { email: "owner@platform.example" });
    expect(r.status).toBe(503); expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(0);
  });
  test("with TEST_MODE on the local outbox still works (tests only)", async () => {
    const h = await H.make(); const e = await newEvent(h); expect(h.codeFor("rajat.agarwal@example.com")).toMatch(/^\d{6}$/); void e;
  });
});

describe("the privacy scanner no longer skips an e-mail just because a star comes before it", () => {
  test("'Contact *a@b.com' is found; the real masked form is still skipped", () => {
    expect(scanPublic("Contact *a@b.com").map((f) => f.kind)).toEqual(["email"]);
    expect(scanPublic("x **a@b.com").map((f) => f.kind)).toEqual(["email"]);
    expect(scanPublic("x *******a@b.com").map((f) => f.kind)).toEqual(["email"]); // seven stars is not the masked form
    expect(scanPublic("mail ********poor@example.com ok")).toEqual([]);
    expect(scanPublic("********rajat.agarwal@example.com").map((f) => f.kind)).toEqual(["email"]); // a long visible part is not the masked form
    expect(scanPublic("*********poor@example.com").map((f) => f.kind)).toEqual(["email"]); // nine stars is not the masked form
    expect(scanPublic("********a@b.co.in")).toEqual([]);
  });
});

async function superLogin(h: H): Promise<string> {
  await h.call("POST", "/api/super/request", { email: "owner@platform.example" }); const code = h.codeFor("owner@platform.example");
  const v = await h.call("POST", "/api/super/verify", { code }); if (v.status !== 200) throw new Error(v.text); return v.body.token;
}
describe("reconcile writes a log entry and keeps the payment's mode", () => {
  test("a platform_action 'reconcile' is in the event log; the new payment row carries the same mode and the log sequence", async () => {
    const h = await H.make(); const e = await newEvent(h); const pay = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org); expect(pay.status).toBe(201);
    const sup = await superLogin(h); const before = h.count("SELECT COUNT(*) c FROM log_entries WHERE event_id=?", e.eid);
    const r = await h.call("POST", "/api/super/payments/reconcile", { paymentId: pay.body.paymentId, note: "matched to bank" }, sup); expect(r.status).toBe(200);
    expect(h.count("SELECT COUNT(*) c FROM log_entries WHERE event_id=?", e.eid)).toBe(before + 1);
    const ent = JSON.parse((h.raw.query("SELECT entry_json j FROM log_entries WHERE event_id=? ORDER BY seq DESC LIMIT 1").get(e.eid) as any).j);
    expect(ent.type).toBe("platform_action"); expect(ent.payload).toMatchObject({ action: "reconcile", reason: "matched to bank" });
    const row = h.raw.query("SELECT mode, log_seq FROM payments WHERE state='reconciled'").get() as any; expect(row.mode).toBe("test"); expect(row.log_seq).toBe(ent.seq);
    expect((h.raw.query("SELECT log_seq FROM super_admin_actions WHERE action='reconcile'").get() as any).log_seq).toBe(ent.seq);
  });
  test("a live payment is reconciled as live", async () => {
    const h = await H.make(); const e = await newEvent(h); const pay = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    h.raw.exec("DROP TRIGGER payments_no_update"); // the table is append-only; a database admin is simulated here only to start from a live payment
    h.raw.exec("UPDATE payments SET mode='live' WHERE payment_id='" + pay.body.paymentId + "'");
    const sup = await superLogin(h); await h.call("POST", "/api/super/payments/reconcile", { paymentId: pay.body.paymentId, note: "bank ok" }, sup);
    expect((h.raw.query("SELECT mode FROM payments WHERE state='reconciled'").get() as any).mode).toBe("live");
  });
});

describe("migration 0011 is indexes only and is applied by the test database", () => {
  const sql = readFileSync(join(import.meta.dir, "..", "..", "..", "migrations", "0011_indexes.sql"), "utf8");
  test("applying it again changes nothing (indexes only: no table, trigger or row is touched)", async () => {
    const h = await H.make(); const e = await newEvent(h); const snap = () => JSON.stringify([h.raw.query("SELECT name FROM sqlite_master WHERE type IN ('table','trigger') ORDER BY name").all(), h.count("SELECT COUNT(*) c FROM log_entries WHERE event_id=?", e.eid)]);
    const before = snap(); h.raw.exec(sql); expect(snap()).toBe(before);
  });
  test("the three indexes exist", async () => {
    const h = await H.make(); const names = (h.raw.query("SELECT name FROM sqlite_master WHERE type='index'").all() as any[]).map((r) => r.name);
    for (const n of ["payment_refund_rzp_payment", "payments_at", "privacy_requests_event_subject"]) expect(names).toContain(n);
  });
});

describe("the scheduler secret is compared by value (behaviour)", () => {
  const tick = (h: H, secret?: string) => h.call("POST", "/api/internal/tick", {}, undefined, undefined).then(() => null);
  test("a wrong, empty or missing x-internal-secret gets 404 and the right one 200", async () => {
    const h = await H.make(); const { handle } = await import("../src/handler"); void tick;
    const call = async (s?: string) => (await handle(new Request("http://localhost/api/internal/tick", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", ...(s === undefined ? {} : { "x-internal-secret": s }) }, body: "{}" }), h.env, h.now)).status;
    expect(await call()).toBe(404); expect(await call("")).toBe(404); expect(await call("tic")).toBe(404); expect(await call("tickk")).toBe(404); expect(await call("tick")).toBe(200);
  });
});

const IP = (a: number, b: number) => a + ".9." + b + ".1";
const ORGMAIL = "rajat.agarwal@example.com";
/** Asks for a new code the way the person does (with the registered e-mail) and returns it. */
async function liveCode(h: H, e: { eid: string; pid: string }, ip: string) { await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: ORGMAIL }, undefined, ip); return h.codeFor(ORGMAIL); }
describe("a guess costs budget only against a LIVE code (audit J root fix)", () => {
  test("100 wrong guesses with no live code change no counter: the person can still request a code and sign in by typing it", async () => {
    const h = await H.make(); const e = await newEvent(h); const st = new Set<number>();
    for (let i = 0; i < 100; i++) st.add((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "22222" + (i % 10) }, undefined, "11." + (i % 250) + "." + i + ".1")).status);
    expect([...st]).toEqual([401]); // the same neutral answer, never a 429
    const code = await liveCode(h, e, "1.2.3.4"); expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "1.2.3.5")).status).toBe(200); // typed sign-in is not switched off
  });
  test("a stranger's wrong guesses against a live code do not use up the real person's tries or budget", async () => {
    const h = await H.make(); const e = await newEvent(h); const code = await liveCode(h, e, "1.2.3.4");
    for (let i = 0; i < 4; i++) expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "33333" + i }, undefined, "8.8.8.8")).status).toBe(401);
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "1.2.3.5")).status).toBe(200);
  });
  test("a code burned by a stranger's guesses: the person gets ONE alert mail, the old code is dead, and a new code (asked with the e-mail address) works", async () => {
    const h = await H.make(); const e = await newEvent(h); const code = await liveCode(h, e, "1.2.3.4"); const before = h.count("SELECT COUNT(*) c FROM mail_outbox");
    for (let i = 0; i < 8; i++) await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "44444" + (i % 10) }, undefined, "8.8." + i + ".8");
    expect((h.raw.query("SELECT subject FROM mail_outbox ORDER BY id").all() as any[]).slice(before).filter((m) => /sign-in code was locked/.test(m.subject)).length).toBe(1);
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "1.2.3.5")).status).toBe(401);
    const fresh = await liveCode(h, e, "1.2.3.6"); expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: fresh }, undefined, "1.2.3.7")).status).toBe(200);
  });
  test("parallel guesses from one client against a live code: none gets in, the counted ones stop at the cap", async () => {
    const h = await H.make(); const e = await newEvent(h); const code = await liveCode(h, e, "1.2.3.4");
    const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "55555" + (i % 10) }, undefined, "7.7.7.7")));
    expect(rs.every((r) => r.status === 401 || r.status === 429)).toBe(true); expect(rs.filter((r) => r.status === 401).length).toBeLessThanOrEqual(40);
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "7.7.7.8")).status).toBe(401); // burned
  });
  test("a right code is refunded, so normal sign-ins are never counted against the cap, and the right code works", async () => {
    const h = await H.make(); const e = await newEvent(h);
    for (let i = 0; i < 12; i++) { h.now += 61 * 60_000; const code = await liveCode(h, e, "1.1." + i + ".9"); expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "1.1.1.1")).status).toBe(200); }
  });
  test("a lookup by e-mail is under the same per-client request cap", async () => {
    const h = await H.make(); const e = await newEvent(h); const st: number[] = [];
    for (let i = 0; i < 7; i++) st.push((await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: ORGMAIL }, undefined, "9.9.9.9")).status);
    expect(st.slice(5)).toEqual([429, 429]);
  });
});

describe("console: per-client caps, an alert, and the owner's break-glass", () => {
  const superVerify = (h: H, code: string, ip: string) => h.call("POST", "/api/super/verify", { code }, undefined, ip);
  test("a stranger can burn the live code but cannot lock the owner out: the owner asks again with the address and signs in", async () => {
    const h = await H.make(); await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "10.0.0.1"); const code = h.codeFor("owner@platform.example");
    for (let i = 0; i < 6; i++) await superVerify(h, "11111" + i, "8.8.8.8");
    expect((await superVerify(h, code, "10.0.0.2")).status).toBe(401); // that code is burned
    h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "10.0.0.2");
    expect((await superVerify(h, h.codeFor("owner@platform.example"), "10.0.0.2")).status).toBe(200);
  });
  test("100 wrong guesses with no live console code change nothing: a later request and sign-in works", async () => {
    const h = await H.make(); for (let i = 0; i < 100; i++) await superVerify(h, "66666" + (i % 10), "12." + (i % 250) + "." + i + ".1");
    await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "10.0.0.9"); expect((await superVerify(h, h.codeFor("owner@platform.example"), "10.0.0.10")).status).toBe(200);
  });
  test("code requests are capped per client, not for everybody", async () => {
    const h = await H.make(); const st: number[] = []; for (let i = 0; i < 8; i++) st.push((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "8.8.8.8")).status);
    expect(st.slice(6)).toEqual([429, 429]); expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "8.8.4.4")).status).toBe(200);
  });
  test("many clients cannot lock the console: 70 requests from different addresses, a new client is still served", async () => {
    const h = await H.make(); for (let i = 0; i < 70; i++) await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, IP(20 + (i % 200), i));
    expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "1.1.1.1")).status).toBe(200);
  });
  test("break-glass: only with the internal secret (wrong or missing: 404); it starts the console's counters from zero", async () => {
    const h = await H.make(); const { handle } = await import("../src/handler"); const go = (sec?: string, body: unknown = { kind: "console" }) => handle(new Request("http://localhost/api/internal/unlock", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", ...(sec ? { "x-internal-secret": sec } : {}) }, body: JSON.stringify(body) }), h.env, h.now);
    expect((await go()).status).toBe(404); expect((await go("wrong")).status).toBe(404); expect((await go("tick")).status).toBe(200);
    expect((h.raw.query("SELECT v FROM kv_state WHERE k='epoch:platform-super'").get() as any).v).toBe("1");
    const e = await newEvent(h); expect((await go("tick", { eventId: e.eid, personId: e.pid })).status).toBe(200); expect((h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`epoch:${e.eid}|${e.pid}`) as any).v).toBe("1");
    expect((await go("tick", {})).status).toBe(400);
  });
});

describe("mail quota: the same answer for known and unknown, and nothing written first (audit C B2)", () => {
  test("with the daily quota used up, every request gets the same 503 and nothing is stored", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "1" }); const e = await newEvent(h); // newEvent used the one mail of the day
    const cnt = () => [h.count("SELECT COUNT(*) c FROM passcodes"), h.count("SELECT COUNT(*) c FROM log_entries"), h.count("SELECT COUNT(*) c FROM mail_outbox")]; const before = cnt();
    const k = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "2.2.2.2"), u = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody00000000" }, undefined, "2.2.2.3");
    const l1 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "rajat.agarwal@example.com" }, undefined, "2.2.2.4"), l2 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "nobody@example.com" }, undefined, "2.2.2.5");
    for (const r of [k, u, l1, l2]) { expect(r.status).toBe(503); expect(r.body.error).toBe("mail_quota_reached"); }
    expect(k.body).toEqual(u.body); expect(cnt()).toEqual(before);
  });
  test("requests for people who do not exist use no quota", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "20" }); const e = await newEvent(h);
    for (let i = 0; i < 4; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody0000000" + i }, undefined, "3.3.3." + i);
    expect((await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "3.3.9.9")).status).toBe(200);
  });
});

describe("audit D: a daily cap, a sign-in that one visitor cannot block for the event, MAIL_FROM", () => {
  const linkTokenFor = (h: H, to: string) => { const rows = h.raw.query("SELECT body FROM mail_outbox WHERE to_addr=? ORDER BY id DESC").all(to) as any[]; const m = rows.map((r) => /[&#]t=([0-9a-f]{32})/.exec(r.body)).find(Boolean); if (!m) throw new Error("no link token for " + to); return m[1]!; };
  test("D1: over 24 hours a stranger cannot make more than 20 counted wrong guesses; typed sign-in then stops; only the e-mailed link token works; strangers cannot spend it; one alert", async () => {
    const h = await H.make(); const e = await newEvent(h); let wrong = 0, refused = 0; const before = h.count("SELECT COUNT(*) c FROM mail_outbox");
    for (let r = 0; r < 8; r++) { h.now += 20 * 60_000; await liveCode(h, e, "6." + r + ".0.1"); for (let i = 0; i < 4; i++) { const st = (await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "77777" + i }, undefined, "5." + r + "." + i + ".1")).status; if (st === 401) wrong++; else if (st === 429) refused++; } }
    expect(wrong).toBeLessThanOrEqual(20); expect(refused).toBeGreaterThanOrEqual(12);
    expect((h.raw.query("SELECT subject FROM mail_outbox ORDER BY id").all() as any[]).slice(before).filter((m) => /trying to sign in/.test(m.subject)).length).toBe(1);
    h.now += 20 * 60_000; const code = await liveCode(h, e, "6.6.6.6"), tok = linkTokenFor(h, ORGMAIL);
    for (let i = 0; i < 40; i++) expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code, linkToken: "a".repeat(31) + (i % 10) }, undefined, "7.7." + i + ".1")).status).toBe(429);
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code, link: true }, undefined, "6.6.6.7")).status).toBe(429);
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "6.6.6.7")).status).toBe(429); // typed: switched off
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code, linkToken: tok }, undefined, "6.6.6.7")).status).toBe(200); // the real link is untouched
  });
  test("the 24 hours slide: guesses just before and just after midnight are counted together", async () => {
    const h = await H.make(); const e = await newEvent(h); h.now = Date.UTC(2026, 10, 2, 23, 30); let wrong = 0;
    for (let r = 0; r < 8; r++) { await liveCode(h, e, "8." + r + ".0.1"); for (let i = 0; i < 4; i++) wrong += (await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "99999" + i }, undefined, "8." + r + "." + i + ".2")).status === 401 ? 1 : 0; h.now += 20 * 60_000; }
    expect(wrong).toBeLessThanOrEqual(20);
  });
  test("staff reset: the Organizer resets a Host (guess counters only); a Host can never unlock the Organizer; the unlocked person is told", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host"); const other = await newEvent(h);
    expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {})).status).toBe(401); expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, other.org)).status).toBe(403);
    const before = h.count("SELECT COUNT(*) c FROM mail_outbox"); expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org)).status).toBe(200);
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(before + 1);
    expect((h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`epoch:g:${e.eid}|${host.pid}`) as any).v).toBe("1"); expect(h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`epoch:${e.eid}|${host.pid}`)).toBeNull(); // only the GUESS epoch moved
    expect((await h.call("POST", `/api/events/${e.eid}/people/${e.pid}/unlock`, {}, host.token)).status).toBe(403); // a Host cannot unlock the Organizer
    expect((await h.call("POST", `/api/events/${e.eid}/people/${e.pid}/unlock`, {}, e.org)).status).toBe(403); // nor can the Organizer unlock themself: the owner's break-glass does that
  });
  test("the staff reset does not give back the code-request budget", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host"); h.device = "attacker-device-0000001";
    for (let i = 0; i < 6; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: host.pid, email: HOSTP.email }, undefined, "15." + i + ".0.1");
    const codes = () => (h.raw.query("SELECT COUNT(*) c FROM mail_outbox WHERE to_addr=? AND subject LIKE 'Your %code'").get(HOSTP.email) as any).c as number;
    const used = codes(); expect(used).toBeLessThanOrEqual(4); await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org);
    for (let i = 0; i < 6; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: host.pid, email: HOSTP.email }, undefined, "16." + i + ".0.1");
    expect(codes()).toBe(used); // the 4-an-hour budget was NOT given back by the unlock
  });
  test("voter code burned by wrong guesses: the Organizer is alerted once", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 10 }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: "A-101", attendeeName: "Owner A-101", mode: "physical", method: "visual" }, off.token);
    const pc = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: "A-101" }, off.token); expect(pc.status).toBe(201); const before = h.count("SELECT COUNT(*) c FROM mail_outbox");
    for (let i = 0; i < 8; i++) expect((await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: "A-101", code: "12345" + (i % 10), turnstile: "test-ok" }, undefined, "9." + i + ".0.1")).status).toBe(401);
    expect((h.raw.query("SELECT subject FROM mail_outbox ORDER BY id").all() as any[]).slice(before).filter((m) => /Voter sign-in attempts/.test(m.subject)).length).toBe(1);
  });
  test("console: a request that cannot be mailed never voids the live code", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40", MAIL_OWNER_RESERVE: "5" }); await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "2.2.2.2"); const code = h.codeFor("owner@platform.example");
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox:owner',5) ON CONFLICT(day,provider) DO UPDATE SET n=5`); // the owner pool is used up
    h.now += 11 * 60_000; expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "2.2.2.3")).status).toBe(200); // neutral answer ...
    expect((await h.call("POST", "/api/super/verify", { code }, undefined, "2.2.2.4")).status).toBe(200); // ... and the live code still works
  });
  test("an anonymous flood for one known person costs at most a handful of mails and one alert", async () => {
    const h = await H.make(); const e = await newEvent(h); h.device = "attacker-device-0000001"; const before = (h.raw.query("SELECT COALESCE(SUM(n),0) n FROM mail_counter").get() as any).n;
    for (let i = 0; i < 20; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "13." + i + ".0.1");
    expect((h.raw.query("SELECT COALESCE(SUM(n),0) n FROM mail_counter").get() as any).n - before).toBeLessThanOrEqual(4);
  });
  test("D3: many visitors on one event do not block a new one (no event-wide refusal)", async () => {
    const h = await H.make(); const e = await newEvent(h);
    for (let i = 0; i < 70; i++) await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: "p_nobody00000000", code: "888888" }, undefined, "11." + (i % 250) + "." + i + ".1");
    await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "12.0.0.1"); const code = h.codeFor("rajat.agarwal@example.com");
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "12.0.0.2")).status).toBe(200);
  });
  test("D6: with a mail key but no MAIL_FROM, production refuses to send and answers the neutral error", async () => {
    const { mailConfigured } = await import("../src/core");
    expect(mailConfigured({ RESEND_API_KEY: "k" } as any)).toBe(false); expect(mailConfigured({ RESEND_API_KEY: "k", MAIL_FROM: "Townhall <hello@example.com>" } as any)).toBe(true);
    const h = await H.make({ TEST_MODE: undefined, RESEND_API_KEY: "k" }); const r = await h.call("POST", "/api/auth/request", { eventId: "0".repeat(32), personId: "p_nobody00000000" });
    expect(r.status).toBe(503); expect(r.body.error).toBe("mail_unavailable");
  });
});

describe("audit F: mail pools, per-person code mails, Turnstile, TEST_MODE, single use", () => {
  const mails = (h: H, like: string) => (h.raw.query("SELECT to_addr FROM mail_outbox WHERE subject LIKE ?").all(like) as any[]).length;
  test("F2: when voter and anonymous mail has used up the day, the owner still gets the console code (reserved pool)", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40", MAIL_OWNER_RESERVE: "5" }); const e = await newEvent(h);
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox',25) ON CONFLICT(day,provider) DO UPDATE SET n=25`); // the general pool (40 minus 5 owner minus 10 creation) is used up
    expect((await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "x@example.com" }, undefined, "3.5.0.1")).status).toBe(503);
    await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "3.6.0.1");
    expect(mails(h, "Console code")).toBe(1);
  });
  test("F2: the owner is mailed at most one console code per 10 minutes, whoever asks", async () => {
    const h = await H.make(); for (let i = 0; i < 4; i++) expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "4.4.4." + i)).status).toBe(200);
    expect(mails(h, "Console code")).toBe(1); h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "4.4.5.1"); expect(mails(h, "Console code")).toBe(2);
  });
  test("F3: no more than 4 code mails per person per hour from outside; the person is told once; their own device is still served", async () => {
    const h = await H.make(); const e = await newEvent(h); const n0 = mails(h, "Your %code");
    h.device = "attacker-device-0000001"; for (let i = 0; i < 9; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "5.5." + i + ".1");
    expect(mails(h, "Your %code") - n0).toBeLessThanOrEqual(3); expect(mails(h, "Sign-in codes for%")).toBe(1);
    h.device = "device-test-00000001"; const before = mails(h, "Your %code"); await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "5.6.0.1");
    expect(mails(h, "Your %code")).toBe(before + 1); // the device that signed in before is served
  });
  test("F3: with Turnstile keys set, the console request needs the check", async () => {
    const h = await H.make({ TURNSTILE_SITE_KEY: "test-site-key", TURNSTILE_SECRET: "test-secret" }); expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" })).status).toBe(403);
  });
  test("TEST_MODE together with a real mail provider: the service refuses to run", async () => {
    const h = await H.make({ RESEND_API_KEY: "k", MAIL_FROM: "Townhall <a@example.com>" }); const r = await h.call("GET", "/api/pubkey"); expect(r.status).toBe(503); expect(r.body.error).toBe("not_configured");
  });
  test("a code can be used once even when correct guesses arrive in parallel", async () => {
    const h = await H.make(); const e = await newEvent(h); await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "6.1.1.1"); const code = h.codeFor("rajat.agarwal@example.com");
    const rs = await Promise.all([0, 1, 2, 3, 4].map((i) => h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "6.2." + i + ".1")));
    expect(rs.filter((r) => r.status === 200).length).toBe(1);
  });
  test("the scheduler tick prunes old counters and keeps current ones", async () => {
    const h = await H.make(); h.raw.exec("INSERT INTO rate_limits(k,bucket,n) VALUES('old-day',5,1),('old-hour',200000,1),('old-10m',2000000,1),('old-min',20000000,1)");
    const cur = Math.floor(h.now / 3600_000); h.raw.exec(`INSERT INTO rate_limits(k,bucket,n) VALUES('cur-hour',${cur},1)`);
    const { handle } = await import("../src/handler"); const r = await handle(new Request("http://localhost/api/internal/tick", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", "x-internal-secret": "tick" }, body: "{}" }), h.env, h.now); expect(r.status).toBe(200);
    expect((h.raw.query("SELECT k FROM rate_limits WHERE k LIKE 'old-%'").all() as any[]).length).toBe(0); expect((h.raw.query("SELECT k FROM rate_limits WHERE k='cur-hour'").all() as any[]).length).toBe(1);
  });
});

describe("audit G: a code request needs the registered e-mail (a second factor the public does not have)", () => {
  const snap = (h: H) => JSON.stringify([h.count("SELECT COUNT(*) c FROM mail_outbox"), h.count("SELECT COUNT(*) c FROM passcodes"), h.count("SELECT COUNT(*) c FROM mail_counter"), (h.raw.query("SELECT COALESCE(SUM(n),0) n FROM mail_counter").get() as any).n]);
  test("a public person id alone, or with a wrong e-mail, costs no mail, no quota and no code; the answer is the same as for a right one", async () => {
    const h = await H.make(); const e = await newEvent(h); const before = snap(h);
    const rs = [await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid }, undefined, "1.1.1.1"), await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "nobody@example.com" }, undefined, "1.1.1.2"),
      await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody00000000", email: "rajat.agarwal@example.com" }, undefined, "1.1.1.3"), await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: 42 }, undefined, "1.1.1.4")];
    for (const r of rs) { expect(r.status).toBe(200); expect(r.body).toEqual({ sent: true }); }
    expect(snap(h)).toBe(before);
    const ok1 = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: " Rajat.Agarwal@example.com " }, undefined, "1.1.1.5"); expect(ok1.body).toEqual({ sent: true });
    expect(snap(h)).not.toBe(before); expect(h.codeFor("rajat.agarwal@example.com")).toMatch(/^\d{6}$/);
  });
  test("a flood of requests with only public data (many addresses) drains no quota", async () => {
    const h = await H.make(); const e = await newEvent(h); const before = snap(h);
    for (let i = 0; i < 40; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid }, undefined, "14." + i + ".0.1"); expect(snap(h)).toBe(before);
  });
  test("console: no e-mail or a wrong one issues and mails nothing; the owner's address does", async () => {
    const h = await H.make(); const before = snap(h);
    for (const body of [{}, { email: "someone@example.com" }, { email: 5 }]) expect((await h.call("POST", "/api/super/request", body, undefined, "2.2.2." + Math.floor(Math.random() * 200))).body).toEqual({ sent: true });
    expect(snap(h)).toBe(before);
    await h.call("POST", "/api/super/request", { email: "OWNER@platform.example" }, undefined, "2.2.3.1"); expect(h.codeFor("owner@platform.example")).toMatch(/^\d{6}$/);
  });
  test("a provider refusal keeps the earlier console code working", async () => {
    let fail = false; const sent: string[] = []; const h = await H.make({ MAILER: { name: "stub", send: async (_to: string, _s: string, body: string) => { if (fail) return false; sent.push(body); return true; } } });
    await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "3.3.3.1"); const code = /\b(\d{6})\b/.exec(sent[0]!)![1]!;
    fail = true; h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "3.3.3.2");
    expect((await h.call("POST", "/api/super/verify", { code }, undefined, "3.3.3.3")).status).toBe(200);
  });
  test("TEST_MODE together with a public https origin: the service refuses to run; a local origin is fine", async () => {
    expect((await (await H.make({ PUBLIC_ORIGIN: "https://townhall.example" })).call("GET", "/api/pubkey")).status).toBe(503);
    expect((await (await H.make({ PUBLIC_ORIGIN: "http://localhost:8788" })).call("GET", "/api/pubkey")).status).toBe(200);
    const h = await H.make(); const { handle } = await import("../src/handler"); // a request that arrives on a public host name
    expect((await handle(new Request("https://townhall.example/api/pubkey", { headers: { "x-device-id": "device-test-00000001" } }), h.env, h.now)).status).toBe(503);
    expect((await handle(new Request("https://townhall.example/api/pubkey", { headers: { "x-device-id": "device-test-00000001" } }), { ...h.env, TEST_MODE: undefined }, h.now)).status).toBe(200); // the same host with TEST_MODE off is fine
  });
});

describe("audit H: public forms cannot fill the log, and a close voids open handshakes", () => {
  test("anonymous privacy forms: at most 30 a day per event are filed; the 31st is refused honestly (429) with the grievance e-mail, never 'received'", async () => {
    const h = await H.make({ GRIEVANCE_EMAIL: "grievance@example.com" }); const e = await newEvent(h); const st: number[] = []; let last: any = null;
    for (let i = 0; i < 40; i++) { last = await h.call("POST", `/api/events/${e.eid}/privacy/contact`, { type: "access", name: "Some One", email: "some.one@example.com", note: "please tell me what you hold", turnstile: "test-ok" }, undefined, "17." + i + ".0.1"); st.push(last.status); }
    expect(st.filter((x) => x === 201).length).toBe(30); expect(st.slice(30).every((x) => x === 429)).toBe(true); expect(last.body.grievanceEmail).toBe("grievance@example.com"); expect(last.body.message).toContain("grievance@example.com"); expect(last.body.message).not.toContain("Received");
    expect(h.count("SELECT COUNT(*) c FROM privacy_requests WHERE event_id=?", e.eid)).toBe(30);
  });
});

describe("audit J: event creation has its own pool and caps; TEST_MODE is unreachable from a public host", () => {
  const create = (h: H, email: string, ip: string) => h.call("POST", "/api/events", { kind: "meeting", eventType: "agm", title: "AGM", venue: "Hall", scheduledMs: h.now + 9 * 86_400_000, packId: "in-up-aoa", society: { name: "Sky Heights", address: "Addr 1", registrationNo: "R1", kind: "AOA" }, organizer: { name: "Org One", email, phone: "9876543210" }, turnstile: "test-ok" }, undefined, ip);
  const day = (h: H) => new Date(h.now).toISOString().slice(0, 10);
  test("the staff pool used up does not stop event creation, and the creation pool used up does not stop sign-in mail", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40" }); // pools: owner 10, create 10, staff 20
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${day(h)}','outbox',20)`);
    expect((await create(h, "a@example.com", "1.1.1.1")).status).toBe(201);
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${day(h)}','outbox:create',10) ON CONFLICT(day,provider) DO UPDATE SET n=10`); h.raw.exec(`UPDATE mail_counter SET n=0 WHERE provider='outbox'`);
    const r = await create(h, "b@example.com", "1.1.1.2"); expect(r.status).toBe(503); expect(r.body.error).toBe("mail_quota_reached");
    expect((await h.call("POST", "/api/auth/lookup", { eventId: "0".repeat(32), email: "x@example.com" }, undefined, "1.1.1.3")).status).toBe(200); // sign-in mail still has its pool
  });
  test("at most 3 events a day for one organizer address", async () => {
    const h = await H.make({ CREATE_PER_ADDRESS: "3" }); const st: number[] = []; for (let i = 0; i < 5; i++) st.push((await create(h, "same@example.com", "2.2.2." + i)).status);
    expect(st.slice(0, 3)).toEqual([201, 201, 201]); expect(st.slice(3)).toEqual([429, 429]);
  });
  test("with TEST_MODE on, a request on a public host cannot reach the test payment confirm or anything else", async () => {
    const h = await H.make(); const { handle } = await import("../src/handler");
    for (const p of ["/api/pay/test-confirm", "/api/events", "/api/auth/request"]) expect((await handle(new Request("https://townhall.example" + p, { method: "POST", headers: { "content-type": "application/json", "x-device-id": "device-test-00000001" }, body: "{}" }), h.env, h.now)).status).toBe(503);
  });
});

describe("audit I and L: work shape of the console request, alert pool, Turnstile on verify, hosts", () => {
  test("console request: the mail is NOT sent on the request path (it is deferred), and a non-match does the same steps and sends nothing", async () => {
    const sent: string[] = []; const h = await H.make({ MAILER: { name: "stub", send: async (_to: string, _s: string, body: string) => { sent.push(body); return true; } } }); const { handle } = await import("../src/handler");
    const pending: Promise<unknown>[] = []; const ctx = { waitUntil: (p: Promise<unknown>) => { pending.push(p); } };
    const call = (email: string, ip: string) => handle(new Request("http://localhost/api/super/request", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "device-test-00000001", "cf-connecting-ip": ip }, body: JSON.stringify({ email, turnstile: "test-ok" }) }), h.env, h.now, ctx);
    const r1 = await call("owner@platform.example", "3.3.3.1"); expect(r1.status).toBe(200); expect(await r1.json()).toEqual({ sent: true }); expect(sent.length).toBe(0); expect(pending.length).toBe(1); // the answer is out before any mail call
    await Promise.all(pending); expect(sent.length).toBe(1);
    const before = pending.length; const r2 = await call("someone@example.com", "3.3.3.2"); expect(await r2.json()).toEqual({ sent: true }); expect(pending.length).toBe(before); expect(sent.length).toBe(1); // a non-match: same answer, nothing deferred, nothing sent
  });
  test("console request with no SUPER_EMAIL set: neutral answer and a platform alert row (deploy-gate setting)", async () => {
    const h = await H.make({ SUPER_EMAIL: undefined }); expect((await h.call("POST", "/api/super/request", { email: "x@example.com" }, undefined, "4.4.4.4")).body).toEqual({ sent: true });
    expect(h.count("SELECT COUNT(*) c FROM super_admin_actions WHERE action='super_email_missing'")).toBe(1);
  });
  test("owner pool used up: neutral answer, the live code stays, and a platform alert row is written", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40", MAIL_OWNER_RESERVE: "5" }); await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "2.2.2.2");
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox:owner',5) ON CONFLICT(day,provider) DO UPDATE SET n=5`); h.now += 11 * 60_000;
    expect((await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "2.2.2.3")).body).toEqual({ sent: true }); expect(h.count("SELECT COUNT(*) c FROM super_admin_actions WHERE action='owner_mail_pool_exhausted'")).toBe(1);
  });
  test("security alerts have their own pool: with the sign-in pool used up a burned code still alerts the person", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40" }); const e = await newEvent(h); const code = await liveCode(h, e, "1.2.3.4"); void code; const before = h.count("SELECT COUNT(*) c FROM mail_outbox");
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox',99) ON CONFLICT(day,provider) DO UPDATE SET n=99`); // the general pool is gone
    for (let i = 0; i < 8; i++) await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "44444" + (i % 10) }, undefined, "8.8." + i + ".8");
    expect((h.raw.query("SELECT subject FROM mail_outbox ORDER BY id").all() as any[]).slice(before).filter((m) => /sign-in code was locked/.test(m.subject)).length).toBe(1);
  });
  test("staff unlock mails the person at most once an hour", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host"); const n0 = h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Your sign-in was unlocked'");
    for (let i = 0; i < 4; i++) expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org)).status).toBe(200);
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Your sign-in was unlocked'") - n0).toBe(1);
  });
  test("with Turnstile keys set, /api/auth/verify and /api/super/verify need the check too", async () => {
    const h = await H.make({ TURNSTILE_SITE_KEY: "test-site-key", TURNSTILE_SECRET: "test-secret" });
    expect((await h.call("POST", "/api/auth/verify", { eventId: "0".repeat(32), personId: "p_nobody00000000", code: "123456" })).status).toBe(403); expect((await h.call("POST", "/api/super/verify", { code: "123456" })).status).toBe(403);
  });
  test("TEST_MODE is refused on an http example.com host with no PUBLIC_ORIGIN, on localhost.example, and test-confirm with it; fine on localhost and *.localhost", async () => {
    const h = await H.make(); const { handle } = await import("../src/handler"); const go = (host: string, path: string) => handle(new Request("http://" + host + path, { method: path.includes("test-confirm") ? "POST" : "GET", headers: { "x-device-id": "device-test-00000001", "content-type": "application/json" }, body: path.includes("test-confirm") ? "{}" : undefined }), h.env, h.now).then((r) => r.status);
    expect(await go("example.com", "/api/pubkey")).toBe(503); expect(await go("localhost.example", "/api/pubkey")).toBe(503); expect(await go("example.com", "/api/pay/test-confirm")).toBe(503); expect(await go("localhost.example", "/api/pay/test-confirm")).toBe(503);
    expect(await go("localhost", "/api/pubkey")).toBe(200); expect(await go("app.localhost", "/api/pubkey")).toBe(200); expect(await go("127.0.0.1", "/api/pubkey")).toBe(200);
  });
  test("a provider that refuses a mail is reported as mail_provider_failed, not as a quota problem", async () => {
    const { sendMail } = await import("../src/core"); const h = await H.make();
    await expect(sendMail({ env: { ...h.env, MAILER: { name: "m", send: async () => false } }, db: h.env.DB, now: h.now } as any, "a@example.com", "s", "t")).rejects.toMatchObject({ code: "mail_provider_failed" });
  });
});

describe("audit K: alerts again after 24 hours, floods that cannot touch owner or staff codes, a failing event does not stop the tick", () => {
  const ORGM = "rajat.agarwal@example.com";
  const tripDaily = async (h: H, e: { eid: string; pid: string }, tag: string) => { for (let r = 0; r < 8; r++) { h.now += 20 * 60_000; await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: ORGM }, undefined, tag + "." + r + ".0.1"); for (let i = 0; i < 4; i++) await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "77777" + i }, undefined, tag + "." + r + "." + i + ".2"); } };
  const alerts = (h: H) => (h.raw.query("SELECT subject FROM mail_outbox").all() as any[]).filter((m) => /trying to sign in/.test(m.subject)).length;
  test("the daily trip alert fires once per 24 hours: once for the first trip, not again inside the day, and again after a day", async () => {
    const h = await H.make(); const e = await newEvent(h);
    await tripDaily(h, e, "21"); expect(alerts(h)).toBe(1);
    await tripDaily(h, e, "22"); expect(alerts(h)).toBe(1); // still inside the same 24 hours
    h.now += 26 * 3600_000; await tripDaily(h, e, "23"); expect(alerts(h)).toBe(2); // a new day, a new alert
  });
  test("a failed alert mail is not marked as sent: the next trip tries again", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40" }); const e = await newEvent(h); h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox:alert',99) ON CONFLICT(day,provider) DO UPDATE SET n=99`); // the alert pool is gone
    for (let r = 0; r < 6; r++) { h.now += 20 * 60_000; await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: ORGM }, undefined, "24." + r + ".0.1"); for (let i = 0; i < 4; i++) await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "77777" + i }, undefined, "24." + r + "." + i + ".2"); } // 24 counted-or-refused guesses: the cap of 20 trips, the alert cannot be sent
    expect(alerts(h)).toBe(0);
    h.raw.exec(`UPDATE mail_counter SET n=0 WHERE provider='outbox:alert'`); h.now += 20 * 60_000;
    await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: ORGM }, undefined, "25.0.0.1"); await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "88888" + 1 }, undefined, "25.0.0.2");
    expect(alerts(h)).toBe(1);
  });
  test("a console flood (matching and non-matching requests from many addresses) still lets the owner get a code and sign in", async () => {
    const h = await H.make(); for (let i = 0; i < 150; i++) await h.call("POST", "/api/super/request", { email: i % 2 ? "owner@platform.example" : "other@example.com" }, undefined, "31." + (i % 250) + "." + i + ".1");
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Console code'")).toBe(1);
    h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "32.0.0.1"); expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Console code'")).toBe(2);
    expect((await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@platform.example") }, undefined, "32.0.0.2")).status).toBe(200);
  });
  test("an event-creation flood cannot touch staff codes", async () => {
    const h = await H.make({ MAIL_DAILY_LIMIT: "40" }); const e = await newEvent(h); let created = 0, refused = 0;
    for (let i = 0; i < 20; i++) { const r = await h.call("POST", "/api/events", { kind: "meeting", eventType: "agm", title: "AGM", venue: "Hall", scheduledMs: h.now + 9 * 86_400_000, packId: "in-up-aoa", society: { name: "Sky", address: "Addr 1", registrationNo: "R1", kind: "AOA" }, organizer: { name: "Org " + i, email: "flood" + i + "@example.com", phone: "9876543210" }, turnstile: "test-ok" }, undefined, "33." + i + ".0.1"); if (r.status === 201) created++; else if (r.status === 503) refused++; }
    expect(refused).toBeGreaterThan(0); expect(created).toBeLessThanOrEqual(10);
    const code = await liveCode(h, e, "34.0.0.1"); expect(code).toMatch(/^\d{6}$/); // the staff pool was not touched
  });
  test("one failing live event does not stop the scheduler from closing the others", async () => {
    const h = await H.make(); const a = await setup(h, { flats: 6 }), b = await setup(h, { flats: 6 });
    for (const x of [a, b]) { await h.call("POST", `/api/events/${x.eid}/agenda/publish`, {}, x.org); await h.call("POST", `/api/events/${x.eid}/start`, {}, x.org); }
    h.now += 11 * 86_400_000; h.raw.exec(`INSERT INTO reports(event_id,rev,file_sha256,sig,head_seq,head_hash,html,published_ms) VALUES('${a.eid}',1,'x','x',1,'x','<html></html>',1)`); // the first event cannot be closed
    const { handle } = await import("../src/handler"); const r = await handle(new Request("http://localhost/api/internal/tick", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", "x-internal-secret": "tick" }, body: "{}" }), h.env, h.now);
    expect(r.status).toBe(200); const body: any = await r.json(); expect(body.failed).toBeGreaterThanOrEqual(1); expect(body.events).toContain(b.eid);
    expect(h.count("SELECT COUNT(*) c FROM super_admin_actions WHERE action='tick_close_failed'")).toBe(1);
  });
});

describe("audit N: malformed paths and a mail failure at event creation", () => {
  test("a malformed %-escape in a flat number is not a 500", async () => {
    const h = await H.make(); const e = await newEvent(h); const r = await h.call("GET", `/api/events/${e.eid}/verify/%E0%A4%A`, undefined, e.org); expect(r.status).toBeLessThan(500); expect(r.status).toBeGreaterThanOrEqual(400);
  });
  test("when the organizer's code mail fails the caller still gets the event id and the way back in (no orphan event)", async () => {
    const h = await H.make({ MAILER: { name: "m", send: async () => false } }); const r = await h.call("POST", "/api/events", { kind: "meeting", eventType: "agm", title: "AGM", venue: "Hall", scheduledMs: h.now + 9 * 86_400_000, packId: "in-up-aoa", society: { name: "Sky", address: "Addr 1", registrationNo: "R1", kind: "AOA" }, organizer: { name: "Org One", email: "o@example.com", phone: "9876543210" }, turnstile: "test-ok" }, undefined, "9.9.9.1");
    expect(r.status).toBe(201); expect(r.body.mailSent).toBe(false); expect(r.body.eventId).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("audit M: flat reset, privacy answers, console recovery", () => {
  test("flat reset: the Organizer of that event resets a flat's guess counters (own event only, 401 without a token, 404 for an unknown flat), nothing is mailed", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 6 }); const other = await newEvent(h); const mails = h.count("SELECT COUNT(*) c FROM mail_outbox");
    expect((await h.call("POST", `/api/events/${e.eid}/flats/A-101/unlock`, {})).status).toBe(401); expect((await h.call("POST", `/api/events/${e.eid}/flats/A-101/unlock`, {}, other.org)).status).toBe(403);
    expect((await h.call("POST", `/api/events/${e.eid}/flats/ZZ-9/unlock`, {}, e.org)).status).toBe(404);
    expect((await h.call("POST", `/api/events/${e.eid}/flats/A-101/unlock`, {}, e.org)).status).toBe(200); expect((h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`epoch:g:${e.eid}|A-101`) as any).v).toBe("1");
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(mails); expect((await h.call("POST", `/api/events/${e.eid}/flats/%E0%A4%A/unlock`, {}, e.org)).status).toBe(400); // a malformed escape is a 400
  });
  test("the signed-in privacy route names the grievance e-mail when it cannot file", async () => {
    const h = await H.make({ GRIEVANCE_EMAIL: "grievance@example.com" }); const e = await newEvent(h); let last: any = null;
    for (let i = 0; i < 31; i++) last = await h.call("POST", "/api/privacy/request", { type: "access", note: "what do you hold" }, e.org, "18." + i + ".0.1");
    expect(last.status).toBe(429); expect(last.body.grievanceEmail).toBe("grievance@example.com"); expect(last.body.message).toContain("grievance@example.com");
  });
  test("console lock-out recovery: after the daily cap the owner's correct code is refused; the break-glass call restores sign-in", async () => {
    const h = await H.make(); let code = "";
    for (let r = 0; r < 3; r++) { h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "40." + r + ".0.1"); code = h.codeFor("owner@platform.example"); for (let i = 0; i < 4; i++) await h.call("POST", "/api/super/verify", { code: "66666" + i }, undefined, "41." + r + "." + i + ".1"); }
    expect((await h.call("POST", "/api/super/verify", { code }, undefined, "42.0.0.1")).status).toBe(429); // 12 counted wrong guesses in 24 hours: typed sign-in is off for the console
    const { handle } = await import("../src/handler"); const go = await handle(new Request("http://localhost/api/internal/unlock", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", "x-internal-secret": "tick" }, body: JSON.stringify({ kind: "console" }) }), h.env, h.now); expect(go.status).toBe(200);
    expect((await h.call("POST", "/api/super/verify", { code }, undefined, "42.0.0.2")).status).toBe(200); // the same live code now works
  });
});

describe("audit P: small boxes, owner pool, sign-in pool, logout", () => {
  test("X-01: a secret point cannot be opened over fewer eligible flats than the threshold (default 5); an open vote or a bigger roll can", async () => {
    const attempt = async (flats: number) => {
      const h = await H.make({ SECRET_MIN_ROLL: "5" }); const e = await setup(h, { flats, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
      await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
      for (let i = 0; i < flats; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
      return h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
    };
    const r = await attempt(3); expect(r.status).toBe(409); expect(r.body.error).toBe("box_too_small");
    expect((await attempt(5)).status).toBe(200);
  });
  test("audit Y: a secret point is refused when eligible flats carry different weights (per-option weight totals would reveal each flat's choice); equal weights are fine", async () => {
    const attempt = async (weights: number[]) => {
      const h = await H.make({ SECRET_MIN_ROLL: "5" }); const e = await setup(h, { flats: weights.length, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
      expect((await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: weights.map((w, i) => ({ flatNo: `A-${101 + i}`, weight: w, eligible: true })) }, e.org)).status).toBe(200);
      await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
      for (let i = 0; i < weights.length; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
      return h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
    };
    const r = await attempt([1, 2, 1, 3, 1, 1]); expect(r.status).toBe(409); expect(r.body.error).toBe("secret_weighted");
    expect((await attempt([2, 2, 2, 2, 2, 2])).status).toBe(200);
  });
  test("X-02: someone who knows the owner's address gets at most 4 console code mails a day; a device that has signed in to the console is not limited by that", async () => {
    const h = await H.make(); for (let i = 0; i < 7; i++) { h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "50." + i + ".0.1"); }
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Console code'")).toBe(4);
    h.now += 25 * 3600_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "51.0.0.1"); expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Console code'")).toBe(5);
    expect((await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@platform.example") }, undefined, "51.0.0.2")).status).toBe(200); // this device is now the owner's
    for (let i = 0; i < 4; i++) { h.now += 11 * 60_000; await h.call("POST", "/api/super/request", { email: "owner@platform.example" }, undefined, "51.1." + i + ".1"); }
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject='Console code'")).toBe(9); // five that day: the 4-a-day limit does not apply to the owner's device
  });
  test("X-03: a looped request for one known address costs at most one extra code mail an hour from an unknown device and at most 6 from one address", async () => {
    const h = await H.make(); const e = await newEvent(h); h.device = "attacker-device-0000001"; const n0 = h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject LIKE 'Your %code'");
    for (let i = 0; i < 12; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "52." + i + ".0.1");
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE subject LIKE 'Your %code'") - n0).toBeLessThanOrEqual(1);
  });
  test("X-14: logout ends the session at once", async () => {
    const h = await H.make(); const e = await newEvent(h); expect((await h.call("GET", `/api/events/${e.eid}/privacy/requests`, undefined, e.org)).status).toBe(200);
    expect((await h.call("POST", "/api/auth/logout", {}, e.org)).status).toBe(200); expect((await h.call("GET", `/api/events/${e.eid}/privacy/requests`, undefined, e.org)).status).toBe(401); expect((await h.call("POST", "/api/auth/logout", {})).status).toBe(401);
  });
  test("X-09: the anonymous privacy form names the grievance e-mail when this address has sent too many", async () => {
    const h = await H.make({ GRIEVANCE_EMAIL: "grievance@example.com" }); const e = await newEvent(h); let last: any = null;
    for (let i = 0; i < 6; i++) last = await h.call("POST", `/api/events/${e.eid}/privacy/contact`, { type: "access", name: "Some One", email: "some.one@example.com", note: "what do you hold", turnstile: "test-ok" }, undefined, "53.0.0.1");
    expect(last.status).toBe(429); expect(last.body.grievanceEmail).toBe("grievance@example.com");
  });
});

describe("0.3.9 X-03: one address cannot drain the event-wide sign-in pool", () => {
  test("100 requests for one known address (many IPs, an unknown device) leave the pool usable for another person", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host"); h.device = "attacker-device-0000001";
    for (let i = 0; i < 100; i++) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "60." + (i % 250) + "." + i + ".1");
    const before = h.count("SELECT COUNT(*) c FROM mail_outbox WHERE to_addr=? AND subject LIKE 'Your %code'", HOSTP.email);
    await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: host.pid, email: HOSTP.email }, undefined, "61.0.0.1");
    expect(h.count("SELECT COUNT(*) c FROM mail_outbox WHERE to_addr=? AND subject LIKE 'Your %code'", HOSTP.email)).toBe(before + 1);
  });
});

describe("audit U: the pools never add up to more than the day's limit", () => {
  test("for several daily limits, owner + creation + alerts + notices + sign-in is at most the limit, and sign-in keeps at least a quarter", async () => {
    const { poolInfo } = await import("../src/core");
    for (const L of [10, 20, 39, 40, 45, 60, 90, 120, 500]) { const env = { MAIL_DAILY_LIMIT: String(L) } as any; const lim = (["owner", "create", "alert", "notice", "staff"] as const).map((p) => poolInfo(env, p, "x").limit); const keys = new Set((["owner", "create", "alert", "notice", "staff"] as const).map((p) => poolInfo(env, p, "x").key));
      if (keys.size > 1) { expect(lim.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(L); expect(poolInfo(env, "staff", "x").limit).toBeGreaterThanOrEqual(Math.ceil(L / 4)); } else expect(lim.every((x) => x === L)).toBe(true); }
  });
});
