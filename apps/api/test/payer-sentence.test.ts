// Project: TOWNHALL. Version 0.4.1. Change CHG-TOWNHALL-20261227-001 (proposed). 27 Dec 2026.
// Purpose: after checkout the payer hears one sentence.
import { afterEach, describe, expect, test } from "bun:test";
import { H, newEvent } from "./harness";
import { PAY_CLAIM } from "../src/payments";

const realFetch = globalThis.fetch; afterEach(() => { globalThis.fetch = realFetch; });
function central(o: { down?: boolean; refuse?: boolean } = {}) {
  const seen = { orders: 0 };
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url);
    if (u.endsWith("/api/pay/order")) return new Response(JSON.stringify({ ok: true, txn_id: "TWN-1", keyId: "rzp_live_stub", orderId: "order_stub1" }));
    if (u.endsWith("/api/pay/verify")) { if (o.down) throw new Error("down"); if (o.refuse) return new Response(JSON.stringify({ error: "no match" }), { status: 409 }); return new Response(JSON.stringify({ ok: true, paid: true, status: "captured" })); }
    return realFetch(url, init);
  }) as any;
  return seen;
}
const live = () => H.make({ PAY_SERVICE_KEY: "k", PAY_SITE: "townhall.pages.dev", RAZORPAY_WEBHOOK_SECRET: "s" });
const checkout = (order: string, payment: string) => ({ razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature: "abcdefghij" });
const tokenOf = (path: string) => path.replace("/pay/", "");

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

