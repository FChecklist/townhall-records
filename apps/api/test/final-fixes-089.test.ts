// Project TOWNHALL (Townhall Records) v0.3.9, change TOWNHALL-20261214-FINAL. Tests for the final fixes: erasure disclosure, weighted secret ballots,
// the log gate (backslash, raw strings), name folding, labelled numbers with a hyphen, and the Recreate checkbox default.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appendEntry, generateSigningKey, scanPublic } from "../../../packages/engine/src";
import { H, OFFP, appointVerified, setup } from "./harness";

describe("A1: the erase answers say what stays", () => {
  test("crypto-shred answer lists what remains and no longer claims 'opened by anyone'", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 6 });
    const r = await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org); expect(r.status).toBe(200);
    for (const part of ["flat numbers", "last four digits of the phone", "central payment ledger kept by IT Services", "bank reference number", "platform's own key", "ARE cleared", "Lookup codes for devices and links", "Only the Organizer", "held by IT Services", "Razorpay"]) expect(r.body.note).toContain(part);
    expect(r.body.note).not.toMatch(/people\.flat_no|subject_ref|\/api\/super|any route with no event id|docLast4|last four characters|location|or the owner/);
    expect(r.body.note).not.toContain("opened by anyone"); expect(r.body.note).not.toContain("read by anyone");
  });
  test("the privacy page, and the handler carry no 'can no longer be opened by anyone'", () => {
    for (const f of ["public/assets/privacy.js", "src/handler.ts"]) expect(readFileSync(join(import.meta.dir, "..", f), "utf8")).not.toContain("can no longer be opened by anyone");
  });
});

describe("A2: weighted secret ballots", () => {
  const attempt = async (pack: string, weights: number[]) => {
    const h = await H.make({ SECRET_MIN_ROLL: "5" }); const e = await setup(h, { flats: weights.length, secret: true, pack }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    expect((await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: weights.map((w, i) => ({ flatNo: `A-${101 + i}`, weight: w, eligible: true })) }, e.org)).status).toBe(200);
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    for (let i = 0; i < weights.length; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
    const open = await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
    return { h, e, open, off };
  };
  test("weightage on and more than one distinct weight: 409 secret_weighted (handler.ts, the secret_weighted check in the point-open route)", async () => {
    const r = await attempt("in-up-aoa", [1, 2, 1, 3, 1, 1]); expect(r.open.status).toBe(409); expect(r.open.body.error).toBe("secret_weighted");
  });
  test("weightage on and one distinct weight: opens", async () => { expect((await attempt("in-up-aoa", [2, 2, 2, 2, 2, 2])).open.status).toBe(200); });
  test("weightage off (one flat, one vote): the point opens and the public log's vote entries carry no weight", async () => {
    const r = await attempt("in-mh-coop-society", [1, 2, 1, 3, 1, 1]); expect(r.open.status).toBe(200);
    // a real vote is cast, so the vote_recorded check below really runs
    const pc = await r.h.call("POST", `/api/events/${r.e.eid}/passcodes/voter`, { flatNo: "A-101" }, r.off.token); expect(pc.status).toBe(201);
    const lg = await r.h.call("POST", "/api/vote/login", { eventId: r.e.eid, flatNo: "A-101", code: pc.body.code, turnstile: "test-ok" }); expect(lg.status).toBe(200);
    expect((await r.h.call("POST", "/api/vote/cast", { pointId: r.e.pointId, choices: ["yes"] }, lg.body.token)).status).toBe(201);
    const log = await r.h.call("GET", `/api/events/${r.e.eid}/log`); expect(log.status).toBe(200);
    const raw = log.body.entries ?? log.body.log ?? log.body; const entries = (Array.isArray(raw) ? raw : []) as any[];
    const votes = entries.filter((y) => y?.entry?.type === "vote_recorded"); expect(votes.length).toBeGreaterThan(0);
    for (const x of votes) expect(JSON.stringify(x.entry.payload)).not.toContain("weight");
  });
});

describe("A3: scanner and log gate", () => {
  test("(a) a backslash e-mail passes neither the scan nor the log gate", async () => {
    expect(scanPublic("raman.kapoor\\gmail.com").some((f) => f.kind === "email")).toBe(true);
    const key = (await generateSigningKey()).privateKeyPkcs8;
    await expect(appendEntry({ eid: "e1", prev: null, type: "note", actor: { system: true }, payload: { text: "raman.kapoor\\gmail.com" }, ts: 1, privateKey: key })).rejects.toThrow(/not masked/);
    await expect(appendEntry({ eid: "e1", prev: null, type: "note", actor: { system: true }, payload: { a: ["x", { text: "raman.kapoor\\gmail.com" }] }, ts: 1, privateKey: key })).rejects.toThrow(/not masked/);
    await expect(appendEntry({ eid: "e1", prev: null, type: "note", actor: { system: true }, payload: { text: "fine text" }, ts: 1, privateKey: key })).resolves.toBeTruthy();
  });
  test("(b) forbidden names are folded the same way as the text", () => {
    expect(scanPublic("Ra\u200Bman Kapoor", { forbidden: ["Raman Kapoor"] }).some((f) => f.kind === "forbidden")).toBe(true);
    expect(scanPublic("Raman Kapoor", { forbidden: ["Ra\u200Bman Kapoor"] }).some((f) => f.kind === "forbidden")).toBe(true);
    expect(scanPublic("\uFF32aman Kapoor", { forbidden: ["Raman Kapoor"] }).some((f) => f.kind === "forbidden")).toBe(true);
  });
  test("(c) a number after a label and a hyphen is flagged; ids are not", () => {
    for (const s of ["Mob-9876543210", "Phone-98765-43210", "Mobile-98765-43210", "Call me on Mob-9876543210 today"]) expect(scanPublic(s).some((f) => f.kind === "phone")).toBe(true);
    for (const s of ["p_org0000000000001", "p_9123456789abcdef", "ev-0000000000001-abcdef", "9f2c1d4e-5b6a-4c7d-8e9f-0a1b2c3d4e5f"]) expect(scanPublic(s)).toEqual([]);
  });
  test("(d) Recreate: the private-copy checkbox is unticked by default; the hidden terms box stays pre-ticked", () => {
    const js = readFileSync(join(import.meta.dir, "..", "public/assets/desk-end.js"), "utf8");
    const priv = js.match(/const priv = h\("input", \{[^}]*\}/)![0]; expect(priv).toContain("rc-private"); expect(priv).not.toContain("checked: true");
    expect(js).toMatch(/"data-test": "rc-agree", checked: true/);
  });
});

describe("AV fixes", () => {
  test("a shred clears the handshake device, browser and address fingerprints and keeps the lookup codes", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    h.raw.query("INSERT INTO handshakes(id,event_id,flat_no,monitor_pid,monitor_hash,voter_hash,link_hash,device_hash,ua_hash,ip_hash,browser_hash,created_ms,expires_ms,attendee_name) VALUES('hs1',?,'A-101','p1','m','v','l','d','u','i','b',1,2,'Name')").run(e.eid);
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org)).status).toBe(200);
    const row = h.raw.query("SELECT device_hash,ua_hash,ip_hash,browser_hash,monitor_hash FROM handshakes WHERE id='hs1'").get() as any;
    expect(row.device_hash).toBeNull(); expect(row.ua_hash).toBeNull(); expect(row.ip_hash).toBeNull(); expect(row.browser_hash).toBeNull(); expect(row.monitor_hash).toBe("m");
  });
  test("a person-only erase says the check-in name and photo of the flat stay until the flat or the event is erased; a flat erase says they are unreadable", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const a = await h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: "A-101", name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "9812345678" }, e.org); expect(a.status).toBeLessThan(300);
    const p = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: a.body.personId, reason: "She asked, DPDP s.12" }, e.org); expect(p.status).toBe(200);
    expect(p.body.note).toContain("private contact details"); expect(p.body.note).toContain("only when the flat or the whole event is erased");
    const f = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { flatNo: "A-101", reason: "Flat asked, DPDP s.12" }, e.org); expect(f.status).toBe(200);
    expect(f.body.note).toContain("check-in name and photos of this flat"); expect(f.body.note).not.toContain("only when the flat or the whole event is erased");
  });
});

describe("English is the default language", () => {
  const root = join(import.meta.dir, "../../..");
  test("the app: no saved choice and browser language hi gives English; a saved choice hi gives Hindi", () => {
    const core = readFileSync(join(root, "apps/api/public/assets/core.js"), "utf8");
    const line = core.match(/try \{ LANG = localStorage[^\n]*?\} catch \{ LANG = "en"; \}/)![0];
    const run = (saved: string | null, nav: string) => new Function("localStorage", "navigator", `let LANG = "en"; ${line} return LANG;`)({ getItem: () => saved }, { language: nav });
    expect(run(null, "hi-IN")).toBe("en"); expect(run("hi", "en-US")).toBe("hi"); expect(run(null, "en-GB")).toBe("en");
  });
  test("the report page: ?lang or a saved choice, else English whatever the browser says", () => {
    const r = readFileSync(join(root, "packages/engine/src/render.ts"), "utf8");
    const stmt = r.match(/var start=[^;]*;/)![0];
    const run = (q: string | undefined, saved: string | undefined, nav: string) => new Function("q", "saved", "navigator", `var start; ${stmt} return start;`)(q, saved, { language: nav });
    expect(run(undefined, undefined, "hi-IN")).toBe("en"); expect(run(undefined, "hi", "en")).toBe("hi"); expect(run("hi", undefined, "en")).toBe("hi");
  });
});
