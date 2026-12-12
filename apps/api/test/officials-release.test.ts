// Project: TOWNHALL (P06). Version: 0.8.0 release candidate. Date: 2026-12-12.
// Purpose: tests for the three changes that the audits found untested (audit B4 F3, F4, F5):
//   1. the staff-only route that returns full officials' names (GET /api/events/:id/officials/full);
//   2. the edit guard: an edit form that sends back the masked name keeps the real name;
//   3. the public template: officials are not listed (a stranger's copy carries no officials).
// Owner rule: DEC-P06-001 (officials' names are masked for the public; real names for staff only).
// Run: bun test --isolate --timeout 120000 apps/api/test/officials-release.test.ts
import { describe, expect, test } from "bun:test";
import { H, OFFP, newEvent, flatsOf, appointVerified } from "./harness";
import { maskName } from "../../../packages/engine/src/masking";

const ok = async (p: Promise<any>) => { const r = await p; if (r.status >= 300) throw new Error(JSON.stringify(r.body)); return r; };
async function ready(h: H) {
  const e = await newEvent(h); await ok(h.call("PUT", `/api/events/${e.eid}/roll`, { flats: flatsOf(3) }, e.org));
  await ok(h.call("POST", `/api/events/${e.eid}/points`, { kind: "resolution", title: "Approve the accounts", secret: false }, e.org));
  const pay = await ok(h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)); await ok(h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pay.body.paymentId }, e.org)); return e;
}
const REAL = "Anand Kumar Verma";

describe("1. staff-only route for the full officials list", () => {
  test("the Organizer gets the real names and free text", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    await ok(h.call("POST", url, { group: "government_officer", name: REAL, designation: "Inspector", authority: "Order 114/2026" }, e.org));
    const r = await h.call("GET", `/api/events/${e.eid}/officials/full`, undefined, e.org);
    expect(r.status).toBe(200);
    expect(r.body.officials.map((o: any) => o.name)).toEqual([REAL]);
    expect(r.body.officials[0].designation).toBe("Inspector");
  });
  test("a visitor with no staff login gets no list", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    await ok(h.call("POST", url, { group: "government_officer", name: REAL }, e.org));
    const r = await h.call("GET", `/api/events/${e.eid}/officials/full`);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body ?? {})).not.toContain(REAL);
  });
  test("a signed-in attendance officer (not the Organizer or a Host) is refused the staff route", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    await ok(h.call("POST", url, { group: "government_officer", name: REAL }, e.org));
    const off = await appointVerified(h, e, OFFP, "attendance_officer");
    const r = await h.call("GET", `/api/events/${e.eid}/officials/full`, undefined, off.token);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body ?? {})).not.toContain(REAL);
  });
  test("the public event page still shows only the masked name", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    await ok(h.call("POST", url, { group: "government_officer", name: REAL }, e.org));
    const pub = await h.call("GET", `/api/events/${e.eid}`);
    expect(JSON.stringify(pub.body)).toContain(maskName(REAL));
    expect(JSON.stringify(pub.body)).not.toContain(REAL);
  });
});

describe("2. the edit guard keeps the real name", () => {
  test("sending back the masked form of an entry keeps the real name", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    const a = await ok(h.call("POST", url, { group: "government_officer", name: REAL, designation: "Inspector" }, e.org));
    await ok(h.call("POST", url, { id: a.body.id, group: "government_officer", name: maskName(REAL), designation: "Inspector" }, e.org));
    const list = await h.call("GET", `/api/events/${e.eid}/officials/full`, undefined, e.org);
    expect(list.body.officials.map((o: any) => o.name)).toEqual([REAL]);
  });
  test("typing a new real name replaces the old one", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    const a = await ok(h.call("POST", url, { group: "government_officer", name: REAL }, e.org));
    await ok(h.call("POST", url, { id: a.body.id, group: "government_officer", name: "Sunita Rao" }, e.org));
    const list = await h.call("GET", `/api/events/${e.eid}/officials/full`, undefined, e.org);
    expect(list.body.officials.map((o: any) => o.name)).toEqual(["Sunita Rao"]);
  });
});

describe("3. the public template carries no officials", () => {
  test("a stranger's copy (public template) lists no officials and no real name", async () => {
    const h = await H.make(); const e = await ready(h); const url = `/api/events/${e.eid}/officials`;
    await ok(h.call("POST", url, { group: "government_officer", name: REAL }, e.org));
    const t = await h.call("GET", `/api/events/${e.eid}/template`);
    expect(t.status).toBe(200);
    expect(t.body.officials).toEqual([]);
    expect(JSON.stringify(t.body)).not.toContain(REAL);
  });
});
