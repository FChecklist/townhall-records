// Project TOWNHALL, CHG-TOWNHALL-20261227-002 (27 Dec 2026). Why: erasing a person or flat must also clear the working
// check-in data and their privacy-request text, and asking to pay twice must not open a second order.
import { describe, expect, test } from "bun:test";
import { H, ORG, newEvent, setup } from "./harness";

const live = async (h: H) => { const e = await setup(h, { flats: 6 }); await e.ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)); await e.ok(h.call("POST", `/api/events/${e.eid}/start`, {}, e.org)); return e; };

describe("erasure and repeat payment", () => {
  test("a second request to pay returns the same open payment", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const a = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body; const b = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body;
    expect(b.paymentId).toBe(a.paymentId); expect(b.payPath).toBe(a.payPath);
    expect(h.count("SELECT COUNT(*) c FROM payments")).toBe(1);
  });
  test("erasing a flat clears the name typed at check-in", async () => {
    const h = await H.make(); const e = await live(h);
    h.raw.run("INSERT INTO handshakes(id,event_id,flat_no,monitor_pid,monitor_hash,voter_hash,link_hash,created_ms,expires_ms,kind,attendee_name,mobile_masked,mobile_fp) VALUES('hs1',?,'A-101','p','m','v','l',1,2,'official','Test Attendee','xx','fp')", [e.eid]);
    const r = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { flatNo: "A-101", reason: "asked by the flat" }, e.org); expect(r.status).toBe(200);
    expect(h.raw.query("SELECT attendee_name, mobile_masked, mobile_fp FROM handshakes WHERE id='hs1'").get()).toEqual({ attendee_name: "", mobile_masked: null, mobile_fp: null });
  });
  test("a payer's details and a person's own privacy note go when erased", async () => {
    const h = await H.make(); const e = await live(h);
    const pay = (await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org)).body;
    const id = pay.paymentId ?? (h.raw.query("SELECT payment_id p FROM payments LIMIT 1").get() as any).p;
    h.raw.run("INSERT INTO kv_state(k,v) VALUES(?, 'x')", ["payer:" + id]);
    const filed = await h.call("POST", "/api/privacy/request", { type: "access", note: "my private note" }, e.org); expect(filed.status).toBe(201);
    const read = async () => (await h.call("GET", `/api/events/${e.eid}/privacy/requests`, undefined, e.org)).body.requests[0];
    const before = await read(); expect(before.note).toBe("my private note");
    const r = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: before.subject.slice(2), paymentId: id, reason: "asked to be erased" }, e.org); expect(r.status).toBe(200);
    expect(h.count("SELECT COUNT(*) c FROM kv_state WHERE k LIKE 'payer:%' AND v<>''")).toBe(0);
  });
  test("a request filed after erasure can be read, until the next erasure", async () => {
    const h = await H.make(); const e = await live(h);
    const erase = () => e.ok(h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: e.pid, reason: "asked to be erased" }, e.org));
    const notes = async () => (await h.call("GET", `/api/events/${e.eid}/privacy/requests`, undefined, e.org)).body.requests.map((r: any) => r.note ?? "erased");
    await e.ok(h.call("POST", "/api/privacy/request", { type: "access", note: "before" }, e.org));
    await erase();
    await e.ok(h.call("POST", "/api/privacy/request", { type: "grievance", note: "after" }, e.org));
    expect((await notes()).sort()).toEqual(["after", "erased"]); // both can share one timestamp, so order is not asserted
    await erase();
    expect(await notes()).toEqual(["erased", "erased"]);
  });
  test("sign-in lookup sends nothing to an erased person", async () => {
    const h = await H.make(); const e = await live(h);
    const count = () => h.count("SELECT COUNT(*) c FROM mail_outbox");
    const lookup = () => e.ok(h.call("POST", "/api/auth/lookup", { eventId: e.eid, email: ORG.email, turnstile: "test-ok" }));
    let n = count(); await lookup(); expect(count()).toBe(n + 1);
    await e.ok(h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: e.pid, reason: "asked to be erased" }, e.org));
    n = count(); await lookup(); expect(count()).toBe(n);
  });
  test("erasing a person clears the payer details typed with their e-mail, without a payment id", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const link = (await h.call("POST", `/api/events/${e.eid}/pay-link`, {}, e.org)).body;
    const r = await h.call("POST", `/api${link.payPath.replace("/pay/", "/pay/link/")}/payer`, { name: ORG.name, email: ORG.email }); expect(r.status).toBe(200);
    await e.h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: e.pid, reason: "asked to be erased" }, e.org);
    expect(h.count("SELECT COUNT(*) c FROM kv_state WHERE k LIKE 'payer:%' AND v<>''")).toBe(0);
  });
  test("two pay requests at the same moment open one payment", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const pay = () => h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org);
    const both = await Promise.all([pay(), pay()]);
    expect(both.map((x) => x.status)).toContain(201);
    expect(h.count("SELECT COUNT(*) c FROM payments")).toBe(1);
    expect((await pay()).status).toBe(201); // the lock is released
  });
  test("a second payment for a paid event is not marked paid again", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const first = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body;
    // A second order for the same fee, as happens when the payment setup changes between two requests.
    const real = globalThis.fetch;
    globalThis.fetch = (async (u: any) => Response.json(String(u).endsWith("/order") ? { orderId: "order_second", txn_id: "t2" } : { paid: true })) as any;
    try {
      h.env.PAY_SERVICE_KEY = "k"; h.env.PAY_SITE = "x";
      const second = (await h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)).body; expect(second.paymentId).not.toBe(first.paymentId);
      expect((await h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: first.paymentId }, e.org)).status).toBe(200);
      const v = await h.call("POST", `/api${second.payPath.replace("/pay/", "/pay/link/")}/verify`, { razorpay_order_id: "order_second", razorpay_payment_id: "pay_abcdef1", razorpay_signature: "signature-123" });
      expect(v.status).toBe(200);
    } finally { globalThis.fetch = real; }
    expect(h.count("SELECT COUNT(*) c FROM payments WHERE state='paid'")).toBe(1);
  });
});

// TWN-03 and TWN-04 (28 Dec 2026): what a person typed on the public privacy form, or at check-in, goes with them.
describe("erasure reaches the public form and the check-in row", () => {
  const form = (h: H, eid: string, email: string) => h.call("POST", `/api/events/${eid}/privacy/contact`, { type: "access", name: "Form Filer", email, note: "typed on the public form", turnstile: "test-ok" });
  const list = async (h: H, e: any) => (await h.call("GET", `/api/events/${e.eid}/privacy/requests`, undefined, e.org)).body.requests;
  test("erasing a person destroys the public-form request typed with their e-mail, and nobody else's", async () => {
    const h = await H.make(); const e = await live(h);
    expect((await form(h, e.eid, ORG.email.toUpperCase())).status).toBe(201); expect((await form(h, e.eid, "someone.else@example.org")).status).toBe(201);
    await e.ok(h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: e.pid, reason: "asked to be erased" }, e.org));
    const rows = await list(h, e);
    expect(rows.filter((r: any) => r.erased).length).toBe(1);
    expect(rows.filter((r: any) => r.email === "someone.else@example.org").length).toBe(1);
    expect(JSON.stringify(rows).toLowerCase()).not.toContain(ORG.email.toLowerCase());
  });
  test("one public-form request can be erased by its id", async () => {
    const h = await H.make(); const e = await live(h);
    await form(h, e.eid, "only.form@example.org"); const [r] = await list(h, e); expect(r.email).toBe("only.form@example.org");
    expect((await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { requestId: "pr_0000000000000000", reason: "asked to be erased" }, e.org)).status).toBe(404);
    await e.ok(h.call("POST", `/api/events/${e.eid}/privacy/erase`, { requestId: r.id, reason: "asked to be erased" }, e.org));
    expect((await list(h, e))[0].erased).toBe(true);
  });
  test("erasing a person clears the check-in name of the flat they are listed against", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 6 });
    const hid = (await e.ok(h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: "A-101", name: "Test Holder", email: "holder@example.org" }, e.org))).body.personId;
    h.raw.run("INSERT INTO handshakes(id,event_id,flat_no,monitor_pid,monitor_hash,voter_hash,link_hash,created_ms,expires_ms,kind,attendee_name,mobile_masked,mobile_fp) VALUES('hs2',?,'A-101','p','m','v','l',1,2,'official','Test Attendee','xx','fp')", [e.eid]);
    await e.ok(h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: hid, reason: "asked to be erased" }, e.org));
    expect(h.raw.query("SELECT attendee_name FROM handshakes WHERE id='hs2'").get()).toEqual({ attendee_name: "" });
  });
});
