// @ts-nocheck (a test of plain JavaScript files)
// The owner's Rs 1 / US$ 1 test: off by default, owner key needed, fixed price, seven PASS/FAIL steps. Stand-in Moneypenny: no money, no network.
import { describe, expect, test } from "bun:test";
import { handleApi, onRequest } from "../../../functions/paytest/[[path]].js";
import { onRequest as home } from "../../../functions/index.js";

const env = { PAYTEST_ENABLED: "1", PAYTEST_OWNER_KEY: "k".repeat(24), MNP_URL: "https://mnp.test", MNP_KEY: "key", MNP_SECRET: "secret" };
function fake({ balance = 0 } = {}) {
  const calls = [];
  let order = null, paid = false;
  const f = async (url, init = {}) => {
    const u = new URL(url); calls.push((init.method ?? "GET") + " " + u.pathname);
    const ok = (b) => new Response(JSON.stringify({ ok: true, ...b }));
    const body = init.body ? JSON.parse(init.body) : null;
    if (u.pathname === "/v1/game_pay/quote") return ok({ balance, cost_credits: 100, to_buy: { credits: 100, amount_minor: 100, currency: u.searchParams.get("currency") } });
    if (u.pathname === "/v1/game_pay/start") { order = { order_id: "o1", status: "awaiting_payment", credits: 100, amount_minor: 100, currency: body.currency, payframe: { key: "rzp", order_id: "order_1", amount: 100, currency: body.currency } }; return ok({ order }); }
    if (u.pathname === "/v1/game_pay/confirm") { paid = true; order.status = "paid"; return ok({ paid: true }); }
    if (u.pathname === "/v1/game_pay/status") return ok({ order, paid, hold_id: paid ? "h1" : null });
    return ok({ received: true, events: ["payment.captured"] });
  };
  return { f, calls };
}
const call = async (w, path, body, e = env, key = env.PAYTEST_OWNER_KEY) => {
  const r = await handleApi(new Request("https://site.test/paytest/" + path, { method: "POST", headers: { "x-paytest-key": key }, body: JSON.stringify({ email: "owner@example.com", ...body }) }), e, path, w.f);
  return { status: r.status, j: (await r.json()) as any };
};
const results = (a) => a.j.steps.map((s) => s.n + ":" + s.result);

describe("payment test", () => {
  test("off by default: no page, no link, no calls", async () => {
    const w = fake();
    for (const v of [undefined, "0"]) {
      expect((await call(w, "quote", { currency: "INR" }, { ...env, PAYTEST_ENABLED: v })).status).toBe(404);
      expect((await onRequest({ request: new Request("https://site.test/paytest/"), env: { ...env, PAYTEST_ENABLED: v } })).status).toBe(404);
      const page = new Response("<body>x</body>", { headers: { "content-type": "text/html" } });
      expect(await (await home({ request: new Request("https://site.test/"), env: { PAYTEST_ENABLED: v }, next: async () => page })).text()).toBe("<body>x</body>");
    }
    expect(w.calls).toEqual([]);
  });
  test("on: the home page gets the link", async () => {
    const page = new Response("<body>x</body>", { headers: { "content-type": "text/html" } });
    expect(await (await home({ request: new Request("https://site.test/"), env, next: async () => page })).text()).toContain('href="/paytest/"');
  });
  test("wrong key is refused and Moneypenny is not asked", async () => {
    const w = fake();
    expect((await call(w, "quote", { currency: "INR" }, env, "wrong")).status).toBe(403);
    expect(w.calls).toEqual([]);
  });
  for (const currency of ["INR", "USD"]) {
    test(`seven steps pass in ${currency}`, async () => {
      const w = fake();
      const q = await call(w, "quote", { currency });
      expect(results(q)).toEqual(["1:PASS"]);
      const s = await call(w, "start", { ref: q.j.ref });
      expect(results(s)).toEqual(["2:PASS"]);
      expect(s.j.frame.opts.amount).toBe(100);
      const done = { ref: q.j.ref, orderId: s.j.frame.orderId, resp: { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" } };
      expect(results(await call(w, "confirm", done))).toEqual(["4:PASS", "5:PASS", "6:PASS"]);
      expect(results(await call(w, "webhook", done))).toEqual(["7:PASS"]);
    });
  }
  test("existing credits: step 1 fails and no order is opened", async () => {
    const w = fake({ balance: 50 });
    const q = await call(w, "quote", { currency: "INR" });
    expect(results(q)).toEqual(["1:FAIL"]);
    await call(w, "start", { ref: q.j.ref });
    expect(w.calls.some((c) => c.startsWith("POST"))).toBe(false);
  });
});
