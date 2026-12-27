// Project: TOWNHALL. Change CHG-TOWNHALL-20261228-001 (proposed). 28 Dec 2026.
// Purpose: small payment and scheduler behaviours: a refund never goes backwards, the server-to-server webhook needs no device id.
import { describe, expect, test } from "bun:test";
import { H } from "./harness";
import { handle } from "../src/handler";

const SECRET = "whsec_test_secret";
const hex = async (data: string) => { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data))), (x) => x.toString(16).padStart(2, "0")).join(""); };
const hook = async (h: H, event: string, status: string, id: string) => {
  const raw = JSON.stringify({ event, created_at: Math.floor(h.now / 1000), payload: { refund: { entity: { id: "rfnd_1", payment_id: "pay_1", amount: 100, currency: "INR", status } } } });
  return handle(new Request("http://x/api/pay/webhook", { method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": await hex(raw), "x-razorpay-event-id": id }, body: raw }), h.env, h.now);
};

describe("payment webhook", () => {
  test("is accepted without a device id, and a late 'created' does not undo 'processed'", async () => {
    const h = await H.make({ RAZORPAY_WEBHOOK_SECRET: SECRET });
    expect((await hook(h, "refund.processed", "processed", "evt_a")).status).toBe(200);
    expect((await hook(h, "refund.created", "pending", "evt_b")).status).toBe(200);
    expect(h.raw.query("SELECT status FROM payment_refund").get()).toEqual({ status: "processed" });
  });
});
