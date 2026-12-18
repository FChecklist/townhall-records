// PAY-FIX-2 (finding C3). Project TOWNHALL, version 0.3.4, change id CHG-TOWNHALL-20261218-PAYFIX2.
// Purpose: the TEST_MODE flag opens test payments and the Turnstile test token. It must never be
// committed as on, and it must never work on the production site (townhall-records.com and its
// subdomains), even if the flag is set there by mistake. These tests try to cheat and must fail to cheat.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { handle } from "../src/handler";
import { H, newEvent } from "./harness";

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

/** Opens a payment on the test host (where test mode is allowed), so a later call on the production host has a real payment to aim at. */
async function openPaymentOnTestHost(h: H, eid: string, token: string): Promise<string> {
  h.host = "x";
  const r = await h.call("POST", `/api/events/${eid}/pay`, {}, token);
  if (r.status !== 201) throw new Error("pay failed on test host: " + r.text);
  return r.body.paymentId as string;
}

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
    h.host = "townhall-records.com";
    const { result: r, warnings } = await withWarnings(() => h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pid }, e.org));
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

  test("production host: a pay link cannot be paid with a test payment, and shows live mode", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.host = "x";
    const link = await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org);
    expect(link.status).toBe(201);
    const token = (link.body.payPath as string).replace("/pay/", "");
    h.host = "townhall-records.com";
    const view = await h.call("GET", `/api/pay/link/${token}`);
    expect(view.body.mode).toBe("live");
    const pay = await h.call("POST", `/api/pay/link/${token}/test-pay`, {});
    expect(pay.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("production host: the webhook test branch is refused even with a valid signature", async () => {
    const h = await H.make({ PAY_WEBHOOK_SECRET: "whsec-test-only" }); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    h.host = "townhall-records.com";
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

  test("a subdomain of the production site is treated as production", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    h.host = "console.townhall-records.com";
    const r = await h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pid }, e.org);
    expect(r.status).toBe(404);
    expect(paidCount(h)).toBe(0);
  });

  test("a lookalike host that is not the production site keeps test mode", async () => {
    // "notTownhall-records.com" is a different domain, so the guard must not block it.
    const h = await H.make(); const e = await newEvent(h);
    const pid = await openPaymentOnTestHost(h, e.eid, e.org);
    h.host = "notTownhall-records.com";
    const r = await h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pid }, e.org);
    expect(r.status).toBe(200);
  });
});
