import { describe, expect, test } from "bun:test";
import { scanForTest } from "./scan-helper";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appendEntry, genesisHash, verifyChain, type SignedEntry } from "../src/log";
import { generateSigningKey } from "../src/crypto";
import { buildReportModel, checkinNote, extractData, extractSeal, verifyReportHtml, verifyEmbedded, stripSeal, fileDigest } from "../src/model";
import { renderReportHtml, sealReport } from "../src/render";
import { replayLog } from "../src/replay";
import { scanPublic } from "../src/masking";
import { cloneTemplate } from "../src/clone";
import { progressOf } from "../src/progress";
import { VERIFIER_JS } from "../src/verifier.generated";
import { HOST, OFFICER, ORG, PRIVATE_STRINGS, Scenario, testKey } from "./helpers";

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe("signed hash chain", () => {
  test("an honest log verifies, with and without an anchored head", async () => {
    const s = await Scenario.fullMeeting();
    const k = await testKey();
    const r = await verifyChain(s.entries, k.publicKeyRaw, { seq: 5, hash: s.entries[4]!.hash });
    expect(r.ok).toBe(true); expect(r.count).toBe(s.entries.length);
    expect(s.entries[0]!.entry.prev).toBe(await genesisHash(s.eid));
  });
  test("EDIT a payload byte -> flagged (hash mismatch)", async () => {
    const s = await Scenario.fullMeeting(); const k = await testKey();
    const e = clone(s.entries); (e[9]!.entry.payload as any).flatNo = "A-999";
    const r = await verifyChain(e, k.publicKeyRaw);
    expect(r.ok).toBe(false); expect(r.problems[0]).toMatchObject({ reason: "hash_mismatch" });
  });
  test("DROP an entry -> flagged; REORDER -> flagged", async () => {
    const s = await Scenario.fullMeeting(); const k = await testKey();
    const dropped = clone(s.entries); dropped.splice(6, 1);
    expect((await verifyChain(dropped, k.publicKeyRaw)).problems[0]!.reason).toBe("seq_gap");
    const swapped = clone(s.entries); [swapped[6], swapped[7]] = [swapped[7]!, swapped[6]!];
    expect((await verifyChain(swapped, k.publicKeyRaw)).ok).toBe(false);
  });
  test("FORGE: a re-hashed edit without the key fails on the signature; so does another key", async () => {
    const s = await Scenario.fullMeeting(); const k = await testKey(); const other = await generateSigningKey();
    // attacker rewrites entry 9 and every later hash/link (a DB admin can do that) but cannot sign
    const forged = clone(s.entries) as SignedEntry[];
    (forged[8]!.entry.payload as any).flatNo = "A-999";
    const { entryHash } = await import("../src/log");
    let prev = forged[7]!.hash;
    for (let i = 8; i < forged.length; i++) { forged[i]!.entry.prev = prev; forged[i]!.hash = await entryHash(forged[i]!.entry); prev = forged[i]!.hash; }
    expect((await verifyChain(forged, k.publicKeyRaw)).problems[0]).toMatchObject({ seq: 9, reason: "bad_signature" });
    expect((await verifyChain(s.entries, other.publicKeyRaw)).ok).toBe(false);
  });
  test("TRUNCATED tail is caught by an anchored head; a rewritten chain by the head hash", async () => {
    const s = await Scenario.fullMeeting(); const k = await testKey();
    const head = { seq: s.entries.length, hash: s.entries.at(-1)!.hash };
    const cut = s.entries.slice(0, -3);
    expect((await verifyChain(cut, k.publicKeyRaw)).ok).toBe(true); // alone, a clean prefix looks fine ...
    expect((await verifyChain(cut, k.publicKeyRaw, head)).problems[0]!.reason).toBe("truncated"); // ... the anchor exposes it
    expect((await verifyChain(s.entries, k.publicKeyRaw, { seq: 5, hash: "0".repeat(64) })).problems[0]!.reason).toBe("head_mismatch");
  });
  test("a payload carrying a full e-mail or phone number cannot even be written", async () => {
    const k = await testKey();
    await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { who: "rajat@example.com" }, ts: 1, privateKey: k.privateKeyPkcs8 })).rejects.toThrow(/not masked/);
    await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { who: "9876543210" }, ts: 1, privateKey: k.privateKeyPkcs8 })).rejects.toThrow(/not masked/);
  });
});

describe("replay semantics (the verifier also re-checks the rules)", () => {
  test("an honest meeting replays with zero problems and the right result", async () => {
    const s = await Scenario.fullMeeting();
    const st = await s.state();
    expect(st.problems).toEqual([]);
    expect(st.status).toBe("closed");
    const t = st.results.get("pt_1")!;
    expect(t.outcome).toBe("carried");
    expect(t.options.find((o) => o.option === "yes")!.count).toBe(6);
  });
  test("VOTE TWICE, VOTE BEFORE PRESENT, VOTE AFTER CLOSE written into a log are all flagged by replay", async () => {
    const s = await Scenario.create();
    await s.addPoint("pt_1", "1"); await s.pay(); await s.publish(); await s.start();
    await s.attend("A-101"); await s.open("pt_1");
    await s.voteOpen("A-101", "pt_1", ["yes"]);
    await s.voteOpen("A-101", "pt_1", ["no"]); // twice
    await s.voteOpen("A-105", "pt_1", ["yes"]); // not present
    await s.close("pt_1");
    await s.voteOpen("A-101", "pt_1", ["yes"]); // after close
    const p = (await s.state()).problems.join(" | ");
    expect(p).toContain("voted twice"); expect(p).toContain("without being marked present"); expect(p).toContain("while it was closed");
  });
  test("a doctored result is flagged: result_computed that does not match the votes", async () => {
    const s = await Scenario.fullMeeting();
    const st = await s.state();
    const bad = await Scenario.create(); await bad.addPoint("pt_1", "1"); await bad.pay(); await bad.publish(); await bad.start();
    await bad.attend("A-101"); await bad.open("pt_1"); await bad.voteOpen("A-101", "pt_1", ["no"]);
    await bad.add("point_closed", bad.org, { pointId: "pt_1", by: ORG.pid });
    const fake = JSON.parse(JSON.stringify(st.results.get("pt_1")!)); // the 6-yes result of the other meeting
    await bad.add("result_computed", { system: true }, { pointId: "pt_1", tally: fake });
    expect((await bad.state()).problems.join()).toContain("does not match the recomputed tally");
  });
  test("RULE CHANGE after voting opened on that point is flagged by replay", async () => {
    const s = await Scenario.create();
    await s.addPoint("pt_1", "1"); await s.pay(); await s.publish(); await s.start(); await s.attend("A-101"); await s.open("pt_1");
    await s.add("rule_changed", s.org, { scope: "pt_1", param: "tie.break", old: "none", new: "lots", reason: "x" });
    expect((await s.state()).problems.join()).toContain("rule changed after point");
  });
  test("secret ballot: the sealed box must match the flats that voted (stuffed box flagged)", async () => {
    const s = await Scenario.create();
    await s.addPoint("pt_1", "1", { secret: true }); await s.pay(); await s.publish(); await s.start(); await s.attend("A-101"); await s.attend("A-102"); await s.open("pt_1");
    await s.voteSecret("A-101", "pt_1", ["yes"]);
    s.ballots.get("pt_1")!.push({ receipt: "f".repeat(64), choices: ["yes"], weight: 1, kind: "official" }); // an extra ballot nobody cast
    await s.close("pt_1");
    expect((await s.state()).problems.join()).toContain("ballot box holds 2 ballots but 1 flats voted");
  });
});

describe("the public page / report", () => {
  async function built(secret = false) {
    const s = await Scenario.fullMeeting(secret);
    const k = await testKey();
    const st = await s.state(); const model = buildReportModel(st);
    const html0 = renderReportHtml(model, s.entries, k.publicKeyRaw, k.kid);
    const { html, seal } = await sealReport(html0, model, k.privateKeyPkcs8, k.kid);
    return { s, k, st, model, html0, html, seal };
  }
  test("deterministic: the same log renders the same bytes", async () => {
    const a = await built(), b = await built();
    expect(a.html0).toBe(b.html0);
  });
  test("a sealed report verifies end to end (seal, chain, signatures, replay, figures)", async () => {
    const { html, k } = await built();
    const v = await verifyReportHtml(html, { publicKey: k.publicKeyRaw });
    expect(v).toMatchObject({ ok: true, seal: true, chain: true, model: true, resultsMatch: true });
    expect(v.problems).toEqual([]);
  });
  test("TAMPER with the downloaded file -> flagged: static text, embedded figures, a log hash, the seal, the key", async () => {
    const { html, k, seal } = await built();
    const t1 = html.replace("Green Park Apartments", "Green Park Apartmentz"); // visible text
    expect((await verifyReportHtml(t1)).ok).toBe(false);
    const t2 = html.replace("Approve the accounts", "Approve the account5"); // inside the embedded JSON too
    expect((await verifyReportHtml(t2)).ok).toBe(false);
    const t3 = html.replace(seal.sig, seal.sig.slice(0, -2) + (seal.sig.endsWith("AA") ? "BB" : "AA"));
    expect((await verifyReportHtml(t3)).seal).toBe(false);
    const d = extractData(html)!; const h0 = d.log[3]!.hash; const t4 = html.split(h0).join("0".repeat(64));
    expect((await verifyReportHtml(t4)).ok).toBe(false);
    const other = await generateSigningKey();
    expect((await verifyReportHtml(html, { publicKey: other.publicKeyRaw })).ok).toBe(false);
    expect((await verifyReportHtml(html, { expectedFileSha256: "0".repeat(64) })).digestMatches).toBe(false);
    expect((await verifyReportHtml(html, { expectedFileSha256: seal.fileSha256 })).ok).toBe(true);
    expect((await verifyReportHtml("<html>nothing</html>")).ok).toBe(false);
  });
  test("a doctored figure that is re-signed by an attacker without the key still fails (signature)", async () => {
    const { html, s } = await built();
    const d = extractData(html)!; d.model.points[0]!.tally!.outcome = "not_carried" as any;
    const swapped = html.replace(/<script type="application\/json" id="aoa-data">[\s\S]*?<\/script>/, `<script type="application/json" id="aoa-data">${JSON.stringify(d)}</script>`);
    const v = await verifyReportHtml(swapped);
    expect(v.ok).toBe(false); expect(s.entries.length).toBeGreaterThan(5);
  });
  test("a validly SIGNED file whose displayed figures disagree with the log is flagged (a buggy or dishonest generator)", async () => {
    const { s, k, st } = await built();
    const model = structuredClone(buildReportModel(st)); model.points[0]!.tally!.options[0]!.count = 99; // report says 99 yes votes
    const { html } = await sealReport(renderReportHtml(model, s.entries, k.publicKeyRaw, k.kid), model, k.privateKeyPkcs8, k.kid);
    const v = await verifyReportHtml(html);
    expect(v.seal).toBe(true); expect(v.chain).toBe(true); // the signature and the chain are fine ...
    expect(v.model).toBe(false); expect(v.ok).toBe(false); // ... but the figures are not what the log produces
    expect(v.problems.join()).toContain("displayed figures do not match the log");
  });
  test("PUBLIC OUTPUT contains no complete e-mail, phone number or person name (scanner over HTML, JSON and log)", async () => {
    const { html, s, model } = await built();
    // staff and an attendee all have real-looking private contacts in the test data
    await s.appoint(HOST, "host", ORG.pid); await s.appoint(OFFICER, "attendance_officer", HOST.pid);
    const st = await s.state(); const m2 = buildReportModel(st); const k = await testKey();
    const page = renderReportHtml(m2, s.entries, k.publicKeyRaw, k.kid);
    for (const text of [html, page, JSON.stringify(model), JSON.stringify(s.entries), JSON.stringify(m2)]) {
      expect(scanForTest(text, { ignoreStrings: ["REG/2020/118"], forbidden: PRIVATE_STRINGS })).toEqual([]);
    }
    expect(page).toContain("Raj****** Aga******");
  });
  test("the embedded verifier bundle is current with the source and runs in a bare JS context", async () => {
    expect(VERIFIER_JS.length).toBeGreaterThan(5000);
    const g: any = { crypto: globalThis.crypto, TextEncoder, TextDecoder, atob, btoa };
    new Function("globalThis", "crypto", "TextEncoder", "TextDecoder", "atob", "btoa", VERIFIER_JS)(g, g.crypto, TextEncoder, TextDecoder, atob, btoa);
    expect(typeof g.aoaVerify.verifyReportHtml).toBe("function");
    const { html } = await built();
    expect((await g.aoaVerify.verifyReportHtml(html)).ok).toBe(true);
    const rebuilt = await Bun.build({ entrypoints: ["packages/engine/src/browser-verifier.ts"], target: "browser", format: "iife", minify: true });
    expect(await rebuilt.outputs[0]!.text()).toBe(VERIFIER_JS);
  });
  test("the copy the /verify/ page loads (apps/api/public/assets/verifier.js) is the same text as the embedded bundle, and the build script writes both", () => {
    const page = readFileSync(join(import.meta.dir, "../../../apps/api/public/assets/verifier.js"), "utf8");
    expect(page).toBe(VERIFIER_JS);
    const script = readFileSync(join(import.meta.dir, "../../../scripts/build-verifier.ts"), "utf8");
    expect(script).toContain("packages/engine/src/verifier.generated.ts"); expect(script).toContain("apps/api/public/assets/verifier.js");
  });
  test("LIVE then FINAL: the same page is a live dashboard mid-event and a sealed report after close", async () => {
    const s = await Scenario.create();
    await s.addPoint("pt_1", "1", { secret: true }); await s.pay(); await s.publish(); await s.start();
    for (let i = 0; i < 4; i++) await s.attend(`A-${101 + i}`);
    await s.open("pt_1"); await s.voteSecret("A-101", "pt_1", ["yes"]); await s.voteSecret("A-102", "pt_1", ["no"]);
    const k = await testKey(); const st = await s.state(); const live = buildReportModel(st);
    const page = renderReportHtml(live, s.entries, k.publicKeyRaw, k.kid);
    expect(live.live).toBe(true); expect(live.phase).toBe("voting_day");
    expect(page).toContain("LIVE"); expect(page).toContain("2</b> of <b>4</b> present flats have voted");
    expect(page).toContain("Totals appear when voting on this secret ballot closes"); // no running totals on a secret ballot
    expect(live.points[0]!.tally).toBeNull();
    const ve = await verifyEmbedded(extractData(page)!);
    expect(ve.ok).toBe(true); // the unsealed live page is still chain+signature+figures verifiable
    await s.close("pt_1"); await s.closeEvent();
    const fin = buildReportModel(await s.state());
    expect(fin.live).toBe(false); expect(fin.phase).toBe("report"); expect(fin.points[0]!.tally!.ballots).toBe(2); expect(fin.points[0]!.receipts!.length).toBe(2);
  });
  test("attendance line: zero officers -> 'not recorded by an Attendance Monitor'; with a verified officer marking -> 'recorded'", async () => {
    const a = await Scenario.fullMeeting();
    expect(buildReportModel(await a.state()).attendance.line).toBe("Attendance was not recorded by an Attendance Monitor.");
    const s = await Scenario.create();
    await s.addPoint("pt_1", "1"); await s.pay(); await s.publish();
    await s.appoint(OFFICER, "attendance_officer", ORG.pid);
    await s.start(); await s.attend("A-101", { pid: OFFICER.pid, role: "attendance_officer" }, true);
    expect(buildReportModel(await s.state()).attendance.line).toBe("Attendance was recorded by 1 Attendance Monitor, with the member present.");
  });
  test("audit AC: the count is the Monitors who recorded, not everyone appointed; the note under the line never contradicts it", async () => {
    const O2 = { ...OFFICER, pid: "p_offr000000000002", name: "Anil Mehta", email: "anil@example.com" }, O3 = { ...OFFICER, pid: "p_offr000000000003", name: "Rita Shah", email: "rita@example.com" };
    const s = await Scenario.create(); await s.addPoint("pt_1", "1"); await s.pay(); await s.publish();
    for (const o of [OFFICER, O2, O3]) await s.appoint(o, "attendance_officer", ORG.pid);
    await s.start(); await s.attend("A-101", { pid: OFFICER.pid, role: "attendance_officer" }, true); await s.attend("A-102", { pid: OFFICER.pid, role: "attendance_officer" }, true);
    const m = buildReportModel(await s.state()); expect(m.attendance.line).toBe("Attendance was recorded by 1 Attendance Monitor, with the member present."); expect(checkinNote(m.attendance.line)).toContain("recorded by an officer with the member present");
    await s.attend("A-103", s.org, false); // one flat marked by the Organizer: only partly recorded
    const part = buildReportModel(await s.state()); expect(part.attendance.line).toBe("Attendance was only partly recorded by Attendance Monitors."); expect(checkinNote(part.attendance.line)).not.toMatch(/recorded by an officer/);
    const fm = await Scenario.fullMeeting(); const none = buildReportModel(await fm.state()); expect(none.attendance.line).toBe("Attendance was not recorded by an Attendance Monitor."); expect(checkinNote(none.attendance.line)).not.toMatch(/recorded by an officer/);
    const k = await generateSigningKey(); const html = renderReportHtml(none, fm.entries, k.publicKeyRaw, k.kid); expect(html).not.toMatch(/Check-ins are recorded by an officer/); expect(html).toContain("Check-ins rely on the society");
  });
  test("audit AD2: the test-side name scan skips only real opaque tokens and matches whole words; the production scan keeps its plain check", () => {
    const sig = "AAAAneHa" + "7".repeat(40) + "AAAA";
    expect(scanForTest("sig " + sig + " end", { forbidden: ["Neha"] })).toEqual([]);
    expect(scanForTest("hello Neha Gupta", { forbidden: ["Neha"] }).map((f) => f.kind)).toEqual(["forbidden"]);
    expect(scanForTest("Nehal is a different word", { forbidden: ["Neha"] })).toEqual([]);
    for (const t of ["Rajat_Agarwal_Kapoor_Sharma", "Rajat-Agarwal-Kapoor-Sharma attended", "Mr Rajat Agarwal-Kapoor-Sharma attended"]) expect(scanForTest(t, { forbidden: ["Rajat"] }).map((f) => f.kind)).toEqual(["forbidden"]);
    for (const t of ["Rajat_Agarwal_Kapoor_Sharma", "Rajat-Agarwal-Kapoor-Sharma attended", "Mr Rajat Agarwal-Kapoor-Sharma attended"]) expect(scanPublic(t, { forbidden: ["Rajat"] }).map((f) => f.kind)).toEqual(["forbidden"]);
    expect(scanPublic("Mr Rajat Agarwal-Kapoor-Sharma attended", { forbidden: ["Rajat Agarwal"] }).map((f) => f.kind)).toEqual(["forbidden"]);
    expect(scanPublic("Call 9876543210 now").map((f) => f.kind)).toEqual(["phone"]);
    for (const p of ["9876 543210", "+91 9876 543210", "(98765) 43210", "98765 432 10", "98 76 54 32 10"]) expect(scanPublic("mobile " + p + " ok").some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["time 1700000000000 stamp", "id p_org0000000000001 here", "date 2026-12-14 10:22", "5 10 15 20 25", "hash " + "a1b2c3d4".repeat(8)]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    expect(scanPublic("Neha Gupta", { forbidden: ["Neha Gupta"] }).map((f) => f.kind)).toEqual(["forbidden"]);
  });
  test("audit AF: dates and times are not phone numbers (and a payload with them can be saved); slash-separated numbers are; amounts", async () => {
    const k = await generateSigningKey();
    for (const t of ["Postponed to 14-12-2026 10:30 am", "14.12.2026 10:30", "14 12 2026 10:30", "14/12/2026 10:30", "2026-12-14", "Meeting at 10:30 on 14 December 2026"]) {
      expect(scanPublic(t).filter((f) => f.kind === "phone")).toEqual([]);
      await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { reason: t }, ts: 1, privateKey: k.privateKeyPkcs8 })).resolves.toBeDefined();
    }
    for (const p of ["98765/43210", "98765 / 43210", "98765 43210", "98 76 54 32 10"]) expect(scanPublic("mobile " + p + " ok").some((f) => f.kind === "phone")).toBe(true);
    expect(scanPublic("Rs 10,00,00,000").filter((f) => f.kind === "phone")).toEqual([]);
    for (const t of ["Postponed to 14-12-2026 10:30", "Meeting on 14.12.26 10.30", "Resolution 12-2026-0045", "Flat 1201-1202-12", "Resolution 12 2026 0045 ok"]) {
      expect(scanPublic(t).filter((f) => f.kind === "phone")).toEqual([]);
      await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { reason: t }, ts: 1, privateKey: k.privateKeyPkcs8 })).resolves.toBeDefined();
    }
    expect(scanPublic("Plan No. 1000000001").filter((f) => f.kind === "phone")).toEqual([]); expect(scanPublic("Call 9876543210").some((f) => f.kind === "phone")).toBe(true);
    for (const p of ["+91 9876 543210", "(98765) 43210", "98765 432 10", "9876 543210"]) expect(scanPublic("mobile " + p + " ok").some((f) => f.kind === "phone")).toBe(true);
    // a bare 10-digit run starting 6 to 9 is a phone number whatever word comes before it (labelled numbers are the usual way a phone appears); runs starting 0 to 5 may pass.
    for (const ok of ["Membership 2026121401", "Plot 1000000001", "Receipt 1400004567 issued", "Agenda 3210987654", "unix 1765700000"]) { expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]); await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { note: ok }, ts: 1, privateKey: k.privateKeyPkcs8 })).resolves.toBeDefined(); }
    for (const bad of ["9876543210", "Call 9876543210 now", "mobile 9876543210", "Contact No: 9876543210", "Mobile no 9876543210 for the Secretary", "Ph No. 9876543210", "Call Rs 9876543210", "Flat 7000123456", "Amount 8500000000"]) expect(scanPublic(bad).some((f) => f.kind === "phone")).toBe(true);
  });
  test("audit AG2: compliance line prints flats and distinct Monitors", async () => {
    const { complianceChecks } = await import("../src/compliance");
    const O2 = { ...OFFICER, pid: "p_offr000000000002", name: "Anil Mehta", email: "anil@example.com" };
    const line = async (s: any) => complianceChecks(await s.state()).checks.find((c) => c.id === "attendance")!.detail;
    const two = await Scenario.create(); await two.addPoint("pt_1", "1"); await two.pay(); await two.publish();
    await two.appoint(OFFICER, "attendance_officer", ORG.pid); await two.appoint(O2, "attendance_officer", ORG.pid); await two.start();
    for (const f of ["A-101", "A-102", "A-103", "A-104"]) await two.attend(f, { pid: OFFICER.pid, role: "attendance_officer" }, true);
    for (const f of ["A-105", "A-106", "A-107"]) await two.attend(f, { pid: O2.pid, role: "attendance_officer" }, true);
    expect(await line(two)).toContain("7 flat(s) marked by 2 Attendance Monitor(s).");
    const one = await Scenario.create(); await one.addPoint("pt_1", "1"); await one.pay(); await one.publish();
    await one.appoint(OFFICER, "attendance_officer", ORG.pid); await one.start(); await one.attend("A-101", { pid: OFFICER.pid, role: "attendance_officer" }, true);
    expect(await line(one)).toContain("1 flat(s) marked by 1 Attendance Monitor(s).");
  });
  test("audit AK: there is no allow list; nothing is exempt from the scan", async () => {
    const { flatProblem, cleanSchedule, maskEmail, maskName } = await import("../src");
    // there is no allow list: nothing is exempt from the scan, with or without a registration number in the payload
    for (const t of ["98765,43210", "Call 98765,43210", "98765|43210", "98765:43210", "98765;43210", "98765, 43210", "call 9876543210", "98 76 54 32 10", "98765/43210", "+91 9876 543210"]) expect(scanPublic(t).some((f) => f.kind === "phone")).toBe(true);
    for (const t of [{ reg: "MH/1234/2020", note: "call 98765,43210" }, { reg: "98765", note: "98765,43210" }, { reg: "43210", note: "Call 98765,43210" }]) await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: t, ts: 1, privateKey: (await generateSigningKey()).privateKeyPkcs8 })).rejects.toThrow(/not masked/);
    for (const t of ["98765, 43210", "98765 | 43210", "98765 : 43210", "98765 + 43210", "Flat 1201 call 98765432101201", "call 9876543210120", "call 1009876543210", "call 9\u0303876543210"]) expect(scanPublic(t).some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["time 1734172800000 stamp", "id p_org0000000000001", "hash " + "a1b2c3d4".repeat(8), "ts 20261214103000"]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    expect(scanPublic("write raman at example dot com").some((f) => f.kind === "email")).toBe(true);
    for (const m of ["Raman AT example DOT com", "RAMAN KAPOOR AT EXAMPLE DOT COM", "raman.kapoor AT example.com"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    expect(scanPublic("call 1-98765-43210").some((f) => f.kind === "phone")).toBe(true);
    for (const m of ["raman\\example.info", "raman\\example.me", "Raman\\Example.COM", "neha(a)example.com", "neha[a]example.com"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    expect(scanPublic("call 98765\u204443210").some((f) => f.kind === "phone")).toBe(true); expect(scanPublic("call 98765\u221543210").some((f) => f.kind === "phone")).toBe(true);
    // audit AP: underscore as a separator, any case for the written-out forms, more endings, look-alike dots, other signs between the groups
    for (const m of ["Mobile_98765 43210", "Mobile_98765-43210", "Contact_No_98765 43210"]) expect(scanPublic(m).some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["id p_org0000000000001", "id p_9123456789abcdef"]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    for (const m of ["raman AT example.com", "Raman At example.com", "RAMAN AT EXAMPLE DOT COM", "raman_AT_example_dot_com", "raman at example.COM", "raman at example.info", "raman at example.me", "raman@example\u00B7com", "raman@example\u2027com", "raman@example\u22C5com", "raman@example\u2E33com", "r\u00E9man@example.com"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    for (const p of ["call 98765*43210", "call 98765~43210"]) expect(scanPublic(p).some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["Chair AT Hall. In the evening", "Meet @ Hall. In the evening"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    // audit AM2: disguised dots, a backslash for the @, full-width and mathematical letters, superscript and circled digits, fillers and look-alike separators
    for (const m of ["raman@example[.]com", "raman@example(.)com", "raman@example\u3002com", "raman\\example.com", "\uFF52\uFF41\uFF4D\uFF41\uFF4E\uFF20\uFF45\uFF58\uFF41\uFF4D\uFF50\uFF4C\uFF45\uFF0E\uFF43\uFF4F\uFF4D", "\u{1D42B}\u{1D41A}\u{1D426}\u{1D41A}\u{1D427}@\u{1D41E}\u{1D431}\u{1D41A}\u{1D426}\u{1D429}\u{1D425}\u{1D41E}.\u{1D41C}\u{1D428}\u{1D426}"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    for (const p of ["call \u2079\u2078\u2077\u2076\u2075\u2074\u00B3\u00B2\u00B9\u2070", "call \u2468\u2467\u2466\u2465\u2464\u2463\u2462\u2461\u2460\u24EA", "call 98765\u316443210", "call 98765\u221943210", "call 98765\u202243210", "call 98765\u30FB43210"]) expect(scanPublic(p).some((f) => f.kind === "phone")).toBe(true);
    for (const f of ["\u2079\u2078\u2077\u2076\u2075\u2074\u00B3\u00B2\u00B9\u2070", "A\u00B2", "\u2468\u2467\u2466\u2465\u2464\u2463\u2462\u2461\u2460\u24EA"]) expect(flatProblem(f)).not.toBeNull();
    expect(maskEmail("a@example.com")).toBe("*********@*****.com"); expect(maskName("Raj \u2079\u2078\u2077")).not.toMatch(/[0-9\u2070-\u2079]/);
    // audit AM: the dot of a domain with a space or a comma next to it, an underscore before a number, a newline or tab between the groups
    for (const m of ["raman.kapoor@example .com", "raman @example .com", "raman@example. com", "raman at example . com", "raman.kapoor@example,com", "raman.kapoor@example,in", "raman_kapoor_at_example_dot_com"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    for (const ok of ["Chair @ Hall. Next steps", "Venue @ Hall. Please", "Meet @ Hall. In the evening", "meet at hall, in the lobby"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    for (const m of ["Mobile_9876543210", "Contact_No_9876543210", "9876543210_mobile"]) expect(scanPublic(m).some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["id p_91234567890abcdef", "pay_1234567890"]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    expect(scanPublic("call 98765\u30FB43210").some((f) => f.kind === "phone")).toBe(true);
    const k2 = await generateSigningKey();
    for (const note of ["98765\n43210", "98765\t43210"]) await expect(appendEntry({ eid: "x".repeat(32), prev: null, type: "t", actor: { system: true }, payload: { note }, ts: 1, privateKey: k2.privateKeyPkcs8 })).rejects.toThrow(/not masked/);
    // audit AL: Unicode dashes, a middle dot, a backslash and a non-breaking space between the groups
    for (const sep of ["\u2013", "\u2014", "\u2011", "\u2212", "\uFF0D", "\u00B7", "\\"]) expect(scanPublic("call 98765" + sep + "43210").some((f) => f.kind === "phone")).toBe(true);
    expect(scanPublic("call 98765\u00A043210").some((f) => f.kind === "phone")).toBe(true);
    // the 12-digit 91 shape needs a 6 to 9 after the 91; a plain reference or a 5+5 amount is not a number
    expect(scanPublic("call 919876543210").some((f) => f.kind === "phone")).toBe(true);
    for (const ok of ["Ref 912345678901", "Amount 12345 67890", "Ref 123456789012"]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    // plain-language addresses
    for (const m of ["raman at example.com", "raman_at_example.com", "raman.kapoor_at_example.com", "raman@example dot com"]) expect(scanPublic("write " + m).some((f) => f.kind === "email")).toBe(true);
    for (const ok of ["tea at 5pm", "stay-at-home", "meet @ 5pm", "cost @ rs.5 each", "********poor@*****.com"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    expect(maskEmail("raman.kapoor@example.com")).toBe("********poor@*****.com"); expect(scanPublic(maskEmail("a.b@example.co.in")).length).toBe(0);
    for (const m of ["write raman(@)example.com", "write raman\uFF20example.com", "write raman{at}example{dot}com", "write raman_at_example_com", "write raman-at-example-dot-com", "write raman_at_example_in"]) expect(scanPublic(m).some((f) => f.kind === "email")).toBe(true);
    for (const ok of ["the cat_at_home", "stay-at-home order", "tea at 5pm", "plan_at_10"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    for (const t of ["flats 1 and 2 and 10 and 101", "Reg 1234567890", "MH/1234/2020"]) expect(scanPublic(t).filter((f) => f.kind === "phone")).toEqual([]);
    const grouped = ["+91 98 12 12 34 56", "98 12 12 34 56", "98-12-12-34-56", "98.12.12.34.56", "98/12/12/34/56", "98 01 01 99 10", "98 12 12 3456"];
    for (const g of grouped) { expect(scanPublic("call " + g).some((f) => f.kind === "phone")).toBe(true); expect(flatProblem(g)).not.toBeNull(); }
    for (const d of ["14-12-2026 10:30", "14.12.26 10.30", "Resolution 12-2026-0045", "Flat 1201-1202-12", "14/12/2026 10:30", "2026-12-14"]) expect(scanPublic("on " + d).filter((f) => f.kind === "phone")).toEqual([]);
    for (const f of ["9876543210", "98765 43210", "a@example.com", "x".repeat(25), "A<b>"]) expect(flatProblem(f)).not.toBeNull();
    for (const f of ["A-101", "10", "101", "B 4", "1201"]) expect(flatProblem(f)).toBeNull();
    expect(Object.keys(cleanSchedule({ start: { atMs: 1, place: " Hall ", extra: "x" }, junk: 1 })).sort()).toEqual(["end", "start", "votingEnd", "votingStart"]);
  });
  test("audit AJ2: other digit scripts, invisible characters, dialling prefixes, separators and written-out addresses", async () => {
    const { flatProblem, maskName } = await import("../src");
    const phones = ["call ९८७६५४३२१०", "call ９８７６５४３２１０", "call ٩٨٧٦٥٤٣٢١٠", "call 98765\u200B43210", "call +91\u200E98765\u200E43210", "call 0091-98765-43210", "call 00919876543210", "call 0919876543210", "call 98765,43210", "call 98765|43210", "call 98765_43210"];
    for (const p of phones) expect(scanPublic(p).some((f) => f.kind === "phone")).toBe(true);
    expect(flatProblem("९८७६५४३२१०")).not.toBeNull(); expect(flatProblem("９८７६５४३２१०")).not.toBeNull();
    for (const ok of ["time 1734172800000 stamp", "id p_org0000000000001 here", "on 14-12-2026 10:30", "Rs 10,00,00,000", "Plot 1000000001", "Resolution 12-2026-0045", "Flat 1201-1202-12", "items 7, 8, 9, 10, 11, 12"]) expect(scanPublic(ok).filter((f) => f.kind === "phone")).toEqual([]);
    for (const m of ["write raman @ example . com", "write raman(at)example.com", "write raman [at] example [dot] com"]) expect(scanPublic(m).some((f) => f.kind === "email")).toBe(true);
    for (const ok of ["meet @ 5pm", "cost @ rs.5 each", "the (at) sign", "********poor@*****.com"]) expect(scanPublic(ok).filter((f) => f.kind === "email")).toEqual([]);
    expect(maskName("Rajat 98765 43210")).not.toMatch(/\d/); expect(maskName("Rajat Agarwal")).toBe("Raj****** Aga******");
  });
  test("provenance: who appointed whom is a tree rooted at the Organizer", async () => {
    const s = await Scenario.create();
    await s.appoint(HOST, "host", ORG.pid); await s.appoint(OFFICER, "attendance_officer", HOST.pid);
    const m = buildReportModel(await s.state());
    expect(m.tree.length).toBe(1); expect(m.tree[0]!.roles).toEqual(["organizer"]);
    expect(m.tree[0]!.children[0]!.roles).toEqual(["host"]); expect(m.tree[0]!.children[0]!.children[0]!.roles).toEqual(["attendance_officer"]);
  });
});

describe("clone from an old event", () => {
  test("copies profile, pack, options, flats, agenda structure, labels; NEVER contacts, passcodes, images, votes, attendance", async () => {
    const s = await Scenario.fullMeeting();
    await s.appoint(HOST, "host", ORG.pid); await s.add("label_set", s.org, { pid: HOST.pid, label: "Treasurer" });
    const st = await s.state();
    const t = cloneTemplate(st, { cloneIsVerifiedOrganizerOfSource: false, wantPrivateRoll: true });
    const dump = JSON.stringify(t);
    expect(t.society.registrationNo).toBe("REG/2020/118"); expect(t.flats.length).toBe(10); expect(t.points[0]!.title).toBe("Approve the accounts"); expect(t.labels).toEqual(["Treasurer"]);
    expect(t.packId).toBe("in-up-aoa"); expect(t.createdFrom).toBe(st.eid);
    expect(t.includePrivateRoll).toBe(false); // not the verified Organizer: contact roll is never offered
    for (const bad of [...PRIVATE_STRINGS, "p_org", "passcode", "evidence", "receipt", "\"mode\""]) expect(dump.toLowerCase()).not.toContain(bad.toLowerCase());
    for (const key of ["people", "votes", "ballots", "attendance", "payments", "passcodes", "images", "contacts", "scheduledMs"]) expect(Object.keys(t)).not.toContain(key);
    expect(cloneTemplate(st, { cloneIsVerifiedOrganizerOfSource: true, wantPrivateRoll: true }).includePrivateRoll).toBe(true);
  });
});

describe("progress (the step-by-step console)", () => {
  test("8 steps, big picture keys, percent grows as steps complete; next step is 'current'", async () => {
    const s = await Scenario.create();
    let p = progressOf(await s.state());
    expect(p.steps.length).toBe(8); expect(p.steps.every((x) => x.icon && x.title.en && x.title.hi)).toBe(true);
    expect(p.steps[0]!.status).toBe("done"); expect(p.currentId).toBe("agenda"); expect(p.percent).toBeLessThan(60);
    await s.addPoint("pt_1", "1"); await s.pay(); p = progressOf(await s.state());
    expect(p.currentId).toBe("publish"); expect(p.steps.find((x) => x.id === "helpers")!.optional).toBe(true);
    await s.publish(); await s.start(); await s.attend("A-101"); p = progressOf(await s.state());
    expect(p.phase).toBe("voting_day"); expect(p.voting!.flatsPresent).toBe(1); expect(p.currentId).toBe("day");
    await s.open("pt_1"); await s.close("pt_1"); await s.closeEvent(); p = progressOf(await s.state());
    expect(p.percent).toBe(100); expect(p.phase).toBe("report");
  });
  test("an unverified organizer is stuck on step 1; later steps are blocked", async () => {
    const s = await Scenario.create(); const k = await testKey();
    const fresh = await Scenario.create(); fresh.entries.splice(3); // keep created, rules, appointment (no email_verified yet)
    void s; void k;
    const p = progressOf(await fresh.state());
    expect(p.currentId).toBe("email"); expect(p.steps.find((x) => x.id === "pay")!.status).toBe("blocked");
  });
});
void stripSeal; void fileDigest; void extractSeal;

describe("a damaged or hostile report never crashes the verifier", () => {
  test("missing keys, wrong types, null entries, empty logs and garbage all produce 'not verified', never an exception", async () => {
    const s = await Scenario.fullMeeting(); const k = await testKey(); const model = buildReportModel(await s.state());
    const { html } = await sealReport(renderReportHtml(model, s.entries, k.publicKeyRaw, k.kid), model, k.privateKeyPkcs8, k.kid);
    const swap = (mut: (d: any) => void) => { const d = extractData(html)!; mut(d); return html.replace(/<script type="application\/json" id="aoa-data">[\s\S]*?<\/script>/, `<script type="application/json" id="aoa-data">${JSON.stringify(d)}</script>`); };
    const variants = [
      swap((d) => { d.log[0].ontry = d.log[0].entry; delete d.log[0].entry; }), swap((d) => { d.log[2] = null; }), swap((d) => { d.log = []; }), swap((d) => { d.log = "x"; }), swap((d) => { d.log[1].entry.seq = "1"; }),
      swap((d) => { d.log[1].hash = 5; }), swap((d) => { d.log[0].entry.eid = 7; }), swap((d) => { delete d.model; }), swap((d) => { d.publicKey = 5; }), "<html></html>", "", "<!--SEAL--><!--/SEAL-->", html.replace('id="aoa-data">', 'id="aoa-data">{{{'),
    ];
    for (const v of variants) { const r = await verifyReportHtml(v); expect(r.ok).toBe(false); expect(Array.isArray(r.problems)).toBe(true); }
    expect((await verifyEmbedded({ log: [{}] } as any)).ok).toBe(false); expect((await verifyEmbedded(null as any)).ok).toBe(false);
    for (const bad of [[{}], [null], [{ entry: {} }], "x" as any]) expect((await verifyChain(bad, k.publicKeyRaw)).ok).toBe(false);
  });
});
