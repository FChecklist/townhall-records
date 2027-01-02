// Project TOWNHALL. Date 2027-01-02. Purpose: names typed against an official never reach the record.
import { describe, expect, test } from "bun:test";
import { H, HOSTP, ORG, appointVerified, chainOk, flatsOf, getLog, newEvent } from "./harness";

const STRANGER = "Suresh Menon";
const NAMES = ["Meera Iyer", "Meera", HOSTP.name, "Neha", ORG.name, "Rajat", STRANGER, "Menon"];

async function made() {
  const h = await H.make(); const e = await newEvent(h);
  await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: flatsOf(3) }, e.org);
  await appointVerified(h, e, HOSTP, "host");
  const url = `/api/events/${e.eid}/officials`;
  const r = await h.call("POST", url, { group: "other", groupLabel: "Auditor for Neha Gupta", name: "Meera Iyer", designation: "Returning Officer Meera Iyer, with Rajat Agarwal", authority: `Appointed by ${STRANGER}`, note: "cousin of Neha" }, e.org);
  expect(r.status).toBe(201);
  return { h, e, url, id: r.body.id as string };
}
const publicPaths = (eid: string) => [`/api/events/${eid}`, `/api/events/${eid}/log`, `/api/events/${eid}/template`, `/api/r/${eid}`, `/api/r/${eid}/data`];
async function noNames(h: H, eid: string) {
  for (const p of publicPaths(eid)) { const t = (await h.call("GET", p)).text; for (const n of NAMES) expect(t.includes(n), `${n} on ${p.replace(eid, ":id")}`).toBe(false); }
}

describe("text typed against an official", () => {
  test("no name is on any public route, titles stay readable, the signed chain still verifies", async () => {
    const { h, e } = await made();
    await noNames(h, e.eid);
    const o = (await h.call("GET", `/api/events/${e.eid}`)).body.model.officials[0];
    expect(o.designation).toBe("Returning Officer Mee****** Iye******, with Raj****** Aga******");
    expect(o.groupLabel).toBe("Auditor for Neh****** Gup******");
    expect([o.authority, o.note]).toEqual(["******", "******"]);
    expect((await chainOk(h, e.eid)).ok).toBe(true);
    expect(JSON.stringify((await getLog(h, e.eid)).entries)).not.toContain(STRANGER);
  });
  test("saving the shown values again changes nothing; empty boxes stay empty", async () => {
    const { h, e, url, id } = await made();
    const before = (await h.call("GET", `/api/events/${e.eid}`)).body.model.officials[0];
    await h.call("POST", url, { ...before, id }, e.org);
    expect((await h.call("GET", `/api/events/${e.eid}`)).body.model.officials[0]).toEqual(before);
    await h.call("POST", url, { group: "observer", name: "Anil Kumar" }, e.org);
    const o = (await h.call("GET", `/api/events/${e.eid}`)).body.model.officials[1];
    expect([o.designation, o.authority, o.note]).toEqual(["", "", ""]);
  });
  test("when a person's name can no longer be opened, typed titles are hidden whole", async () => {
    const { h, e, url } = await made();
    h.raw.query("UPDATE subject_keys SET wrapped_key=NULL WHERE ref LIKE 'p:%'").run();
    const r = await h.call("POST", url, { group: "observer", name: "Anil Kumar", designation: "Friend of Neha" }, e.org);
    if (r.status === 201) expect((await h.call("GET", `/api/events/${e.eid}`)).body.model.officials[1].designation).toBe("******");
    else expect(r.status).toBe(410);
  });
  test("a copy made from an older event hides text that was stored before this change", async () => {
    const { h, e } = await made();
    const r = await h.call("POST", `/api/events/${e.eid}/recreate`, { turnstile: "test-ok", title: "Second meeting 2026", venue: "Hall", scheduledMs: h.now + 20 * 86_400_000, acceptTerms: true, termsVersion: (await h.call("GET", "/api/terms")).body.version }, e.org);
    expect(r.status, r.text).toBeLessThan(300);
    await noNames(h, r.body.eventId);
  });
});
