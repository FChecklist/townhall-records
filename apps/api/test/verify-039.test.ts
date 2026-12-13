// Project P06 (Townhall). App 0.3.9, 13 Dec 2026. Change: coordinator decision on verification (DEC-P06-018).
// Purpose: the sealed report and the stored chain stay exactly as sealed; the signed-in Organizer downloads the ORIGINAL (it verifies);
// the public page, public log and public JSON show masked names; the public check runs on the server over the raw chain and says the record is intact.
// Nothing here makes a test pass by showing a real name publicly.
import { describe, expect, test } from "bun:test";
import { verifyReportHtml, scanPublic, extractData } from "../../../packages/engine/src";
import { maskName } from "../../../packages/engine/src/masking";
import { H, OFFP, appointVerified, setup } from "./harness";

const REAL = "Anand Kumar Verma";
async function closedWithOfficial(h: H) {
  const e = await setup(h, { flats: 10 });
  const o = await h.call("POST", `/api/events/${e.eid}/officials`, { group: "government_officer", name: REAL, designation: "Inspector", authority: "Order 114/2026" }, e.org);
  expect(o.status).toBeLessThan(300);
  const off = await appointVerified(h, e, OFFP, "attendance_officer");
  expect((await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)).status).toBe(200);
  expect((await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org)).status).toBe(200);
  for (let i = 0; i < 3; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner A-" + (101 + i), mode: "physical", method: "visual" }, off.token);
  expect((await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org)).status).toBe(200);
  for (let i = 0; i < 3; i++) {
    const flat = `A-${101 + i}`; const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: flat }, off.token);
    const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: flat, code: c.body.code, turnstile: "test-ok" });
    expect((await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token)).status).toBe(201);
  }
  expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBe(200);
  return e;
}

describe("0.3.9 verification: original for the Organizer, masked view for the public, server-side check for everyone", () => {
  test("the Organizer's original verifies (sealed bytes), holds the real name, and equals the stored report", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h); const pk = (await h.call("GET", "/api/pubkey")).body.publicKey;
    const orig = await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org);
    expect(orig.status).toBe(200); expect(orig.headers.get("x-townhall-view")).toBe("sealed-original");
    expect(orig.text).toBe((h.raw.query("SELECT html FROM reports WHERE event_id=?").get(e.eid) as any).html); // byte for byte as sealed
    expect(orig.text).toContain(REAL);
    expect(await verifyReportHtml(orig.text, { publicKey: pk })).toMatchObject({ ok: true, seal: true, chain: true, model: true });
    // tamper with the original -> flagged
    expect((await verifyReportHtml(orig.text.replace("FINAL REPORT", "FINAL REPORT (edited)"), { publicKey: pk })).ok).toBe(false);
  });
  test("the original is for signed-in Organizers or Hosts only", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h);
    expect((await h.call("GET", `/api/events/${e.eid}/report/original`)).status).toBe(401);
    const other = await closedWithOfficial(h);
    expect((await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, other.org)).status).toBe(403); // another event's sign-in
  });
  test("the public page, download, JSON and log show only the masked name; the stored chain and sealed report keep the original", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h);
    const page = await h.call("GET", `/api/r/${e.eid}`); const dl = await h.call("GET", `/api/r/${e.eid}?download=1`);
    for (const t of [page.text, dl.text, JSON.stringify((await h.call("GET", `/api/r/${e.eid}/data`)).body), JSON.stringify((await h.call("GET", `/api/events/${e.eid}/log`)).body), JSON.stringify((await h.call("GET", `/api/events/${e.eid}`)).body), JSON.stringify((await h.call("GET", `/api/r/${e.eid}/check`)).body)]) {
      expect(t).not.toContain(REAL); expect(t).not.toContain("Kumar");
    }
    expect(page.text).toContain(maskName(REAL));
    expect(page.text).toContain('data-testid="public-view-notice"'); // the public file says it is the public view, not the sealed file
    expect(dl.headers.get("x-townhall-view")).toBe("public-masked"); expect(dl.headers.get("content-disposition")).toContain("public-view");
    expect((h.raw.query("SELECT COUNT(*) c FROM log_entries WHERE entry_json LIKE ?").get("%" + REAL + "%") as any).c).toBeGreaterThan(0); // stored chain unchanged
    // the public file is NOT the sealed file: its seal must not verify, and it must not be offered as if it were
    const pk = (await h.call("GET", "/api/pubkey")).body.publicKey;
    expect((await verifyReportHtml(page.text, { publicKey: pk })).seal).toBe(false);
    expect(scanPublic(page.text, { forbidden: [REAL] })).toEqual([]);
  });
  test("the public check runs on the server over the raw chain: intact, with masked names and no names or sealed digest in the answer", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h);
    const r = await h.call("GET", `/api/r/${e.eid}/check`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, seal: true, chain: true, model: true, live: false, officialsMasked: true });
    expect(r.body.problems).toEqual([]); expect(r.body.entries).toBeGreaterThan(5);
    expect(JSON.stringify(r.body)).not.toContain("fileSha256");
    // a changed stored report is caught by the same server-side check
    h.raw.exec("DROP TRIGGER reports_no_update");
    h.raw.exec(`UPDATE reports SET html = replace(html, 'FINAL REPORT', 'FINAL REPORT (edited)') WHERE event_id = '${e.eid}'`);
    const bad = await h.call("GET", `/api/r/${e.eid}/check`);
    expect(bad.body.ok).toBe(false); expect(bad.body.seal).toBe(false);
  });
  test("the public PDF is labelled as the masked public view and carries no sealed digest", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h); const sealed = (h.raw.query("SELECT file_sha256 s FROM reports WHERE event_id=?").get(e.eid) as any).s as string;
    const { handle } = await import("../src/handler");
    const r = await handle(new Request(`http://x/api/r/${e.eid}/pdf`, { headers: { "cf-connecting-ip": "7.7.7.7" } }), h.env, h.now);
    expect(r.status).toBe(200); expect(r.headers.get("x-report-sha256")).toBeNull(); expect(r.headers.get("x-townhall-view")).toBe("public-masked"); expect(r.headers.get("content-disposition")).toContain("public-view");
    const txt = new TextDecoder("latin1").decode(new Uint8Array(await r.arrayBuffer()));
    expect(txt).not.toContain(sealed); expect(txt).not.toContain(REAL);
  });
  test("a live event is checked on the server too (no sealed file yet)", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 10 });
    const r = await h.call("GET", `/api/r/${e.eid}/check`);
    expect(r.body).toMatchObject({ ok: true, live: true, seal: null, chain: true });
  });
  test("an unknown event is a 404, not a crash", async () => {
    const h = await H.make(); expect((await h.call("GET", `/api/r/${"0".repeat(32)}/check`)).status).toBe(404);
  });
  test("extractData of the public page carries the masked name only", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h);
    const d = extractData((await h.call("GET", `/api/r/${e.eid}`)).text)!; expect(JSON.stringify(d)).not.toContain(REAL);
  });
});

describe("0.3.9: the server check compares the stored chain with the sealed one", () => {
  test("an edited stored log row makes the check fail", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h);
    expect((await h.call("GET", `/api/r/${e.eid}/check`)).body.ok).toBe(true);
    h.raw.exec("DROP TRIGGER log_entries_no_update");
    h.raw.exec(`UPDATE log_entries SET entry_json = replace(entry_json, 'Inspector', 'Inspectoz') WHERE event_id='${e.eid}' AND entry_json LIKE '%Inspector%'`);
    const bad = await h.call("GET", `/api/r/${e.eid}/check`); expect(bad.body.ok).toBe(false); expect(bad.body.chain).toBe(false);
    expect(JSON.stringify(bad.body)).not.toContain(REAL);
  });
});
