// Project: TOWNHALL. Version 0.4.1. Change CHG-TOWNHALL-20261227-001 (proposed). 27 Dec 2026.
// Purpose: paying again never makes a second paid order; after checkout the payer hears one sentence; erasing covers the values kept outside the person's own key.
import { afterEach, describe, expect, test } from "bun:test";
import { ORG, H, newEvent } from "./harness";
import { PAY_CLAIM } from "../src/payments";

const realFetch = globalThis.fetch; afterEach(() => { globalThis.fetch = realFetch; });
function central(o: { down?: boolean; refuse?: boolean } = {}) {
  const seen = { orders: 0 };
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url);
    if (u.endsWith("/api/pay/order")) { seen.orders++; return new Response(JSON.stringify({ ok: true, txn_id: "TWN-" + seen.orders, keyId: "rzp_live_stub", orderId: "order_stub" + seen.orders })); }
    if (u.endsWith("/api/pay/verify")) { if (o.down) throw new Error("down"); if (o.refuse) return new Response(JSON.stringify({ error: "no match" }), { status: 409 }); return new Response(JSON.stringify({ ok: true, paid: true, status: "captured" })); }
    return realFetch(url, init);
  }) as any;
  return seen;
}
const live = () => H.make({ PAY_SERVICE_KEY: "k", PAY_SITE: "townhall.pages.dev", RAZORPAY_WEBHOOK_SECRET: "s" });
const checkout = (order: string, payment: string) => ({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: "abcdefghij" });
const tokenOf = (path: string) => path.replace("/pay/", "");

describe("one paid payment per event", () => {
  test("asking to pay again returns the open payment and order; no second central order", async () => {
    const seen = central(); const h = await live(); const e = await newEvent(h);
    const a = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body, b = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body;
    expect(b).toMatchObject({ paymentId: a.paymentId, orderId: a.orderId, keyId: a.keyId, txnId: a.txnId });
    const link = (await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org)).body; expect(link.paymentId).toBe(a.paymentId); expect(seen.orders).toBe(1);
  });
});

describe("after the payment window", () => {
  for (const [name, o, status] of [["the service cannot be reached", { down: true }, 502], ["the service refuses", { refuse: true }, 409]] as const) {
    test(`${name}: the payer is told the one sentence`, async () => {
      central(o); const h = await live(); const e = await newEvent(h);
      const link = (await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org)).body;
      const r = await h.call("POST", `/api/pay/link/${tokenOf(link.payPath)}/verify`, checkout("order_stub1", "pay_rzp1"));
      expect(r.status).toBe(status); expect(r.body.message).toBe(PAY_CLAIM);
    });
  }
});

describe("erasing covers what was kept outside the person's key", () => {
  test("payer note and privacy request text of the erased person, and the sign-in lookup", async () => {
    central(); const h = await live(); const e = await newEvent(h);
    const link = (await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org)).body;
    await h.call("POST", `/api/pay/link/${tokenOf(link.payPath)}/payer`, { name: "Payer Person", email: ORG.email });
    await h.call("POST", `/api/events/${e.eid}/privacy/contact`, { type: "access", name: "Payer Person", email: ORG.email, note: "please show my data", turnstile: "test-ok" });
    const me = (await h.call("GET", "/api/me/data", undefined, e.org)).body.person.id;
    const r = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: me, reason: "asked to be erased" }, e.org); expect(r.status).toBe(200);
    expect(h.raw.query("SELECT v FROM kv_state WHERE k=?").get("payer:" + link.paymentId)).toEqual({ v: "" });
    expect(h.count("SELECT COUNT(*) c FROM subject_keys WHERE ref LIKE 'r:%' AND wrapped_key IS NULL")).toBe(1);
    const before = h.count("SELECT COUNT(*) c FROM passcodes");
    expect((await h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: ORG.email, turnstile: "test-ok" })).status).toBe(200);
    expect(h.count("SELECT COUNT(*) c FROM passcodes")).toBe(before);
  });
  test("a flat's check-in name in the handshake row", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.raw.query("INSERT INTO handshakes(id,event_id,flat_no,monitor_pid,monitor_hash,voter_hash,link_hash,created_ms,expires_ms,kind,attendee_name,mobile_masked,mobile_fp) VALUES('hs_1',?,'A-101','p','m','v','l',1,2,'official','Some Name','98******10','fp')").run(e.eid);
    expect((await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { flatNo: "A-101", reason: "owner asked" }, e.org)).status).toBe(200);
    expect(h.raw.query("SELECT attendee_name, mobile_masked, mobile_fp FROM handshakes").get()).toEqual({ attendee_name: "", mobile_masked: null, mobile_fp: null });
  });
});
