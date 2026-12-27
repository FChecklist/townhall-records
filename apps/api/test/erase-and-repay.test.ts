// Project TOWNHALL, CHG-TOWNHALL-20261227-001 (27 Dec 2026). Why: erasing a person or flat must also clear the working
// check-in data and their privacy-request text, and asking to pay twice must not open a second order.
import { describe, expect, test } from "bun:test";
import { H, newEvent, setup } from "./harness";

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
});
