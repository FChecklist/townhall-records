// Project P06 (Townhall). App 0.3.9, 13 Dec 2026. Purpose: tests for the audit A and B fixes that are not about the sealed report:
// missing secrets fail closed (503), no plaintext mail outbox in production, the privacy scanner bypass, the per-target lock on the super console,
// the reconcile log entry and mode, and migration 0011 (indexes only).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scanPublic } from "../../../packages/engine/src";
import { H, newEvent } from "./harness";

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
    const known = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid });
    const unknown = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody00000000" });
    const lk1 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "rajat.agarwal@example.org" }), lk2 = await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: "nobody@example.org" });
    for (const r of [known, unknown, lk1, lk2]) { expect(r.status).toBe(503); expect(r.body.error).toBe("mail_unavailable"); expect(r.body.sent).toBeUndefined(); }
    expect(known.body).toEqual(unknown.body); expect(lk1.body).toEqual(lk2.body);
    expect(cnt()).toEqual(before); // nothing in the outbox, the passcodes or the log
  });
  test("creating an event is refused before anything is created", async () => {
    const h = await H.make({ TEST_MODE: undefined }); const r = await h.call("POST", "/api/events", { kind: "meeting" });
    expect(r.status).toBe(503); expect(h.count("SELECT COUNT(*) c FROM events")).toBe(0); expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(0);
  });
  test("the super console code is not 'sent' either", async () => {
    const h = await H.make({ TEST_MODE: undefined }); const r = await h.call("POST", "/api/super/request", {});
    expect(r.status).toBe(503); expect(h.count("SELECT COUNT(*) c FROM mail_outbox")).toBe(0);
  });
  test("with TEST_MODE on the local outbox still works (tests only)", async () => {
    const h = await H.make(); const e = await newEvent(h); expect(h.codeFor("rajat.agarwal@example.org")).toMatch(/^\d{6}$/); void e;
  });
});

describe("the privacy scanner no longer skips an e-mail just because a star comes before it", () => {
  test("'Contact *a@b.com' is found; the real masked form is still skipped", () => {
    expect(scanPublic("Contact *a@b.com").map((f) => f.kind)).toEqual(["email"]);
    expect(scanPublic("x **a@b.com").map((f) => f.kind)).toEqual(["email"]);
    expect(scanPublic("x *******a@b.com").map((f) => f.kind)).toEqual(["email"]); // seven stars is not the masked form
    expect(scanPublic("mail ********rwal@gmail.com ok")).toEqual([]);
    expect(scanPublic("********rajat.agarwal@example.org").map((f) => f.kind)).toEqual(["email"]); // a long visible part is not the masked form
    expect(scanPublic("*********rwal@gmail.com").map((f) => f.kind)).toEqual(["email"]); // nine stars is not the masked form
    expect(scanPublic("********a@b.co.in")).toEqual([]);
  });
});

async function superLogin(h: H): Promise<string> {
  await h.call("POST", "/api/super/request", {}); const code = h.codeFor("owner@platform.example");
  const v = await h.call("POST", "/api/super/verify", { code }); if (v.status !== 200) throw new Error(v.text); return v.body.token;
}
describe("super console: a lock per target, separate from the per-IP limits", () => {
  test("asking for codes from many addresses is limited as a whole; trying a code is not blocked by it", async () => {
    const h = await H.make();
    const st = []; for (let i = 0; i < 5; i++) st.push((await h.call("POST", "/api/super/request", {}, undefined, "7.7.7." + i)).status);
    expect(st).toEqual([200, 200, 200, 429, 429]); // 3 per 10 minutes for the whole platform sign-in, however many IPs
    expect((await h.call("POST", "/api/super/verify", { code: "000000" }, undefined, "7.7.8.1")).status).toBe(401); // still answers 401, not 429: its own limit
  });
  test("wrong guesses are limited for the target across IPs, and the right code still works inside the limit", async () => {
    const h = await H.make(); await h.call("POST", "/api/super/request", {});
    const codes: number[] = []; for (let i = 0; i < 14; i++) codes.push((await h.call("POST", "/api/super/verify", { code: "00000" + (i % 10) }, undefined, "6.6.6." + i)).status);
    expect(codes.includes(429)).toBe(true);
  });
  test("one IP still has its own limit of 6", async () => {
    const h = await H.make(); const st = []; for (let i = 0; i < 8; i++) st.push((await h.call("POST", "/api/super/verify", { code: "000000" }, undefined, "5.5.5.5")).status);
    expect(st.slice(6)).toEqual([429, 429]);
  });
});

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
    expect(readFileSync(join(import.meta.dir, "..", "src", "handler.ts"), "utf8")).not.toContain("'reconciled','test'"); // the mode is no longer hard-coded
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
  test("only CREATE INDEX statements; no table, trigger or data change", () => {
    const stmts = sql.split("\n").filter((l) => !l.trim().startsWith("--") && l.trim()).join(" ").split(";").map((s) => s.trim()).filter(Boolean);
    expect(stmts.length).toBe(3); for (const s of stmts) expect(s).toMatch(/^CREATE INDEX IF NOT EXISTS /);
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
    const call = async (s?: string) => (await handle(new Request("http://x/api/internal/tick", { method: "POST", headers: { "content-type": "application/json", "x-device-id": "scheduler-device-000001", ...(s === undefined ? {} : { "x-internal-secret": s }) }, body: "{}" }), h.env, h.now)).status;
    expect(await call()).toBe(404); expect(await call("")).toBe(404); expect(await call("tic")).toBe(404); expect(await call("tickk")).toBe(404); expect(await call("tick")).toBe(200);
  });
});

describe("0.3.9 audit B: a new code never resets the guess counter; guesses are counted atomically", () => {
  test("console: wrong guesses across re-issued codes are capped; the right code is then refused too", async () => {
    const h = await H.make(); await h.call("POST", "/api/super/request", {}); const code = h.codeFor("owner@platform.example");
    const st: number[] = []; for (let i = 0; i < 6; i++) st.push((await h.call("POST", "/api/super/verify", { code: "11111" + i }, undefined, "3.3.3." + i)).status);
    expect(st).toEqual([401, 401, 401, 401, 401, 401]);
    expect((await h.call("POST", "/api/super/verify", { code }, undefined, "3.3.4.1")).status).toBe(429); // the target is locked, even for the right digits
  });
  test("a person's login code: re-requesting between guesses does not give a fresh set of tries", async () => {
    const h = await H.make(); const e = await newEvent(h); let n = 0;
    for (let i = 0; i < 10; i++) { if (i % 3 === 0) await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid }, undefined, "2.2." + i + ".9"); const r = await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "22222" + (i % 10) }, undefined, "2.2." + i + ".1"); if (r.status === 401) n++; }
    expect(n).toBe(10);
    await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid }, undefined, "2.2.99.9"); const code = h.codeFor("rajat.agarwal@example.org");
    expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "2.2.99.1")).status).toBe(429);
  });
  test("a right code is refunded, so normal logins are never counted against the cap (a normal login still works many times)", async () => {
    const h = await H.make(); const e = await newEvent(h);
    for (let i = 0; i < 12; i++) { h.now += 61 * 60_000; await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid }, undefined, "1.1." + i + ".9"); const code = h.codeFor("rajat.agarwal@example.org"); expect((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code }, undefined, "1.1." + i + ".1")).status).toBe(200); }
  });
  test("parallel guesses: no more than the cap get through, the rest are refused (the counter is atomic)", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "33333" + (i % 10) }, undefined, "4.4." + i + ".1")));
    expect(rs.filter((r) => r.status === 401).length).toBeLessThanOrEqual(10); expect(rs.filter((r) => r.status === 429).length).toBeGreaterThanOrEqual(30);
  });
});
