// PAY-FIX-2 (finding C3). Project TOWNHALL, version 0.3.4, change id CHG-TOWNHALL-20261218-PAYFIX2.
// Purpose: the TEST_MODE flag opens test payments and the Turnstile test token. It must never be
// committed as on, and it must never work on the production hosts, even if the flag is set there by mistake.
// These tests drive the real API with different host spellings and must fail on the old code.
// The host-name rules themselves are tested in test-mode-guard-hosts.test.ts.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { handle } from "../src/handler";
import { H, HOSTP, appointVerified, newEvent } from "./harness";

/** Counts the rows in the payments table that are marked paid. */
const paidCount = (h: H) => h.count("SELECT COUNT(*) AS c FROM payments WHERE state='paid'");

/** Runs a function and collects anything it writes with console.warn, so the test can check the guard logged it. */
async function withWarnings<T>(fn: () => Promise<T>): Promise<{ result: T; warnings: string[] }> {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(" ")); };
  try { return { result: await fn(), warnings }; } finally { console.warn = original; }
}

/** Signs a body the way the webhook expects (HMAC-SHA256 hex over the raw body). */
async function sign(secret: string, raw: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw))), (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Opens a payment on the test host (where test mode is allowed), so a later call on another host has a real payment to aim at. */
async function openPaymentOnTestHost(h: H, eid: string, token: string): Promise<string> {
  h.host = "x";
  const r = await h.call("POST", `/api/events/${eid}/pay`, {}, token);
  if (r.status !== 201) throw new Error("pay failed on test host: " + r.text);
  return r.body.paymentId as string;
}

/** Sends the test-payment confirm to the given host name. */
async function confirmOn(h: H, host: string, eid: string, pid: string, token: string) {
  h.host = host;
  return h.call("POST", "/api/pay/test-confirm", { eventId: eid, paymentId: pid }, token);
}

/** Spellings of the production hosts. Every one must refuse test mode (404 on the confirm route). */
const PRODUCTION_SPELLINGS = [
  "townhall-records.com",
  "townhall-records.com.", // trailing dot: the same host (audit PAY2-A1 and PAY2-B1, M1)
  "TOWNHALL-RECORDS.COM",
  "townhall-records.com:8443",
  "user@townhall-records.com",
  "console.townhall-records.com",
  "x.townhall-records.com.",
  "Console.Townhall-Records.com",
  "aoa-rwa.pages.dev",
  "abc123.aoa-rwa.pages.dev",
];

/** Spellings that are NOT the production site. Test mode must keep working on them (positive controls). */
const NON_PRODUCTION_SPELLINGS = [
  "x",
  "localhost",
  "notTownhall-records.com",
  "townhall-records.com.evil.test",
  "mytownhall-records.com",
  "xtownhall-records.com",
  "evil-townhall-records.com",
];

describe("TEST_MODE guard (PAY-FIX-2, finding C3)", () => {
  test("the committed wrangler.toml does not turn TEST_MODE on", () => {
    // The deploy config is what Cloudflare reads. A committed "1" here would ship test payments to production.
    const toml = readFileSync(join(import.meta.dir, "../wrangler.toml"), "utf8");
    expect(toml).not.toMatch(/^\s*TEST_MODE\s*=/m);
  });

  test("the test host still runs test payments when the flag is on", async () => {
    // Positive control: local development and the existing tests must keep working.
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const r = await h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pid }, e.org);
    expect(r.status).toBe(200);
    expect(paidCount(h)).toBe(1);
  });

  test("production host: the test-confirm route is refused even with the flag on", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const { result: r, warnings } = await withWarnings(() => confirmOn(h, "townhall-records.com", e.eid, pid, e.org));
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
    expect(warnings.some((w) => w.includes("production host"))).toBe(true);
  });

  test("production host: a new payment is refused, not turned into a test payment", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "townhall-records.com";
    const r = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    expect(r.status).toBe(503);
    expect(r.body.error).toBe("pay_disabled");
  });

  test("production host: the Turnstile test token is refused", async () => {
    const h = await H.make(); await newEvent(h);
    h.host = "townhall-records.com";
    const r = await h.call("POST", "/api/events", {
      kind: "meeting", eventType: "agm", title: "AGM", venue: "Hall", scheduledMs: h.now + 9 * 86_400_000, packId: "in-up-aoa", country: "IN", useRecommended: true,
      society: { name: "Green Park Apartments", address: "12 Park Road, Lucknow", registrationNo: "REG/2020/118", kind: "AOA" },
      organizer: { name: "Rajat Agarwal", email: "rajat.agarwal@example.org", phone: "9876543210" }, turnstile: "test-ok",
    });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe("turnstile");
  });

  test("production host: a stored test payment is shown as test but cannot be paid there (round 6: the view shows the stored mode)", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const token = (link.body.payPath as string).replace("/pay/", "");
    h.host = "townhall-records.com";
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("test");
    expect(view.body.testPayable).toBe(false);
    const pay = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(pay.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("production host: the webhook test branch is refused even with a valid signature", async () => {
    const h = await H.make({ PAY_WEBHOOK_SECRET: "whsec-test-only" }); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const raw = JSON.stringify({ state: "paid", eventId: e.eid, paymentId: pid });
    const sig = await sign("whsec-test-only", raw);
    const r = await handle(new Request("http://townhall-records.com/api/pay/webhook", { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "cf-connecting-ip": "8.8.8.8", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0 (test)" }, body: raw }), h.env, h.now);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("test host: the signed webhook test branch works (control for the test above)", async () => {
    // Same request as the production-host test, on the test host. It must succeed, so the refusal above is the guard and not a broken request.
    const h = await H.make({ PAY_WEBHOOK_SECRET: "whsec-test-only" }); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const raw = JSON.stringify({ state: "paid", eventId: e.eid, paymentId: pid });
    const sig = await sign("whsec-test-only", raw);
    const r = await handle(new Request("http://x/api/pay/webhook", { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "cf-connecting-ip": "8.8.8.8", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0 (test)" }, body: raw }), h.env, h.now);
    expect(r.status).toBe(200);
    expect(paidCount(h)).toBe(1);
  });

  for (const host of PRODUCTION_SPELLINGS) {
    test(`production spelling "${host}" refuses test-confirm`, async () => {
      const h = await H.make(); const e = await newEvent(h);
      const pid = await openPaymentOnTestHost(h, e.eid, e.org);
      const r = await confirmOn(h, host, e.eid, pid, e.org);
      expect(r.status).toBe(404);
      expect(paidCount(h)).toBe(0);
    });
  }

  for (const host of NON_PRODUCTION_SPELLINGS) {
    test(`non-production spelling "${host}" keeps test-confirm working`, async () => {
      const h = await H.make(); const e = await newEvent(h);
      const pid = await openPaymentOnTestHost(h, e.eid, e.org);
      const r = await confirmOn(h, host, e.eid, pid, e.org);
      expect(r.status).toBe(200);
      expect(paidCount(h)).toBe(1);
    });
  }

  test("the forwarded-host header is not trusted: a request to x with X-Forwarded-Host set to production keeps test mode", async () => {
    // The guard reads only the address the request was sent to. A client can set X-Forwarded-Host, so it must not change the decision.
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const r = await handle(new Request("http://x/api/pay/test-confirm", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-host": "townhall-records.com", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0 (test)", authorization: "Bearer " + e.org }, body: JSON.stringify({ eventId: e.eid, paymentId: pid }) }), h.env, h.now);
    expect(r.status).toBe(200);
  });

  test("the forwarded-host header is not trusted: a request to production with X-Forwarded-Host set to x is still refused", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    const r = await handle(new Request("http://townhall-records.com/api/pay/test-confirm", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-host": "x", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0 (test)", authorization: "Bearer " + e.org }, body: JSON.stringify({ eventId: e.eid, paymentId: pid }) }), h.env, h.now);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });
});

// ---- A live payment is never completed by a test route (PAY-FIX-2 round 4, audit B4 MAJOR-1) ----
// With the IT Services central service configured, a payment is a LIVE order, on any host. The three test routes
// (test-confirm, the pay-link test payment, the test webhook branch) must refuse it even when TEST_MODE is on and the
// request comes from a host that is not on the production list. The central order call is stubbed: nothing leaves the machine.
describe("a live payment is never completed by a test route (PAY-FIX-2 round 4)", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  const env = { PAY_SERVICE_KEY: "site-key-123", PAY_SITE: "townhall.pages.dev", PAY_WEBHOOK_SECRET: "whsec-test-only" };
  const NON_LISTED = "preview.example.test"; // not a production host, but TEST_MODE is on here

  /** Creates a live payment and a pay link for it, both on the test host with the central service configured. */
  async function liveRowAndLink() {
    globalThis.fetch = (async (url: any, init: any) => {
      if (String(url).endsWith("/api/pay/order")) return new Response(JSON.stringify({ ok: true, orderId: "order_live1", keyId: "rzp_test_stub", txn_id: "TWN-live1" }), { status: 200, headers: { "content-type": "application/json" } });
      return realFetch(url, init);
    }) as any;
    const h = await H.make(env); const e = await newEvent(h);
    h.host = "x";
    const pay = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    expect(pay.status).toBe(201); expect(pay.body.mode).toBe("live");
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    return { h, e, payId: pay.body.paymentId as string, token: (link.body.payPath as string).replace("/pay/", ""), linkPayId: link.body.paymentId as string };
  }

  test("a live payment: the test-confirm route refuses it on a non-listed host with TEST_MODE on", async () => {
    const { h, e, payId } = await liveRowAndLink();
    const r = await confirmOn(h, NON_LISTED, e.eid, payId, e.org);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a live payment: the public pay-link test payment refuses it on a non-listed host (no sign-in)", async () => {
    const { h, token } = await liveRowAndLink();
    h.host = NON_LISTED;
    const r = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a live payment: the signed test webhook branch refuses it on a non-listed host", async () => {
    const { h, linkPayId, e } = await liveRowAndLink();
    h.host = NON_LISTED;
    const raw = JSON.stringify({ state: "paid", eventId: e.eid, paymentId: linkPayId });
    const sig = await sign("whsec-test-only", raw);
    const r = await handle(new Request(`http://${NON_LISTED}/api/pay/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "cf-connecting-ip": "8.8.8.8", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0 (test)" }, body: raw }), h.env, h.now);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a live payment: the pay-link view shows live mode on a non-listed host (the payer is not offered a test button)", async () => {
    const { h, token } = await liveRowAndLink();
    h.host = NON_LISTED;
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("live");
  });
});

// ---- A payment stored as "test" but holding a central order is never completed by a test route (PAY-FIX-2 round 5, audit B5 MAJOR-1) ----
// Payments created by the base code (0.3.3) were stored with mode "test" even when the IT Services central service was
// configured, and their payments row kept the central order id. The mode rule alone does not catch them, so the test
// routes also read the payments row and refuse any payment that holds an order id. The shape is rebuilt here: a test
// payment is opened (no central service, so no order id) and its row then gets an order id, as the base code wrote it.
describe("a legacy row (stored as test, with a central order id) is never completed by a test route (PAY-FIX-2 round 5)", () => {
  const NON_LISTED = "preview.example.test"; // not a production host, so TEST_MODE is on here

  /** Opens a test payment with a pay link, then gives its row a central order id, as a base-era row has. */
  async function legacyRowAndLink() {
    const h = await H.make({ PAY_WEBHOOK_SECRET: "whsec-test-only" }); const e = await newEvent(h);
    h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const pid = link.body.paymentId as string;
    // The payments table is append-only (a trigger refuses UPDATE), so the order id is added as a second "created" row that copies the first.
    h.raw.query("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms,txn_id) SELECT payment_id,event_id,state,mode,?,amount_minor,currency,ref,log_seq,at_ms,txn_id FROM payments WHERE payment_id=? AND state='created' LIMIT 1").run("order_legacy1", pid);
    return { h, e, pid, token: (link.body.payPath as string).replace("/pay/", "") };
  }

  test("control: the same test row without a central order id is completed on a non-listed host", async () => {
    // Without the order id the row is an ordinary local test payment, so the refusals below come from the order-id check and not from a broken request.
    const h = await H.make(); const e = await newEvent(h);
    h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    h.host = NON_LISTED;
    const r = await h.call("POST", `/api/pay/link/${(link.body.payPath as string).replace("/pay/", "")}/test-pay`, {});
    expect(r.status).toBe(200);
    expect(paidCount(h)).toBe(1);
  });

  test("the test-confirm route refuses a legacy row on a non-listed host with TEST_MODE on", async () => {
    const { h, e, pid } = await legacyRowAndLink();
    const r = await confirmOn(h, NON_LISTED, e.eid, pid, e.org);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("the pay-link test payment refuses a legacy row on a non-listed host (no sign-in)", async () => {
    const { h, token } = await legacyRowAndLink();
    h.host = NON_LISTED;
    const r = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("the signed test webhook branch refuses a legacy row on a non-listed host", async () => {
    const { h, pid, e } = await legacyRowAndLink();
    h.host = NON_LISTED;
    const raw = JSON.stringify({ state: "paid", eventId: e.eid, paymentId: pid });
    const sig = await sign("whsec-test-only", raw);
    const r = await handle(new Request(`http://${NON_LISTED}/api/pay/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "cf-connecting-ip": "8.8.8.8", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0" }, body: raw }), h.env, h.now);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("the pay-link view reports live for a legacy row on a non-listed host", async () => {
    const { h, token } = await legacyRowAndLink();
    h.host = NON_LISTED;
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("live");
  });
});

// ---- The organizer's pay mode comes from the server (PAY-FIX-2 round 5, audit B5 MAJOR-2) ----
describe("the organizer's pay mode comes from the server", () => {
  test("on a test host the staff private view says the next payment is a test", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "x";
    const r = await h.call("GET", `/api/events/${e.eid}/private`, undefined, e.org);
    expect(r.status).toBe(200);
    expect(r.body.payMode).toBe("test");
  });

  test("on a production host the next payment is live (and is refused, as before)", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "townhall-records.com";
    const r = await h.call("GET", `/api/events/${e.eid}/private`, undefined, e.org);
    expect(r.body.payMode).toBe("live");
  });

  test("with the central service configured the next payment is live, even on a test host", async () => {
    const h = await H.make({ PAY_SERVICE_KEY: "site-key-123", PAY_SITE: "townhall.pages.dev" }); const e = await newEvent(h);
    h.host = "x";
    const r = await h.call("GET", `/api/events/${e.eid}/private`, undefined, e.org);
    expect(r.body.payMode).toBe("live");
  });

  test("the desk takes its test wording from the server, not from the static config file", () => {
    const src = readFileSync(join(import.meta.dir, "../public/assets/desk-setup.js"), "utf8");
    expect(src).toContain("ctx.priv?.payMode");
    expect(src).not.toContain("cfg.testMode");
  });
});

// ---- Round 6 (audit PAY2-B6 MAJOR-1): the pay-link view shows what a payment IS; completing it still needs the host guard ----
// The view's "mode" comes from the stored mode and the central order (display only, on any host). "testPayable" is what the
// test-pay route would accept on this host. Completion is not decided by the view: test-pay still refuses here.
describe("the pay-link view shows a payment's own mode (PAY-FIX-2 round 6)", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  const NON_LISTED = "preview.example.test";

  /** Opens a test payment (no central service) with a pay link on the test host. */
  async function testLink() {
    const h = await H.make(); const e = await newEvent(h); h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    return { h, e, pid: link.body.paymentId as string, token: (link.body.payPath as string).replace("/pay/", "") };
  }

  test("a stored test payment is shown as test and is payable on a non-listed host", async () => {
    const { h, token } = await testLink(); h.host = NON_LISTED;
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("test");
    expect(view.body.testPayable).toBe(true);
  });

  test("a stored test payment is shown as test on a listed host, and the test-pay route still refuses it there", async () => {
    const { h, token } = await testLink(); h.host = "townhall-records.com";
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("test");
    expect(view.body.testPayable).toBe(false);
    const pay = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(pay.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a stored live payment (central order) is shown as live on a test host and on a listed host, and is not payable as a test", async () => {
    globalThis.fetch = (async (url: any, init: any) => {
      if (String(url).endsWith("/api/pay/order")) return new Response(JSON.stringify({ ok: true, orderId: "order_live2", keyId: "rzp_test_stub", txn_id: "TWN-live2" }), { status: 200, headers: { "content-type": "application/json" } });
      return realFetch(url, init);
    }) as any;
    const h = await H.make({ PAY_SERVICE_KEY: "site-key-123", PAY_SITE: "townhall.pages.dev" }); const e = await newEvent(h); h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const token = (link.body.payPath as string).replace("/pay/", "");
    for (const host of ["x", "townhall-records.com"]) {
      h.host = host;
      const view = await h.call("GET", `/api/pay/link/${token}`);
      expect(view.body.mode).toBe("live");
      expect(view.body.testPayable).toBe(false);
    }
    h.host = "x";
    const pay = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(pay.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a legacy row (stored test, holding a central order id) is shown as live on a non-listed and on a listed host", async () => {
    const { h, pid, token } = await testLink();
    // The payments table is append-only, so the order id is added as a second created row that copies the first.
    h.raw.query("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms,txn_id) SELECT payment_id,event_id,state,mode,?,amount_minor,currency,ref,log_seq,at_ms,txn_id FROM payments WHERE payment_id=? AND state='created' LIMIT 1").run("order_legacy2", pid);
    for (const host of [NON_LISTED, "townhall-records.com"]) {
      h.host = host;
      const view = await h.call("GET", `/api/pay/link/${token}`);
      expect(view.body.mode).toBe("live");
      expect(view.body.testPayable).toBe(false);
    }
  });

  test("the receipt for a test payment says it was a test, and the payer's test button needs the server's testPayable flag", () => {
    // Wording and gating in the payer page (apps/api/public/assets/pay.js). A string check: the browser code is not run here.
    const src = readFileSync(join(import.meta.dir, "../public/assets/pay.js"), "utf8");
    expect(src).toContain("Test payment marked as paid. No money moved.");
    expect(src).toContain("if (d.testPayable)");
    expect(src).toContain("This is a test payment, and it cannot be completed here.");
  });
});

// ---- Round 6 (audit PAY2-A6 / coverage): a test route refuses a payment that has no created row ----
describe("no created row: a test route refuses the payment (PAY-FIX-2 round 6)", () => {
  test("a payment whose created row is gone is refused by test-confirm on a test host", async () => {
    // The payments table is append-only, so the test removes the delete-guard trigger for this in-memory database only, then deletes the created row.
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    h.raw.exec("DROP TRIGGER payments_no_delete");
    h.raw.query("DELETE FROM payments WHERE payment_id=? AND state='created'").run(pid);
    const r = await confirmOn(h, "x", e.eid, pid, e.org);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });
});

// ---- Round 6 (audit PAY2-A6 Major 1): the reconciled row copies the payment's own mode ----
describe("the super-console reconcile row copies the payment's mode (PAY-FIX-2 round 6)", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });

  async function superLogin(h: H): Promise<string> {
    await h.call("POST", "/api/super/request", {}); const code = h.codeFor("owner@platform.example");
    const v = await h.call("POST", "/api/super/verify", { code }); if (v.status !== 200) throw new Error(v.text); return v.body.token;
  }

  test("a live payment reconciled by the super console has a reconciled row with mode live and no order id", async () => {
    globalThis.fetch = (async (url: any, init: any) => {
      if (String(url).endsWith("/api/pay/order")) return new Response(JSON.stringify({ ok: true, orderId: "order_live3", keyId: "rzp_test_stub", txn_id: "TWN-live3" }), { status: 200, headers: { "content-type": "application/json" } });
      return realFetch(url, init);
    }) as any;
    const h = await H.make({ PAY_SERVICE_KEY: "site-key-123", PAY_SITE: "townhall.pages.dev" }); const e = await newEvent(h); h.host = "x";
    const pay = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    expect(pay.status).toBe(201); expect(pay.body.mode).toBe("live");
    const sup = await superLogin(h);
    const r = await h.call("POST", "/api/super/payments/reconcile", { paymentId: pay.body.paymentId, note: "matched to bank" }, sup);
    expect(r.status).toBe(200);
    const row = h.raw.query("SELECT mode, order_id FROM payments WHERE payment_id=? AND state='reconciled'").get(pay.body.paymentId) as any;
    expect(row.mode).toBe("live");
    expect(row.order_id).toBeNull();
    expect(paidCount(h)).toBe(0);
  });

  test("a test payment reconciled by the super console has a reconciled row with mode test (control)", async () => {
    const h = await H.make(); const e = await newEvent(h); h.host = "x";
    const pay = await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    expect(pay.status).toBe(201); expect(pay.body.mode).toBe("test");
    const sup = await superLogin(h);
    await h.call("POST", "/api/super/payments/reconcile", { paymentId: pay.body.paymentId, note: "matched to bank" }, sup);
    const row = h.raw.query("SELECT mode FROM payments WHERE payment_id=? AND state='reconciled'").get(pay.body.paymentId) as any;
    expect(row.mode).toBe("test");
  });
});

// ---- Round 6 (audit PAY2-B6 MINOR): payMode is given only to a member who may pay ----
describe("payMode is given only to a member who may pay (PAY-FIX-2 round 6)", () => {
  test("a host (not the organizer) gets payMode null from the private view", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "x";
    const host = await appointVerified(h, e, HOSTP, "host");
    const r = await h.call("GET", `/api/events/${e.eid}/private`, undefined, host.token);
    expect(r.status).toBe(200);
    expect(r.body.payMode).toBeNull();
  });
});

// ---- Round 7 (audit PAY2-B7 minor, PAY2-A7 minor 2): the reconciled row of a legacy payment is "live" ----
// A legacy payment is stored as test but holds a central order id on its created row. The pay-link view shows it as live,
// so the reconciled row must say live too. Before round 7 the row copied the stored mode ("test").
describe("the reconciled row of a legacy payment is live (PAY-FIX-2 round 7)", () => {
  async function superLogin(h: H): Promise<string> {
    await h.call("POST", "/api/super/request", {}); const code = h.codeFor("owner@platform.example");
    const v = await h.call("POST", "/api/super/verify", { code }); if (v.status !== 200) throw new Error(v.text); return v.body.token;
  }

  test("a legacy payment (stored test, central order id) reconciled by the super console has a reconciled row with mode live", async () => {
    const h = await H.make(); const e = await newEvent(h); h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const pid = link.body.paymentId as string;
    // Same legacy shape as the round-5 tests: a second created row that carries the order id.
    h.raw.query("INSERT INTO payments(payment_id,event_id,state,mode,order_id,amount_minor,currency,ref,log_seq,at_ms,txn_id) SELECT payment_id,event_id,state,mode,?,amount_minor,currency,ref,log_seq,at_ms,txn_id FROM payments WHERE payment_id=? AND state='created' LIMIT 1").run("order_legacy7", pid);
    const sup = await superLogin(h);
    const r = await h.call("POST", "/api/super/payments/reconcile", { paymentId: pid, note: "matched to bank" }, sup);
    expect(r.status).toBe(200);
    const row = h.raw.query("SELECT mode, order_id FROM payments WHERE payment_id=? AND state='reconciled'").get(pid) as any;
    expect(row.mode).toBe("live");
    expect(row.order_id).toBeNull();
  });
});

// ---- Round 7 (audit PAY2-A7 minor 4): the no-created-row refusal for the other two test routes ----
// test-pay and the signed webhook test branch must refuse a payment whose created row is gone, as test-confirm does.
// These tests pass on the previous head as well: the refusal already existed; they add coverage for the two routes.
describe("no created row: the other two test routes refuse the payment (PAY-FIX-2 round 7)", () => {
  test("pay-link test-pay refuses a payment whose created row is gone (no sign-in)", async () => {
    const h = await H.make(); const e = await newEvent(h); h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const pid = link.body.paymentId as string; const token = (link.body.payPath as string).replace("/pay/", "");
    h.raw.exec("DROP TRIGGER payments_no_delete");
    h.raw.query("DELETE FROM payments WHERE payment_id=? AND state='created'").run(pid);
    const r = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("the signed test webhook branch refuses a payment whose created row is gone", async () => {
    const h = await H.make({ PAY_WEBHOOK_SECRET: "whsec-test-only" }); const e = await newEvent(h); h.host = "x";
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    h.raw.exec("DROP TRIGGER payments_no_delete");
    h.raw.query("DELETE FROM payments WHERE payment_id=? AND state='created'").run(pid);
    const raw = JSON.stringify({ state: "paid", eventId: e.eid, paymentId: pid });
    const sig = await sign("whsec-test-only", raw);
    const r = await handle(new Request("http://x/api/pay/webhook", { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "cf-connecting-ip": "8.8.8.8", "x-device-id": h.device ?? "device-test-00000001", "user-agent": "TestBrowser/1.0" }, body: raw }), h.env, h.now);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });
});
