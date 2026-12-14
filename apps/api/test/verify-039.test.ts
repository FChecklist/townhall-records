// Project P06 (Townhall). App 0.3.9, 13 Dec 2026. Change: coordinator decision on verification (DEC-P06-018).
// Purpose: the sealed report and the stored chain stay exactly as sealed; the signed-in Organizer downloads the ORIGINAL (it verifies);
// the public page, public log and public JSON show masked names; the public check runs on the server over the raw chain and says the record is intact.
// Nothing here makes a test pass by showing a real name publicly.
import { describe, expect, test } from "bun:test";
import { scanForTest } from "../../../packages/engine/test/scan-helper";
import { verifyReportHtml, scanPublic, extractData, replayLog, type SignedEntry } from "../../../packages/engine/src";
import { maskName } from "../../../packages/engine/src/masking";
import { H, HOSTP, OFFP, appointVerified, setup } from "./harness";

const REAL = "Anand Kumar Verma";
async function closedWithOfficial(h: H, withHost = false) {
  const e = await setup(h, { flats: 10 });
  const o = await h.call("POST", `/api/events/${e.eid}/officials`, { group: "government_officer", name: REAL, designation: "Inspector", authority: "Order 114/2026" }, e.org);
  expect(o.status).toBeLessThan(300);
  let hostPid = ""; if (withHost) { const r = await h.call("POST", `/api/events/${e.eid}/people`, { name: HOSTP.name, email: HOSTP.email, phone: HOSTP.phone, role: "host" }, e.org); expect(r.status).toBe(201); hostPid = r.body.personId; } // appointed, never signed in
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
  return Object.assign(e, { hostPid });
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
    // The scan is the real PII scanner, unchanged. Its INPUT drops only what is random hex by construction: the embedded data block and the shortened hash cells / head hash of the log table.
    // Before, a hash that happened to be 13+ decimal digits in a row (a few percent of runs, different every run) was read as a phone number and failed the test at random.
    // (FIX3: narrower than before. Only inside the embedded data block, opaque JSON strings of 24+ characters (hashes, signatures, keys, ids) are dropped; every other script and all the visible text are still scanned.)
    const noOpaque = (blk: string) => blk.replace(/"[0-9A-Za-z_\-+/=]{24,}"/g, '""');
    const visibleNoHashes = page.text.replace(/(<script type="application\/json" id="aoa-data">)([\s\S]*?)(<\/script>)/, (_m, a, b, c) => a + noOpaque(b) + c).replace(/<td>[0-9a-f]{16}…<\/td>/g, "<td></td>").replace(/head [0-9a-f]{64}/g, "head ");
    expect(scanForTest(visibleNoHashes, { forbidden: [REAL] })).toEqual([]);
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
    const r = await handle(new Request(`http://localhost/api/r/${e.eid}/pdf`, { headers: { "cf-connecting-ip": "7.7.7.7" } }), h.env, h.now);
    expect(r.status).toBe(200); expect(r.headers.get("x-report-sha256")).toBeNull(); expect(r.headers.get("x-townhall-view")).toBe("public-masked"); expect(r.headers.get("content-disposition")).toContain("public-view");
    const txt = new TextDecoder("latin1").decode(new Uint8Array(await r.arrayBuffer()));
    expect(txt).not.toContain(sealed); expect(txt).not.toContain(REAL); expect(txt).toContain("public view"); expect(txt).toContain("not the sealed file"); // the label is printed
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

describe("0.3.9 audit F1: signing in after the report is published", () => {
  const entries = (h: H, eid: string) => h.count("SELECT COUNT(*) c FROM log_entries WHERE event_id=?", eid);
  test("staff request a code and sign in (no 500), nothing is added to the chain, known and unknown get the same answer", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h); const n0 = entries(h, e.eid);
    const k = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "1.2.3.4"), u = await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: "p_nobody00000000" }, undefined, "1.2.3.5");
    expect(k.status).toBe(200); expect(u.status).toBe(200); expect(k.body).toEqual(u.body);
    const v = await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: h.codeFor("rajat.agarwal@example.com") }, undefined, "1.2.3.6"); expect(v.status).toBe(200);
    expect(entries(h, e.eid)).toBe(n0);
    expect((await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, v.body.token)).status).toBe(200); // the original download is reachable again after a fresh sign-in
  });
  test("a person appointed but never signed in before publication can sign in afterwards (terms and email verification are not appended)", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h, true); const n0 = entries(h, e.eid);
    await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.hostPid, email: HOSTP.email }, undefined, "1.2.3.4");
    const v = await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.hostPid, code: h.codeFor(HOSTP.email) }, undefined, "1.2.3.5"); expect(v.status).toBe(200);
    expect(entries(h, e.eid)).toBe(n0);
  });
  test("wrong codes after publication lock a code without a 500 (staff and voter)", async () => {
    const h = await H.make(); const e = await closedWithOfficial(h); const st: number[] = [];
    for (let i = 0; i < 6; i++) st.push((await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: e.pid, code: "12345" + i }, undefined, "2.2.2." + i)).status);
    for (let i = 0; i < 6; i++) st.push((await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: "A-101", code: "12345" + i, turnstile: "test-ok" }, undefined, "2.3.2." + i)).status);
    expect(st.every((x) => x === 401)).toBe(true);
  });
  test("the console still signs in (it is not tied to an event)", async () => {
    const h = await H.make(); await closedWithOfficial(h); await h.call("POST", "/api/super/request", { email: "owner@example.com" }, undefined, "3.3.3.3");
    expect((await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@example.com") }, undefined, "3.3.3.4")).status).toBe(200);
  });
});

describe("0.3.9 X-01: a secret point with too few ballots publishes turnout only", () => {
  const run = async (nVoters: number, rule?: number) => {
    const h = await H.make({ SECRET_MIN_ROLL: "0" }); const e = await setup(h, { flats: 6, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    if (rule !== undefined) expect((await h.call("PUT", `/api/events/${e.eid}/rules`, { changes: { "smallCell.threshold": rule }, reason: "test of the floor" }, e.org)).status).toBe(200);
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    for (let i = 0; i < 6; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
    expect((await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org)).status).toBe(200);
    for (let i = 0; i < nVoters; i++) { const flat = `A-${101 + i}`; const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: flat }, off.token); const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: flat, code: c.body.code, turnstile: "test-ok" }); expect((await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token)).status).toBe(201); }
    expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBe(200);
    return { h, e };
  };
  const entry = (log: any[], type: string) => log.find((x) => x.entry.type === type)?.entry.payload;
  test("one ballot: no per-option count, no weight, no outcome and no choice in the log, the page or the answer; the record still verifies", async () => {
    (globalThis as { AOA_SECRET_MIN?: number }).AOA_SECRET_MIN = 5;
    try {
      const { h, e } = await run(1); const pk = (await h.call("GET", "/api/pubkey")).body.publicKey; const data = (await h.call("GET", `/api/r/${e.eid}/data`)).body;
      const sealed = entry(data.log, "ballot_box_sealed"), result = entry(data.log, "result_computed");
      expect(sealed.n).toBe(1); expect(Object.values(sealed.counts as Record<string, { weight: number; count: number }>).every((v) => v.weight === 0 && v.count === 0)).toBe(true); expect(sealed.split).toBeNull();
      expect(result.tally).toMatchObject({ withheld: true, ballots: 1, options: [], majority: null }); expect(JSON.stringify(result)).not.toContain("carried");
      const page = (await h.call("GET", `/api/r/${e.eid}`)).text; expect(page).toContain('data-testid="withheld"');
      const orig = await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org); expect((await verifyReportHtml(orig.text, { publicKey: pk })).ok).toBe(true);
      expect((await h.call("GET", `/api/r/${e.eid}/check`)).body.ok).toBe(true);
    } finally { (globalThis as { AOA_SECRET_MIN?: number }).AOA_SECRET_MIN = 0; }
  });
  test("five ballots: the counts are published as before", async () => {
    (globalThis as { AOA_SECRET_MIN?: number }).AOA_SECRET_MIN = 5;
    try {
      const { h, e } = await run(5); const data = (await h.call("GET", `/api/r/${e.eid}/data`)).body; const sealed = entry(data.log, "ballot_box_sealed"), result = entry(data.log, "result_computed");
      expect(sealed.counts.yes).toMatchObject({ count: 5 }); expect(result.tally.withheld).toBeUndefined(); expect(result.tally.outcome).toBe("carried");
    } finally { (globalThis as { AOA_SECRET_MIN?: number }).AOA_SECRET_MIN = 0; }
  });
});

describe("0.3.9 X-01: the minimum is law", () => {
  test("an Organizer rule of 0 does not bring the counts back: one ballot still publishes turnout only", async () => {
    const g = globalThis as { AOA_SECRET_MIN?: number }; const keep = g.AOA_SECRET_MIN; delete g.AOA_SECRET_MIN; // no test hook: the real rule path
    try {
      const h = await H.make({ SECRET_MIN_ROLL: "0" }); const e = await setup(h, { flats: 6, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
      expect((await h.call("PUT", `/api/events/${e.eid}/rules`, { changes: { "smallCell.threshold": 0 }, reason: "test of the floor" }, e.org)).status).toBe(200);
      await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
      for (let i = 0; i < 6; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
      expect((await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org)).status).toBe(200);
      const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: "A-101" }, off.token); const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: "A-101", code: c.body.code, turnstile: "test-ok" }); expect((await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token)).status).toBe(201);
      expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBe(200);
      const data = (await h.call("GET", `/api/r/${e.eid}/data`)).body; const sealed = data.log.find((x: any) => x.entry.type === "ballot_box_sealed").entry.payload;
      expect(Object.values(sealed.counts as Record<string, { weight: number; count: number }>).every((v) => v.weight === 0 && v.count === 0)).toBe(true);
    } finally { if (keep !== undefined) g.AOA_SECRET_MIN = keep; }
  });
});

describe("0.3.9 replay: a proxy split below the floor is rejected", () => {
  test("a stored split on a box of 5 ballots makes the replay report a problem; the untouched log replays clean", async () => {
    const g = globalThis as { AOA_SECRET_MIN?: number }; g.AOA_SECRET_MIN = 5;
    try {
      const h = await H.make({ SECRET_MIN_ROLL: "0" }); const e = await setup(h, { flats: 6, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
      await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
      for (let i = 0; i < 6; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
      await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
      for (let i = 0; i < 5; i++) { const flat = `A-${101 + i}`; const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: flat }, off.token); const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: flat, code: c.body.code, turnstile: "test-ok" }); await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token); }
      await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org);
      const entries = (h.raw.query("SELECT entry_json, hash, sig FROM log_entries WHERE event_id=? ORDER BY seq").all(e.eid) as any[]).map((r) => ({ entry: JSON.parse(r.entry_json), hash: r.hash, sig: r.sig }) as SignedEntry);
      expect((await replayLog(entries)).problems).toEqual([]);
      const bad = entries.map((x) => (x.entry.type === "ballot_box_sealed" ? { ...x, entry: { ...x.entry, payload: { ...(x.entry.payload as object), split: { official: { yes: 4 }, proxy: { yes: 1 } } } } } : x)) as SignedEntry[];
      expect((await replayLog(bad)).problems.some((p) => /proxy split/.test(p))).toBe(true);
    } finally { g.AOA_SECRET_MIN = 0; }
  });
});

describe("audit Z: replay checks each side of a split, seals once; check-in wording has no 'proof'", () => {
  test("a sealed split whose proxy or official side is below the floor is rejected; a balanced one and an old record without side counts are not", async () => {
    const g = globalThis as { AOA_SECRET_MIN?: number }; g.AOA_SECRET_MIN = 5;
    try {
      const h = await H.make({ SECRET_MIN_ROLL: "0" }); const e = await setup(h, { flats: 10, secret: true }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
      await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
      for (let i = 0; i < 10; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
      await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
      for (let i = 0; i < 10; i++) { const flat = `A-${101 + i}`; const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: flat }, off.token); const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: flat, code: c.body.code, turnstile: "test-ok" }); await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token); }
      await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org);
      const entries = (h.raw.query("SELECT entry_json, hash, sig FROM log_entries WHERE event_id=? ORDER BY seq").all(e.eid) as any[]).map((r) => ({ entry: JSON.parse(r.entry_json), hash: r.hash, sig: r.sig }) as SignedEntry);
      expect((await replayLog(entries)).problems).toEqual([]);
      const withSeal = (extra: object) => entries.map((x) => (x.entry.type === "ballot_box_sealed" ? { ...x, entry: { ...x.entry, payload: { ...(x.entry.payload as object), split: { official: { yes: 8 }, proxy: { yes: 2 } }, ...extra } } } : x)) as SignedEntry[];
      const side = (p: string[]) => p.some((m) => /one side holds fewer/.test(m));
      expect(side((await replayLog(withSeal({ splitN: { proxy: 2, official: 8 } }))).problems)).toBe(true);
      expect(side((await replayLog(withSeal({ splitN: { proxy: 8, official: 2 } }))).problems)).toBe(true);
      expect(side((await replayLog(withSeal({ splitN: { proxy: 5, official: 5 } }))).problems)).toBe(false);
      expect((await replayLog(withSeal({}))).problems.some((m) => /without the ballot counts/.test(m))).toBe(true); // a new record (sealV 2) cannot drop the side counts
      expect((await replayLog(withSeal({ sealV: undefined }))).problems.some((m) => /without the ballot counts|one side holds/.test(m))).toBe(false); // an old record without sealV or side counts stays valid
      const sealed = entries.find((x) => x.entry.type === "ballot_box_sealed")!; const twice = [...entries, sealed];
      expect((await replayLog(twice)).problems.some((m) => /sealed twice/.test(m))).toBe(true);
    } finally { g.AOA_SECRET_MIN = 0; }
  });
  test("the check-in tick labels and the 400 error text never say 'proof'", async () => {
    const { ATTENDANCE_CHECKS, missingChecks } = await import("../../../packages/engine/src/attendance");
    for (const c of ATTENDANCE_CHECKS) expect(`${c.label} ${c.help}`).not.toMatch(/proof/i);
    expect(missingChecks({ attendance_photo: true, id_check: true }, {}).map((c) => c.label).join(" ")).not.toMatch(/proof/i);
  });
});

describe("audit AA2: report wording and the masked-form scan", () => {
  test("the check-in rows of the report say 'seen by' and 'was present', never 'verified by'", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 6 }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    for (let i = 0; i < 3; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual", docType: i === 0 ? "ID card" : undefined }, off.token);
    expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBeLessThan(300);
    const page = await h.call("GET", `/api/r/${e.eid}`); expect(page.status).toBe(200); expect(page.text).toContain("seen by"); expect(page.text).not.toContain("and the member was present"); /* owner ruling: no per-row presence claim */
    expect(page.text).not.toMatch(/verified by|independently verified|tamper-evident/i);
  });
});

describe("audit AC2: free-text notice and wording", () => {
  test("every staff screen that takes published free text carries the notice; the public text says free text is shown as typed", async () => {
    const { readFileSync } = await import("node:fs"); const { join } = await import("node:path");
    const dir = join(import.meta.dir, "../public/assets");
    for (const f of ["desk-items.js", "desk-end.js", "desk-team.js", "desk-setup.js"]) expect(readFileSync(join(dir, f), "utf8")).toContain("FREE_TEXT_NOTE");
    expect(readFileSync(join(dir, "core.js"), "utf8")).toContain("What you type here is published in the record. Please do not put people's full names or personal details in it.");
    const { NOT_PUBLISHED } = await import("../../../packages/engine/src/model"); expect(JSON.stringify(NOT_PUBLISHED)).toContain("Free text typed by staff");
  });
});

describe("audit AD: every text field that publishes free text is marked so the notice appears", () => {
  // Fields that are NOT published as typed, each with the reason. Anything else that is a text box in a desk or owner asset must carry data-publishes.
  const UNPUBLISHED: Record<string, string> = {
    "flat-search": "search box", "rec-search": "search box", "voter-number": "4-digit exchange number",
    "scan-code": "paper code, not published", "code-proxy-ref": "holder reference stays in the private code row",     "confirm-input": "4-digit confirmation", "shred-input": "4-digit confirmation", "erase-flat": "flat number", "res-note": "privacy resolution note: the log keeps only the action", 

    "pay-link-url": "a link", "public-link": "a link", 
    "lost-event": "event code", "code": "sign-in code", "owner-code": "sign-in code", "rec-id": "payment id, owner console only", "ledger-month": "month", "payer-name": "person field, private", "pf-event": "event code", "pf-name": "private request", "pf-details": "private request",
    "clone-code": "event code", "verify-code": "event code", "resume-link": "link", "officer-code": "4-digit number", "login-flat": "flat number", "login-code": "sign-in code", "lock-input": "4-digit number", "rc-input": "receipt",
    "home.js:(none)": "the public home page box for pasting an event link", "start.js:(none)": "the ti() helper definition; every call of it passes its own data-test",
  };
  test("scan every desk, owner, start and event asset for text boxes", async () => {
    const { readdirSync, readFileSync } = await import("node:fs"); const { join } = await import("node:path"); const dir = join(import.meta.dir, "../public/assets");
    const SKIP = new Set(["checkbox", "radio", "file", "hidden", "color", "range", "number", "email", "tel", "password", "search", "datetime-local", "date"]);
    const missing: string[] = []; let seen = 0, marked = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".js"))) {
      const text = readFileSync(join(dir, f), "utf8"); const re = /h\("(input|textarea)",\s*\{|\bti\(\{/g; const idx: number[] = []; let m: RegExpExecArray | null; const kinds: string[] = [];
      while ((m = re.exec(text))) { idx.push(m.index); kinds.push(m[1] ?? "input"); }
      idx.forEach((start, i) => {
        const eol = text.indexOf("\n", start); const end = Math.min(i + 1 < idx.length ? idx[i + 1]! : text.length, eol < 0 ? text.length : eol); const seg = text.slice(start, end);
        const ty = /type:\s*"([^"]+)"/.exec(seg)?.[1] ?? (kinds[i] === "textarea" ? "textarea" : "text"); if (SKIP.has(ty)) return;
        const dt = /"data-test":\s*"([^"]*)"/.exec(seg)?.[1] || "(none)"; seen++;
        const pub = /"data-publishes":\s*"([^"]*)"/.exec(seg)?.[1]; if (pub !== undefined) { if (pub !== "1" && pub !== "candidates" && pub !== "person") missing.push(`${f}: ${dt} has an unknown notice kind`); marked++; return; }
        const EXACT: Record<string, string> = { "home.js:(none)": "e.g. the event link or code", "start.js:(none)": "const ti = (attrs) =>" }; /* a box without a data-test is exempt only when its text is exactly this one */ const key = dt === "(none)" ? `${f}:(none)` : dt; if (UNPUBLISHED[key] && (dt !== "(none)" || (text.slice(Math.max(0, start - 40), start) + seg).includes(EXACT[key] ?? "\u0000"))) return; missing.push(`${f}: ${dt}`);
      });
    }
    expect(missing).toEqual([]); expect(marked).toBeGreaterThanOrEqual(30); expect(seen).toBeGreaterThan(marked);
  });
  test("the page enhancer exists and the notice text is one constant", async () => {
    const { readFileSync } = await import("node:fs"); const { join } = await import("node:path"); const core = readFileSync(join(import.meta.dir, "../public/assets/core.js"), "utf8");
    expect(core).toContain("[data-publishes]"); expect(core).toContain("FREE_TEXT_NOTE"); expect(core).toContain("Candidate names are published in the record; add only people who agreed."); expect(readFileSync(join(import.meta.dir, "../public/assets/desk-ballot.js"), "utf8")).toContain('"data-publishes": "candidates"');
  });
});

describe("audit AE: reasons from the address line, and officer counts from the rows", () => {
  test("a reason taken from the address line is capped at 200 characters and refused with an email address or a phone number (export, audit, dossier)", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 });
    await h.call("POST", "/api/super/request", { email: "owner@example.com" }); const sup = (await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@example.com") })).body.token;
    const q = (r: string) => encodeURIComponent(r);
    for (const [path, tok] of [[`/api/events/${e.eid}/privacy/export/${e.pid}`, e.org], [`/api/super/events/${e.eid}/audit`, sup], [`/api/super/events/${e.eid}/flats/A-101/dossier`, sup]] as const) {
      const bad1 = await h.call("GET", `${path}?reason=${q("write to a.b@example.com about it")}`, undefined, tok); expect(bad1.status).toBe(400); expect(bad1.body.error).toBe("reason_has_contact");
      expect((await h.call("GET", `${path}?reason=${q("call 9876543210 please")}`, undefined, tok)).body.error).toBe("reason_has_contact");
      expect((await h.call("GET", `${path}?reason=${q("x".repeat(201))}`, undefined, tok)).status).toBe(400);
      { const okr = await h.call("GET", `${path}?reason=${q("court order 123")}`, undefined, tok); expect(okr.body?.error).not.toBe("reason_has_contact"); expect(okr.body?.error).not.toBe("bad_reason"); }
    }
  });
  test("two Monitors appointed and none recording: the page and the model say nothing about a count", async () => {
    const { readFileSync } = await import("node:fs"); const { join } = await import("node:path");
    const ev = readFileSync(join(import.meta.dir, "../public/assets/event.js"), "utf8"); expect(ev).not.toContain("Checked in by"); expect(ev).toContain("a.officers > 0");
    const h = await H.make(); const e = await setup(h, { flats: 5 }); await appointVerified(h, e, OFFP, "attendance_officer");
    await appointVerified(h, e, HOSTP, "attendance_officer");
    const m = (await h.call("GET", `/api/events/${e.eid}`)).body.model; expect(m.attendance.officers).toBe(0); expect(m.attendance.line).toBe("Attendance was not recorded by an Attendance Monitor.");
    expect(JSON.stringify(m)).not.toMatch(/Checked in by|marked by an Attendance Officer/);
  });
});

describe("audit AF2: checks keys and photo fingerprint reach the public log, so they are whitelisted", () => {
  test("unknown check ids and a fingerprint that is not 64 lowercase hex characters are refused (400)", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    const mark = (flat: string, extra: object) => h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: flat, attendeeName: "Owner One", mode: "physical", method: "visual", ...extra }, off.token);
    const b1 = await mark("A-101", { checks: { "Rajat Agarwal was here": true } }); expect(b1.status).toBe(400); expect(b1.body.error).toBe("bad_checks");
    const b2 = await mark("A-101", { evidenceHash: "Rajat Agarwal" }); expect(b2.status).toBe(400); expect(b2.body.error).toBe("bad_evidence_hash");
    expect((await mark("A-101", { evidenceHash: "A".repeat(64) })).status).toBe(400);
    expect((await mark("A-101", { checks: { name_matches: true, flat_matches: true }, evidenceHash: "a".repeat(64) })).status).toBe(200);
  });
});

describe("audit AE2: attendance values and the check-in wording they publish", () => {
  test("a way of checking in or a kind of ID that the app does not know is refused (400), the known ones pass", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    const mark = (flat: string, extra: object) => h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: flat, attendeeName: "Owner One", mode: "physical", ...extra }, off.token);
    const b1 = await mark("A-101", { method: "I checked Rajat Agarwal" }); expect(b1.status).toBe(400); expect(b1.body.error).toBe("bad_method");
    const b2 = await mark("A-101", { method: "visual", docType: "Rajat's card" }); expect(b2.status).toBe(400); expect(b2.body.error).toBe("bad_doctype");
    expect((await mark("A-101", { method: "id_document", docType: "Aadhaar card" })).status).toBe(200);
    expect((await mark("A-102", { method: "mutual_code_exchange" })).status).toBe(200);
  });
});

describe("audit AG: client text is checked before any write, also on refusal branches", () => {
  test("rules route: unknown scope or rule name is a 400 and logs nothing; custom-rule kind is checked on both paths; flat numbers and the erase reason are limited", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 }); const entries = async () => (await h.call("GET", `/api/events/${e.eid}/log`)).body.entries as any[];
    const before = (await entries()).length;
    const r1 = await h.call("PUT", `/api/events/${e.eid}/rules`, { scope: "event", reason: "test reason", changes: { "Rajat Agarwal rule": 1 } }, e.org); expect(r1.status).toBe(400); expect(r1.body.error).toBe("unknown_param");
    const r2 = await h.call("PUT", `/api/events/${e.eid}/rules`, { scope: "Rajat Agarwal", reason: "test reason", changes: { "quorum.percent": 10 } }, e.org); expect(r2.status).toBe(400); expect(r2.body.error).toBe("bad_scope");
    expect((await entries()).length).toBe(before); expect((await entries()).some((x: any) => x.entry.type === "rule_change_rejected")).toBe(false);
    for (const remove of [false, true]) { const k = await h.call("POST", `/api/events/${e.eid}/custom-rules`, { title: "Some rule", kind: "Rajat Agarwal", value: "x", remove }, e.org); expect(k.status).toBe(400); expect(k.body.error).toBe("bad_kind"); }
    const er = (body: object) => h.call("POST", `/api/events/${e.eid}/privacy/erase`, body, e.org);
    expect((await er({ flatNo: "Rajat Agarwal's flat!", reason: "asked to erase" })).body.error).toBe("bad_flat");
    expect((await er({ flatNo: "A-101", reason: "x".repeat(201) })).status).toBe(400);
    expect((await er({ flatNo: "A-101", reason: "write to a.b@example.com" })).body.error).toBe("reason_has_contact");
    expect((await er({ flatNo: "A-101", reason: "the person asked us to" })).status).toBe(200);
  });
});

describe("audit AH: roll reasons, path ids and flat numbers", () => {
  test("a roll reason with a phone number is refused; flats 10 and 101 save; a mobile-shaped flat is refused; an unknown person id gets a 404 and logs nothing", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 }); const entries = async () => (await h.call("GET", `/api/events/${e.eid}/log`)).body.entries as any[];
    const url = `/api/events/${e.eid}/roll/flat`;
    const bad = await h.call("POST", url, { op: "add", flatNo: "B-1", reason: "Call 9876543210 for changes" }, e.org); expect(bad.status).toBe(400); expect(bad.body.error).toBe("reason_has_contact");
    const mob = await h.call("POST", url, { op: "add", flatNo: "7000123456", reason: "new flat handed over" }, e.org); expect(mob.status).toBe(400); expect(mob.body.error).toBe("bad_flat");
    expect((await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: [{ flatNo: "10", weight: 1, eligible: true }, { flatNo: "101", weight: 1, eligible: true }, { flatNo: "1201", weight: 1, eligible: true }], reason: "list of flats" }, e.org)).status).toBe(200);
    const before = (await entries()).length;
    const ex = await h.call("GET", `/api/events/${e.eid}/privacy/export/${encodeURIComponent("Rajat Agarwal")}?reason=${encodeURIComponent("subject access request")}`, undefined, e.org); expect(ex.status).toBe(404);
    expect((await entries()).length).toBe(before);
  });
});

describe("audit AI: registration number, whole-token allow list, field-named refusals", () => {
  test("a registration number shaped like a phone number is refused; MH/1234/2020 saves; the address then cannot hide a phone number behind it", async () => {
    const h = await H.make();
    const body = (reg: string, address: string) => ({ kind: "meeting", eventType: "agm", title: "Annual General Meeting 2026", venue: "Clubhouse", scheduledMs: h.now + 10 * 86_400_000, packId: "in-up-aoa", country: "IN", useRecommended: true, society: { name: "Green Park Apartments", address, registrationNo: reg, kind: "AOA" }, organizer: { name: "Raj Agarwal", email: "org@example.com", phone: "9123456780" }, turnstile: "test-ok" });
    const bad = await h.call("POST", "/api/events", body("9876543210", "Block A, call 9876543210 after 6pm")); expect(bad.status).toBe(400); expect(bad.body.error).toBe("text_has_contact");
    const bad2 = await h.call("POST", "/api/events", body("MH/1234/2020", "Block A, call 9876543210 after 6pm")); expect(bad2.status).toBe(400);
    expect((await h.call("POST", "/api/events", body("MH/1234/2020", "Block A, Park Road"))).status).toBe(201);
  });
  test("published free text names the field when it is refused", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 });
    const r = await h.call("POST", `/api/events/${e.eid}/custom-rules`, { title: "Call 9876543210 rule", kind: "text", value: "x" }, e.org); expect(r.status).toBe(400); expect(r.body.error).toBe("text_has_contact"); expect(r.body.message).toContain("title");
    const o = await h.call("POST", `/api/events/${e.eid}/officials`, { group: "other", groupLabel: "Chair", name: "Anil Mehta", designation: "write to a.b@example.com" }, e.org); expect(o.status).toBe(400); expect(o.body.message).toContain("designation");
  });
});

describe("audit AI2: the audit log stores no client text from the path", () => {
  test("a path segment that is not a known route word is stored as :x", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 });
    await h.call("POST", `/api/events/${e.eid}/people/9876543210/remove`, { role: "host" }, e.org);
    await h.call("GET", `/api/events/${e.eid}/people/raman.kapoor@example.com/x`, undefined, e.org);
    const rows = (await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org)).body.rows as any[];
    expect(rows.some((r) => String(r.route).includes("9876543210") || String(r.route).includes("@example.com"))).toBe(false);
    expect(rows.some((r) => String(r.route).includes("/people/:x/remove"))).toBe(true);
    expect(rows.every((r) => String(r.route).length <= 120)).toBe(true);
  });
});

describe("audit AJ: client text kept in plain columns", () => {
  test("a roll file name is not kept; a paper void reason is one of four words; a privacy note is stored encrypted; geo errors are fixed words", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 });
    expect(h.raw.query("SELECT COUNT(*) c FROM roll_documents WHERE file_name <> 'roll.pdf'").get()).toMatchObject({ c: 0 });
    const req = await h.call("POST", "/api/privacy/request", { type: "correct", note: "my surname is spelt wrongly" }, e.org); expect(req.status).toBeLessThan(300);
    const rid = req.body.requestId; const rs = await h.call("POST", `/api/events/${e.eid}/privacy/requests/${rid}/resolve`, { action: "done", note: "Sent the data to Asha Rao by post" }, e.org); expect(rs.status).toBe(200);
    const row = h.raw.query("SELECT note FROM privacy_resolutions WHERE request_id=?").get(rid) as any; expect(row.note).not.toContain("Asha"); expect(row.note.length).toBeGreaterThan(20);
    const { readFileSync } = await import("node:fs"); const { join } = await import("node:path"); const src = readFileSync(join(import.meta.dir, "../src/handler.ts"), "utf8");
    expect(src).toContain('VOID_REASONS = ["spoiled", "wrong_flat", "damaged", "other"]'); expect(src).toContain("geoCode(c.body.geoError)");
  });
});

describe("audit AL2: after a shred nothing about the client is kept for the event", () => {
  test("shred an event: no address, device or place for any row, new rows hold no client data, the response says what is kept", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 5 });
    await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org);
    const before = (h.raw.query("SELECT COALESCE(MAX(id),0) m FROM access_audit").get() as any).m;
    const sh = await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org); expect(sh.status).toBe(200); expect(sh.body.note).toContain("payment records and security logs");
    const own = h.raw.query("SELECT ct, ip_idx, dev_idx, phase FROM access_audit WHERE event_id=? AND id>? AND route LIKE '%crypto-shred'").all(e.eid, before) as any[]; expect(own.length).toBe(2); for (const r of own) { expect(r.ct).toBe(""); expect(r.ip_idx).toBe("-"); expect(r.dev_idx).toBe("-"); } // the shred's own request AND result rows hold no client data
    const mid = (h.raw.query("SELECT COALESCE(MAX(id),0) m FROM access_audit").get() as any).m;
    await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org);
    const after = h.raw.query("SELECT ct, ip_idx, dev_idx, actor_ref, bsid_idx, bid_idx FROM access_audit WHERE event_id=? AND id>?").all(e.eid, mid) as any[];
    expect(after.length).toBeGreaterThan(0); for (const r of after) { expect(r.ct).toBe(""); expect(r.ip_idx).toBe("-"); expect(r.dev_idx).toBe("-"); expect(r.actor_ref).toBeNull(); expect(r.bsid_idx).toBeNull(); expect(r.bid_idx).toBeNull(); }
    const org = await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org);
    if (org.status === 200) for (const r of org.body.rows) { expect(r.ip).toBeUndefined(); expect(r.device).toBeUndefined(); }
    await h.call("POST", "/api/super/request", { email: "owner@example.com" }); const sup = (await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@example.com") })).body.token;
    const dos = await h.call("GET", `/api/events/${e.eid}/flats/A-101/evidence`, undefined, e.org); void dos;
    const rowsOrg = await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org); if (rowsOrg.status === 200) for (const r of rowsOrg.body.rows) { expect(r.ipFingerprint).toBeUndefined(); expect(r.deviceFingerprint).toBeUndefined(); expect(r.ref).toBeUndefined(); }
    const full = await h.call("GET", `/api/super/events/${e.eid}/audit?reason=${encodeURIComponent("check after shred")}`, undefined, sup); expect(full.status).toBe(200);
    for (const r of full.body.rows) { expect(r.ip).toBeUndefined(); expect(r.device).toBeUndefined(); expect(r.userAgent).toBeUndefined(); }
  });
  test("two sentences with a handle sign are saved; every address form is still flagged", async () => {
    const { scanPublic } = await import("../../../packages/engine/src");
    for (const ok of ["Chair @ Hall. Next steps", "Venue @ Hall. Please", "Meet @ Hall. In the evening"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    for (const bad of ["raman @ example . com", "raman @ example.com", "raman at example.com", "raman@example dot com", "raman(at)example.com", "raman [at] example [dot] com"]) expect(scanPublic("write " + bad).some((f) => f.kind === "email")).toBe(true);
  });
});

describe("audit AP: strict yes/no fields and what an erased event still shows", () => {
  test("a flat is eligible only when told so with a real boolean; a wrong type is a 400", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    for (const bad of ["no", "false", 0, null]) { const r = await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: [{ flatNo: "A-1", weight: 1, eligible: bad }], reason: "list" }, e.org); expect(r.status).toBe(400); expect(r.body.error).toBe("bad_eligible"); }
    const url = `/api/events/${e.eid}/roll/flat`;
    const a1 = await h.call("POST", url, { op: "add", flatNo: "Z-1", eligible: "no", reason: "new flat handed over" }, e.org); expect(a1.status).toBe(400); expect(a1.body.error).toBe("bad_eligible");
    const c1 = await h.call("POST", url, { op: "change", flatNo: "A-101", eligible: "false", reason: "changed my mind" }, e.org); expect(c1.status).toBe(400); expect(c1.body.error).toBe("bad_eligible");
    expect((await h.call("POST", url, { op: "add", flatNo: "Z-2", eligible: false, reason: "not a voting flat" }, e.org)).status).toBe(200);
  });
  test("after a shred the flat evidence shows no fingerprint and no person id; the shred answer says what is still stored", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const sh = await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org); expect(sh.status).toBe(200);
    expect(sh.body.note).toContain("Some records are kept by design and are not removed by an erasure");
    const ev = await h.call("GET", `/api/events/${e.eid}/flats/A-101/evidence`, undefined, e.org);
    if (ev.status === 200) { const txt = JSON.stringify(ev.body); for (const k of ["deviceFingerprint", "browserFingerprint", "ipFingerprint", "takenBy\":\"p_", "browserSessionFingerprint", "browserCookieFingerprint"]) expect(txt).not.toContain(k); }
  });
});

describe("audit AP2: no platform-key audit row leads back to an erased event", () => {
  test("requests of an event keep no client record outside the event key; no result row points to a platform row of another scope", async () => {
    const h = await H.make(); h.device = "device-ap2-aaaaaaaa0001";
    const start = (h.raw.query("SELECT COALESCE(MAX(id),0) m FROM access_audit").get() as any).m;
    const e = await setup(h, { flats: 3 });
    await h.call("GET", "/api/h/not-a-real-handshake-token", undefined, undefined, "77.77.77.77");
    await h.call("GET", `/api/events/${e.eid}/audit`, undefined, e.org, "77.77.77.77");
    await h.call("GET", `/api/events/${e.eid}/flats/A-101/evidence`, undefined, e.org, "77.77.77.77");
    await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: [{ flatNo: "A-1", weight: 1, eligible: true }], reason: "list of flats" }, e.org, "77.77.77.77");
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org, "77.77.77.77")).status).toBe(200);
    const platform = h.raw.query("SELECT route, ct, ip_idx, dev_idx, bsid_idx, bid_idx FROM access_audit WHERE id>? AND event_id='platform'").all(start) as any[];
    for (const r of platform) if (!/^\/api\/(super|internal|owner|pay|auth)(\/|$)/.test(r.route)) { expect(r.ct).toBe(""); expect(r.ip_idx).toBe("-"); expect(r.dev_idx).toBe("-"); expect(r.bsid_idx).toBeNull(); expect(r.bid_idx).toBeNull(); }
    expect(platform.some((r) => r.route === "/api/h/:x")).toBe(true);
    const mine = h.raw.query("SELECT ct, key_scope FROM access_audit WHERE id>? AND event_id=?").all(start, e.eid) as any[]; for (const r of mine) if (r.key_scope !== "event") expect(r.ct).toBe("");
    const linked = h.raw.query("SELECT COUNT(*) c FROM access_audit r JOIN access_audit p ON p.id=r.ref_id WHERE r.id>? AND r.event_id=? AND p.event_id<>r.event_id").get(start, e.eid) as any; expect(linked.c).toBe(0);
  });
});

describe("audit AQ2: what a shred clears in the handshake table", () => {
  test("a handshake with a mobile number: after the shred the keyed hash, the masked number, the sealed name and the device hashes are gone", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    const hs = await h.call("POST", `/api/events/${e.eid}/handshakes`, { flatNo: "A-101", attendeeName: "Owner One", mobile: "9876543210" }, off.token); expect(hs.status).toBeLessThan(300);
    const before = h.raw.query("SELECT mobile_fp, mobile_masked, attendee_name FROM handshakes WHERE event_id=?").get(e.eid) as any; expect(before.mobile_fp).toBeTruthy(); expect(before.mobile_masked).toBeTruthy();
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org)).status).toBe(200);
    const after = h.raw.query("SELECT mobile_fp, mobile_masked, attendee_name, device_hash, ua_hash, ip_hash, voter_token FROM handshakes WHERE event_id=?").get(e.eid) as any;
    expect(after.mobile_fp).toBeNull(); expect(after.mobile_masked).toBeNull(); expect(after.attendee_name).toBe(""); expect(after.device_hash).toBeNull(); expect(after.ua_hash).toBeNull(); expect(after.ip_hash).toBeNull(); expect(after.voter_token).toBeNull();
  });
});
