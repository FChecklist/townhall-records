// Project TOWNHALL (Townhall Records) v0.3.10, change TOWNHALL-20261214-FIX, 14 Dec 2026.
// Purpose: tests for the "Townhall fixes" release. Each test below FAILS if its change is reverted:
//   1. the privacy wording no longer says official names are hidden "before anything is written to the public record" (they are stored in the signed log and masked when shown);
//   2. the erase answers and the privacy / confirm texts use one short generic statement (not the long itemised list);
//   3. designation, authority and note of an official are masked on the public JSON paths (log and r/:id/data);
//   4. staff resets are capped (3 per subject per 24 hours), so repeated resets cannot bypass the daily guess budget; the audit rows stay.
// Run: bun test --isolate apps/api/test/townhall-fixes-0310.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { H, HOSTP, OFFP, appointVerified, newEvent, setup } from "./harness";
import { advance } from "./states";
import { verifyReportHtml } from "../../../packages/engine/src";
import { maskKnownNames, maskNamesInText, maskOfficialNamesInModel, maskProblems } from "../src/public-mask";
import { scanForTest, stripOpaqueForTest } from "../../../packages/engine/test/scan-helper";
import { build } from "./states";
import { MASKED_FREE_TEXT } from "../src/public-mask";
import { normaliseEmailForReuse } from "../src/core";
import { maskName } from "../../../packages/engine/src/masking";

const root = join(import.meta.dir, "../../..");
const src = (f: string) => readFileSync(join(root, f), "utf8");

describe("1 and 2: wording, and the one short generic erase statement", () => {
  test("privacy.js no longer claims the hiding happens before anything is written; it says the names are stored in the signed record and hidden when shown", () => {
    const t = src("apps/api/public/assets/privacy.js");
    expect(t).not.toContain("before anything is written to the public record");
    expect(t).not.toContain("It contains only the hidden forms of personal data");
    expect(t).toContain("kept in full in the signed record and are hidden when a public page or file is shown");
  });
  test("the erase statement is the same short sentence in the answers, the privacy page and the confirm boxes, and the itemised list is gone", () => {
    const GENERIC = "Some records are kept by design and are not removed by an erasure, such as the signed public record, payment records and security logs. Ask the Grievance Officer for the exact list.";
    for (const f of ["apps/api/src/handler.ts", "apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js"]) {
      const t = src(f); expect(t).toContain(GENERIC);
      expect(t).not.toContain("It does not remove: the signed public record"); expect(t).not.toContain("(which contains flat numbers, masked names");
    }
  });
  test("the answers of crypto-shred and of a person erase and a flat erase carry the generic statement and never say the public record holds masked names", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const a = await h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: "A-101", name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "9812345678" }, e.org); expect(a.status).toBeLessThan(300);
    const p = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: a.body.personId, reason: "She asked, DPDP s.12" }, e.org); expect(p.status).toBe(200);
    const f = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { flatNo: "A-101", reason: "Flat asked, DPDP s.12" }, e.org); expect(f.status).toBe(200);
    const s = await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org); expect(s.status).toBe(200);
    const SCOPE = { person: "Erasing destroys the key to the contact details held for this person (email and phone), so the app can no longer read them. Their check-in name and photo stay readable until their flat or the whole event is erased.", flat: "Erasing destroys the key to the check-in names and photos held for this flat, so the app can no longer read them.", event: "Erasing destroys the key to the private details held for this event, so the app can no longer read them." };
    for (const [r, what] of [[p, "person"], [f, "flat"], [s, "event"]] as const) {
      expect(r.body.note).toContain(SCOPE[what]); // B-M3: each answer says only what its own key covers
      expect(r.body.note).toContain("Ask the Grievance Officer for the exact list."); expect(r.body.note).toContain("A one-way fingerprint of each name is kept for the life of the event, so the name can still be hidden if someone types it later.");
      expect(r.body.note).not.toContain("masked names"); expect(r.body.note).not.toContain("It does not remove:");
      expect(r.body.note.length).toBeLessThan(720); // short
    }
  });
  test("the fingerprint sentence is in the privacy page and the confirm boxes", () => { for (const f of ["apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js"]) expect(src(f)).toContain("A one-way fingerprint of each name is kept for the life of the event"); });
  test("docs/KNOWN_ISSUES.md says officials' original names are stored in the signed log and masked only when shown", () => {
    const k = src("docs/KNOWN_ISSUES.md");
    expect(k).toContain("stored in FULL in the signed log"); expect(k).toContain("masked only when shown");
    expect(k).not.toContain("flat numbers next to the masked names");
  });
});

describe("3: designation, authority and note of an official are masked on the public JSON paths", () => {
  const DES = "Zebra Secretary Alpha", AUTH = "Signs the Quokka cheques", NOTE = "ask Pradeep Nair";
  async function withOfficial() {
    const w = await build(await H.make(), "published", "meeting", false);
    const r = await w.h.call("POST", `/api/events/${w.ctx.eid}/officials`, { group: "committee", groupLabel: "Meeting Conduct Committee", name: "Lakshmi Iyer", designation: DES, authority: AUTH, note: NOTE }, w.tokens.organizer);
    expect(r.status).toBeLessThan(300);
    const empty = await w.h.call("POST", `/api/events/${w.ctx.eid}/officials`, { group: "committee", groupLabel: "Meeting Conduct Committee", name: "Om Rao", designation: "", authority: "", note: "" }, w.tokens.organizer);
    expect(empty.status).toBeLessThan(300);
    return w;
  }
  test("GET /api/events/:id/log: the official_set entries show the masked name and stars for designation, authority and note; an empty field stays empty", async () => {
    const w = await withOfficial(); const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/log`); expect(r.status).toBe(200);
    for (const raw of [DES, AUTH, NOTE, "Pradeep Nair", "Lakshmi Iyer"]) expect(r.text).not.toContain(raw);
    const sets = (r.body.entries as any[]).filter((x) => x.entry.type === "official_set").map((x) => x.entry.payload);
    const lak = sets.find((p) => p.name === maskName("Lakshmi Iyer")); expect(lak).toBeTruthy();
    expect([lak.designation, lak.authority, lak.note]).toEqual([MASKED_FREE_TEXT, MASKED_FREE_TEXT, MASKED_FREE_TEXT]);
    const om = sets.find((p) => p.name === maskName("Om Rao")); expect([om.designation, om.authority, om.note]).toEqual(["", "", ""]);
  });
  test("GET /api/r/:id/data: the model officials and the chronology line, and the log, carry none of the typed text", async () => {
    const w = await withOfficial(); const r = await w.h.call("GET", `/api/r/${w.ctx.eid}/data`); expect(r.status).toBe(200);
    for (const raw of [DES, AUTH, NOTE, "Pradeep Nair", "Lakshmi Iyer"]) expect(r.text).not.toContain(raw);
    const o = r.body.model.officials.find((x: any) => x.name === maskName("Lakshmi Iyer")); expect([o.designation, o.authority, o.note]).toEqual([MASKED_FREE_TEXT, MASKED_FREE_TEXT, MASKED_FREE_TEXT]);
    const line = (r.body.model.chronology as any[]).map((c) => c.what as string).find((x) => x.startsWith("Listed " + maskName("Lakshmi Iyer")));
    expect(line).toBe(`Listed ${maskName("Lakshmi Iyer")} (${MASKED_FREE_TEXT})`);
    const acc = (r.body.model.accountability as any[]).map((c) => c.what as string).find((x) => x.startsWith("Listed " + maskName("Lakshmi Iyer"))); // the accountability list repeats the same line
    expect(acc).toBe(`Listed ${maskName("Lakshmi Iyer")} (${MASKED_FREE_TEXT})`);
  });
  test("the stored chain and the staff full read are NOT changed: the Organizer still reads the originals", async () => {
    const w = await withOfficial(); const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/officials/full`, undefined, w.tokens.organizer); expect(r.status).toBe(200);
    const o = r.body.officials.find((x: any) => x.name === "Lakshmi Iyer"); expect([o.designation, o.authority, o.note]).toEqual([DES, AUTH, NOTE]);
  });
});

describe("4: staff resets are capped, so they cannot be used to bypass the daily guess budget", () => {
  test("a reset after every lock-out: only 3 resets are accepted, the rest answer 429, and the total of wrong guesses stays within 4 daily budgets (20 each)", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host");
    const resets: number[] = []; let wrong = 0;
    for (let round = 0; round < 30; round++) { // 30 codes, 20 minutes apart (10 hours, inside one 24-hour window); each code gets 4 wrong guesses
      h.now += 20 * 60_000;
      await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: host.pid, email: HOSTP.email }, undefined, "40." + round + ".0.1");
      let blocked = false;
      for (let i = 0; i < 4; i++) {
        const st = (await h.call("POST", "/api/auth/verify", { eventId: e.eid, personId: host.pid, code: "55555" + i }, undefined, "41." + round + "." + i + ".1")).status;
        if (st === 401) wrong++; else if (st === 429) blocked = true;
      }
      // the Organizer resets the Host every time the Host is locked out (the attack: an endless supply of fresh guess budgets)
      if (blocked) resets.push((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org)).status);
    }
    expect(resets.filter((s) => s === 200).length).toBe(3);
    expect(resets.filter((s) => s === 429).length).toBeGreaterThan(0);
    expect(wrong).toBeLessThanOrEqual(20 * 4); // one budget plus three resets; without the cap this is about 120
    expect(wrong).toBeGreaterThan(20); // the allowed resets really did give fresh budgets
  });
  test("the refused reset is still in the access audit (request and result rows, result 429) and changes nothing", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host");
    for (let i = 0; i < 3; i++) expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org)).status).toBe(200);
    const epoch = () => (h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`epoch:g:${e.eid}|${host.pid}`) as any).v;
    expect(epoch()).toBe("3");
    const req = () => h.count(`SELECT COUNT(*) c FROM access_audit WHERE event_id='${e.eid}' AND method='POST' AND phase='request'`), res429 = () => h.count(`SELECT COUNT(*) c FROM access_audit WHERE event_id='${e.eid}' AND method='POST' AND phase='result' AND status=429`);
    const r0 = req(), x0 = res429();
    const r = await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/unlock`, {}, e.org); expect(r.status).toBe(429); expect(r.body.error).toBe("too_many_resets");
    expect(epoch()).toBe("3"); expect(req()).toBe(r0 + 1); expect(res429()).toBe(x0 + 1);
  });
  test("a flat's voter-code reset has the same cap", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const st: number[] = []; for (let i = 0; i < 5; i++) st.push((await h.call("POST", `/api/events/${e.eid}/flats/A-101/unlock`, {}, e.org)).status);
    expect(st).toEqual([200, 200, 200, 429, 429]);
    // another flat has its own allowance
    expect((await h.call("POST", `/api/events/${e.eid}/flats/A-102/unlock`, {}, e.org)).status).toBe(200);
  });
});

// ---------------------------------------------------------------------------------------------- FIX2 (0.3.11)
const DES = "Zebra Secretary Alpha", AUTH = "Signs the Quokka cheques", NOTE = "ask Pradeep Nair";
/** A closed event (public page exists) with one official carrying the three free-text fields and one with none. */
async function closedWithFreeText(h: H) {
  const e = await setup(h, { flats: 10 });
  for (const o of [{ name: "Lakshmi Iyer", designation: DES, authority: AUTH, note: NOTE }, { name: "Om Rao", designation: "", authority: "", note: "" }, { name: "Ruth Jo Lee", designation: "Om", authority: "", note: "see Om or Al" }])
    expect((await h.call("POST", `/api/events/${e.eid}/officials`, { group: "committee", groupLabel: "Meeting Conduct Committee", ...o }, e.org)).status).toBeLessThan(300);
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

describe("FIX2 M1 and B-M1: the other public paths hide the three fields too", () => {
  test("anonymous GET /api/events/:id: no designation, authority or note, and the 'Listed' line shows stars only where one was typed", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    for (const o of [{ name: "Lakshmi Iyer", designation: DES, authority: AUTH, note: NOTE }, { name: "Om Rao", designation: "", authority: "", note: "" }])
      expect((await h.call("POST", `/api/events/${e.eid}/officials`, { group: "committee", groupLabel: "Meeting Conduct Committee", ...o }, e.org)).status).toBeLessThan(300);
    const r = await h.call("GET", `/api/events/${e.eid}`); expect(r.status).toBe(200);
    for (const raw of [DES, AUTH, NOTE, "Pradeep Nair"]) expect(r.text).not.toContain(raw);
    const lines = (r.body.model.chronology as any[]).map((c) => c.what as string);
    expect(lines).toContain(`Listed ${maskName("Lakshmi Iyer")} (${MASKED_FREE_TEXT})`);
    expect(lines.filter((x) => x.startsWith("Listed " + maskName("Om Rao")))).toEqual([`Listed ${maskName("Om Rao")} (committee)`]); // m4: nothing typed, so no "(******)"
    const o = r.body.model.officials.find((x: any) => x.name === maskName("Om Rao")); expect([o.designation, o.authority, o.note]).toEqual(["", "", ""]);
  });
  test("public report page: table row, chronology and the embedded data hide the fields; the sealed original keeps them and still verifies", async () => {
    const h = await H.make(); const e = await closedWithFreeText(h); const pk = (await h.call("GET", "/api/pubkey")).body.publicKey;
    const page = await h.call("GET", `/api/r/${e.eid}`); expect(page.status).toBe(200);
    for (const raw of [DES, AUTH, NOTE, "Pradeep Nair"]) expect(page.text).not.toContain(raw); // whole page, embedded aoa-data included
    expect(page.text).toContain(`<td>${maskName("Lakshmi Iyer")}</td><td>${MASKED_FREE_TEXT}</td><td>${MASKED_FREE_TEXT}<br><small>${MASKED_FREE_TEXT}</small></td>`);
    expect(page.text).toContain(`<td>${maskName("Om Rao")}</td><td></td><td></td>`); // empty stays empty
    expect(page.text).not.toContain(`Listed ${maskName("Om Rao")} (${MASKED_FREE_TEXT})`);
    const data = JSON.parse(page.text.split('id="aoa-data">')[1]!.split("</script>")[0]!);
    expect(data.log.filter((x: any) => x.entry.type === "official_set").every((x: any) => [x.entry.payload.designation, x.entry.payload.authority, x.entry.payload.note].every((v: string) => v === "" || v === MASKED_FREE_TEXT))).toBe(true);
    // the public page is still not the sealed file (as before), and the sealed original is untouched and verifies
    expect((await verifyReportHtml(page.text, { publicKey: pk })).seal).toBe(false);
    const orig = await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org);
    for (const raw of [DES, AUTH, NOTE]) expect(orig.text).toContain(raw);
    expect(await verifyReportHtml(orig.text, { publicKey: pk })).toMatchObject({ ok: true, seal: true, chain: true, model: true });
  });
  test("m1: short free text (under four characters) is hidden too, on the JSON, the log and the page", async () => {
    const h = await H.make(); const e = await closedWithFreeText(h);
    const log = await h.call("GET", `/api/events/${e.eid}/log`); const lee = (log.body.entries as any[]).map((x) => x.entry).find((x) => x.type === "official_set" && x.payload.name === maskName("Ruth Jo Lee")).payload;
    expect([lee.designation, lee.note]).toEqual([MASKED_FREE_TEXT, MASKED_FREE_TEXT]);
    const page = await h.call("GET", `/api/r/${e.eid}`); expect(page.text).not.toContain("see Om or Al"); expect(page.text).not.toContain(">Om<");
    expect((await h.call("GET", `/api/r/${e.eid}/data`)).text).not.toContain("see Om or Al");
  });
});

describe("FIX2 M2: removing and re-adding the same contact does not give a fresh budget", () => {
  test("same e-mail as a new person within 24 hours is refused; the existing person can be given the role; after 24 hours it is allowed", async () => {
    const h = await H.make(); const e = await newEvent(h); const host = await appointVerified(h, e, HOSTP, "host");
    expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/remove`, { role: "host", reason: "left" }, e.org)).status).toBeLessThan(300);
    const again = await h.call("POST", `/api/events/${e.eid}/people`, { name: HOSTP.name, email: HOSTP.email, phone: HOSTP.phone, role: "host" }, e.org);
    expect(again.status).toBe(409); expect(again.body.error).toBe("contact_recent");
    expect((await h.call("POST", `/api/events/${e.eid}/people`, { personId: host.pid, role: "host" }, e.org)).status).toBe(201); // same person id, so the same budget
    expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/remove`, { role: "host", reason: "left again" }, e.org)).status).toBeLessThan(300);
    advance(h, 25 * 3600_000);
    expect((await h.call("POST", `/api/events/${e.eid}/people`, { name: HOSTP.name, email: HOSTP.email, phone: HOSTP.phone, role: "host" }, e.org)).status).toBe(201);
  });
});

describe("FIX2 minors: cap answer agrees with the 24-hour window; removed erase phrases stay absent", () => {
  test("the 429 says 24 hours, retryAfterSec is 86400, and a flat says voter code", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 }); const u = `/api/events/${e.eid}/flats/A-101/unlock`;
    for (let i = 0; i < 3; i++) await h.call("POST", u, {}, e.org);
    const r = await h.call("POST", u, {}, e.org); expect(r.status).toBe(429);
    expect(r.text).toContain("24 hours"); expect(r.text).toContain("voter code"); expect(r.text).not.toContain("3600");
    const wait = Number(/"retryAfterSec":\s*(\d+)/.exec(r.text)![1]); expect(wait).toBeGreaterThan(23 * 3600); expect(wait).toBeLessThanOrEqual(24 * 3600); // the real remaining wait, not a fixed number
    h.now += 10 * 3600_000; h.raw.query("UPDATE sessions SET expires_ms = ?").run(h.now + 86_400_000);
    const r2 = await h.call("POST", u, {}, e.org); expect(Number(/"retryAfterSec":\s*(\d+)/.exec(r2.text)![1])).toBeLessThan(wait - 9 * 3600); // ten hours later it is shorter
    expect(src("apps/api/public/assets/fixes.js")).toContain("3 times in 24 hours"); expect(src("apps/api/public/assets/fixes.js")).not.toContain("3 times today");
  });
  test("the old itemised erase phrases stay out of every visible source", () => {
    for (const f of ["apps/api/src/handler.ts", "apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js"]) {
      const t = src(f);
      for (const gone of ["It does not remove:", "which contains flat numbers", "masked names, emails and phone numbers shown in the people list", "carry one-way lookup codes", "also held by IT Services and Razorpay", "or mail already sent", "before anything is written to the public record"]) expect(t, f + ": " + gone).not.toContain(gone);
    }
    const k = src("docs/KNOWN_ISSUES.md"); expect(k).toContain("holds the raw person id or flat number in plain text"); expect(k).not.toContain("Audit and security records with one-way lookup codes");
  });
});

describe("FIX3: every way of adding a person, and the same inbox written differently", () => {
  const people = (h: H, eid: string, body: object, tok: string) => h.call("POST", `/api/events/${eid}/people`, body, tok);
  test("normaliser: plus tags everywhere, dots and googlemail only for gmail", () => {
    expect(normaliseEmailForReuse("  Neha.Gupta+Tag@Example.COM ")).toBe("neha.gupta@example.com");
    expect(normaliseEmailForReuse("N.e.h.a+x@googlemail.com")).toBe("neha@gmail.com");
    expect(normaliseEmailForReuse("a.b@corp.com")).toBe("a.b@corp.com"); // dots kept outside gmail
  });
  test("/holders, plus-address, a different role and a Gmail dotted form are all refused after a remove; the existing person can still get the role", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 }); const host = await appointVerified(h, e, HOSTP, "host");
    expect((await h.call("POST", `/api/events/${e.eid}/people/${host.pid}/remove`, { role: "host", reason: "left" }, e.org)).status).toBeLessThan(300);
    const holder = await h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: "A-101", name: "Neha Gupta", email: HOSTP.email, phone: "9123456780" }, e.org);
    expect(holder.status).toBe(409); expect(holder.body.error).toBe("contact_recent");
    const plus = await people(h, e.eid, { name: "Neha Gupta", email: HOSTP.email.replace("@", "+two@"), phone: HOSTP.phone, role: "host" }, e.org); expect(plus.status).toBe(409);
    const other = await people(h, e.eid, { name: "Neha Gupta", email: HOSTP.email.toUpperCase(), phone: HOSTP.phone, role: "attendance_officer" }, e.org); expect(other.status).toBe(409);
    expect((await people(h, e.eid, { personId: host.pid, role: "host" }, e.org)).status).toBe(201); // existing person: same id, same budget
    // Gmail: dots and googlemail.com are the same inbox
    const g = await appointVerified(h, e, { name: "Gita Rao", email: "g.i.t.a@gmail.com", phone: "9000000001" }, "attendance_officer");
    expect((await h.call("POST", `/api/events/${e.eid}/people/${g.pid}/remove`, { role: "attendance_officer", reason: "left" }, e.org)).status).toBeLessThan(300);
    for (const mail of ["gita@gmail.com", "gi.ta+x@googlemail.com"]) expect((await people(h, e.eid, { name: "Gita Rao", email: mail, phone: "9000000001", role: "attendance_officer" }, e.org)).status, mail).toBe(409);
    expect((await h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: "A-102", name: "Someone New", email: "someone.new@example.com", phone: "9000000002" }, e.org)).status).toBe(201); // a different inbox is fine
  });
  test("a second holder with the same inbox in a later request is refused; after 24 hours it is allowed", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 }); const add = (flat: string) => h.call("POST", `/api/events/${e.eid}/holders`, { flatNo: flat, name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "9812345678" }, e.org);
    expect((await add("A-101")).status).toBeLessThan(300); expect((await add("A-102")).status).toBe(409);
    advance(h, 25 * 3600_000); expect((await add("A-102")).status).toBeLessThan(300);
  });
});

// ---------------------------------------------------------------------------------------------- FIX4 (0.3.13)
const NAMES = ["Lakshmi Iyer", "Ed", "Neha Gupta"];
let eventWithTypedNames: (h: H) => Promise<any>; // set inside the FIX4 describe, reused by the FIX5 one
describe("FIX4 B1-B3: known names typed inside group labels, person labels and reasons are masked on every public path", () => {
  test("maskNamesInText: 2-letter name as a word only, case, NBSP, zero-width, full-width, inside other words; no other text touched", () => {
    const M = (n: string) => maskName(n);
    expect(maskNamesInText("Ed presides over presides", NAMES)).toBe(`${M("Ed")} presides over presides`);
    expect(maskNamesInText("LAKSHMI IYER and lakshmi iyer", NAMES)).toBe(`${M("Lakshmi Iyer")} and ${M("Lakshmi Iyer")}`);
    expect(maskNamesInText("Lakshmi\u00A0Iyer", NAMES)).toBe(M("Lakshmi Iyer"));
    expect(maskNamesInText("Lak\u200Bshmi Iyer", NAMES)).toBe(M("Lakshmi Iyer"));
    expect(maskNamesInText("\uFF2C\uFF41\uFF4B\uFF53\uFF48\uFF4D\uFF49 \uFF29\uFF59\uFF45\uFF52", NAMES)).toBe(M("Lakshmi Iyer"));
    expect(maskNamesInText("xLakshmi Iyerx and Neha Guptas", NAMES)).toContain(M("Lakshmi Iyer")); // inside other words (4+ characters)
    expect(maskNamesInText("Neha Guptas", NAMES)).toBe(M("Neha Gupta") + "s");
    // round 4: invisible characters are allowed between any two characters and between words, never deleted so that words glue together
    const AK = ["Anand Kumar Verma"], MK = ["Mohanakrishnan"];
    for (const v of ["Anand\u200BKumar Verma", "Anand\u200B Kumar\u2060Verma", "An\u00ADand Kumar Ver\u00ADma", "Anand\uFEFFKumar\u200DVerma", "Anand-Kumar-Verma", "anand_kumar_verma", "Anand.Kumar.Verma", "Anand \u200C\u200B Kumar  Verma"]) expect(maskNamesInText("Chair: " + v + " presides", AK), v).toBe(`Chair: ${M("Anand Kumar Verma")} presides`);
    expect(maskNamesInText("ZZZZZZZZZZZZZZZZZZZZMohanakrishnanZZZZ", MK)).not.toContain("Mohanakrishnan"); // a name inside a long no-space string
    expect(JSON.stringify(maskKnownNames({ note: "ZZZZZZZZZZZZZZZZZZZZMohanakrishnanZZZZ", hash: "a".repeat(64), sig: "Qb1-_".repeat(20) }, MK))).not.toContain("Mohanakrishnan");
    expect((maskKnownNames({ hash: "a".repeat(64) }, ["aaaa"]) as any).hash).toBe("a".repeat(64)); // an opaque hash FIELD is left alone
    // not matched, by design (documented): initials and partial forms
    expect(maskNamesInText("Anand K. Verma and Kumar Verma", AK)).toBe(`${M("Anand")} K. Verma and Kumar Verma`); // a part of 5+ letters alone IS hidden; "Verma" and "Kumar" are common family names and stay (stop list)
    expect(maskNamesInText("nothing here, edit and credit", NAMES)).toBe("nothing here, edit and credit"); // "ed" inside words stays
    expect(JSON.stringify(maskKnownNames({ a: ["Ed said", { b: "Neha Gupta" }], hash: "a".repeat(64) }, NAMES))).toContain(M("Neha Gupta"));
  });
  eventWithTypedNames = async (h: H) => {
    const e = await setup(h, { flats: 10 });
    const add = (o: object) => h.call("POST", `/api/events/${e.eid}/officials`, { group: "committee", ...o }, e.org);
    expect((await add({ name: "Lakshmi Iyer", groupLabel: "Chaired by Neha Gupta", designation: "", authority: "", note: "" })).status).toBeLessThan(300);
    expect((await add({ name: "Anand Kumar Verma", groupLabel: "Anand\u200BKumar Verma chairs; An\u00ADand Kumar Ver\u00ADma; Anand-Kumar-Verma", designation: "", authority: "", note: "" })).status).toBeLessThan(300);
    expect((await add({ name: "Mohanakrishnan", groupLabel: "ZZZZZZZZZZZZZZZZZZZZMohanakrishnanZZZZ", designation: "", authority: "", note: "" })).status).toBeLessThan(300);
    expect((await add({ name: "Ed", groupLabel: "Ed presides, LAKSHMI IYER seconds, Lakshmi\u00A0Iyer, Lak\u200Bshmi Iyer, \uFF2C\uFF41\uFF4B\uFF53\uFF48\uFF4D\uFF49 \uFF29\uFF59\uFF45\uFF52, xLakshmi Iyerx", designation: "", authority: "", note: "" })).status).toBeLessThan(300);
    const host = await h.call("POST", `/api/events/${e.eid}/people`, { name: HOSTP.name, email: HOSTP.email, phone: HOSTP.phone, role: "host", label: "Neha Gupta (treasurer)" }, e.org); expect(host.status).toBe(201);
    expect((await h.call("POST", `/api/events/${e.eid}/people/${host.body.personId}/remove`, { role: "host", reason: "Neha Gupta moved away; Ed agreed" }, e.org)).status).toBeLessThan(300);
    const off = await appointVerified(h, e, OFFP, "attendance_officer");
    expect((await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)).status).toBe(200);
    expect((await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org)).status).toBe(200);
    for (let i = 0; i < 3; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner A-" + (101 + i), mode: "physical", method: "visual" }, off.token);
    expect((await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org)).status).toBe(200);
    for (let i = 0; i < 3; i++) { const flat = `A-${101 + i}`; const c = await h.call("POST", `/api/events/${e.eid}/passcodes/voter`, { flatNo: flat }, off.token); const l = await h.call("POST", "/api/vote/login", { eventId: e.eid, flatNo: flat, code: c.body.code, turnstile: "test-ok" }); expect((await h.call("POST", "/api/vote/cast", { pointId: e.pointId, choices: ["yes"] }, l.body.token)).status).toBe(201); }
    expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBe(200);
    const er = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { flatNo: "A-101", reason: "Lakshmi Iyer asked; An\u00ADand Kumar Ver\u00ADma too" }, e.org); expect(er.status).toBe(200);
    expect(er.body.note).toContain("The reason you typed is published in the public record."); // the answer warns, as the confirm box does
    return Object.assign(e, { hostPid: host.body.personId as string });
  }
  const FULL = ["Anand\u200BKumar", "Ver\u00ADma", "Anand-Kumar-Verma", "Mohanakrishnan", "Lakshmi Iyer", "LAKSHMI IYER", "Lakshmi\u00A0Iyer", "Lak\u200Bshmi Iyer", "\uFF2C\uFF41\uFF4B", "Neha Gupta", "xLakshmi Iyerx"];
  test("every anonymous public path shows no full known name in labels, group labels or reasons; the sealed original and the log keep them and still verify", async () => {
    const h = await H.make(); const e = await eventWithTypedNames(h); const pk = (await h.call("GET", "/api/pubkey")).body.publicKey;
    const paths = [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/events/${e.eid}/template`, `/api/r/${e.eid}`, `/api/r/${e.eid}/data`];
    for (const p of paths) { const r = await h.call("GET", p); expect(r.status, p).toBe(200); for (const n of FULL) expect(r.text, p + " " + n).not.toContain(n); expect(r.text, p).not.toMatch(/Ed presides/); }
    const model = (await h.call("GET", `/api/events/${e.eid}`)).body.model; const labels = model.officials.map((o: any) => o.groupLabel as string);
    expect(labels[0]).toBe(`Chaired by ${maskName("Neha Gupta")}`); expect(labels.find((x: string) => x.includes("chairs"))).toContain(`${maskName("Anand Kumar Verma")} chairs`); const edL = labels.find((x: string) => x.includes("presides"))!; expect(edL).toContain(`${maskName("Ed")} presides`); // "presides" is not damaged
    const pdf = await h.call("GET", `/api/r/${e.eid}/pdf`); expect(pdf.status).toBe(200);
    for (const n of ["Lakshmi Iyer", "Neha Gupta", "Mohanakrishnan", "Anand-Kumar-Verma"]) expect(pdf.text, "pdf " + n).not.toContain(n);
    const orig = await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org);
    expect(orig.text).toContain("Chaired by Neha Gupta"); expect(orig.text).toContain("Neha Gupta moved away; Ed agreed"); // the sealed original keeps every typed word
    expect(await verifyReportHtml(orig.text, { publicKey: pk })).toMatchObject({ ok: true, seal: true, chain: true, model: true });
    expect((h.raw.query("SELECT COUNT(*) c FROM log_entries WHERE entry_json LIKE ?").get("%Lakshmi Iyer asked; An\u00ADand%") as any).c).toBeGreaterThan(0); // stored chain unchanged
  });
  test("B5: the model's own mask is exact: a raw name that already contains six stars is still masked from the raw name", () => {
    const m = { officials: [{ id: "of_1", name: "Raj****** Aga******", designation: "", authority: "", note: "" }] };
    expect((maskOfficialNamesInModel(m, new Map([["of_1", "Abc******def"]])) as any).officials[0].name).toBe(maskName("Abc******def"));
  });
});

describe("FIX4 B4: the scan helper ignores random tokens in one place, and still fails on a real phone number or email", () => {
  test("opaque tokens are blanked, a 10-digit number and an email in the same page still fail the scan", () => {
    const noise = `<td>9193907226845854…</td> "sig":"${"A1b2".repeat(21)}Ab" head ${"9".repeat(64)} ${'"hash":"' + "7".repeat(64) + '"'}`;
    expect(stripOpaqueForTest(noise).replace(/\s+/g, " ")).not.toMatch(/\d{10}/);
    expect(scanForTest(noise)).toEqual([]);
    expect(scanForTest(noise + " call 9876543210 now").map((f) => f.kind)).toContain("phone");
    expect(scanForTest(noise + " write to someone.real@example.com").map((f) => f.kind)).toContain("email");
  });
});

describe("FIX5 Major C: names typed in labels and reasons stay hidden after the person is erased and after a shred", () => {
  const ALL = (eid: string) => [`/api/events/${eid}`, `/api/events/${eid}/log`, `/api/events/${eid}/template`, `/api/r/${eid}`, `/api/r/${eid}/data`, `/api/r/${eid}/pdf`, `/api/r/${eid}/check`];
  const SECRETS = ["Neha Gupta", "NEHA GUPTA", "Lakshmi Iyer"];
  async function allHidden(h: H, eid: string, what: string) {
    for (const p of ALL(eid)) { const r = await h.call("GET", p); expect(r.status, what + " " + p).toBe(200); for (const n of SECRETS) expect(r.text, what + " " + p + " " + n).not.toContain(n); }
  }
  test("before and after erasing the person, and after crypto-shred, no anonymous path shows the name", async () => {
    const h = await H.make(); const e = await eventWithTypedNames(h) as any; const pk = (await h.call("GET", "/api/pubkey")).body.publicKey;
    await allHidden(h, e.eid, "before");
    const er = await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: e.hostPid, reason: "Neha Gupta asked to be erased" }, e.org); expect(er.status).toBe(200);
    await allHidden(h, e.eid, "after person erase");
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org)).status).toBe(200);
    await allHidden(h, e.eid, "after shred");
    // the stored log and the sealed original keep the typed text as typed, and the original still verifies
    const orig = await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org); expect(orig.status).toBe(200);
    expect(orig.text).toContain("Chaired by Neha Gupta"); expect(await verifyReportHtml(orig.text, { publicKey: pk })).toMatchObject({ ok: true, seal: true, chain: true, model: true });
    expect((h.raw.query("SELECT COUNT(*) c FROM log_entries WHERE entry_json LIKE ?").get("%Neha Gupta asked to be erased%") as any).c).toBeGreaterThan(0);
    const snap = h.raw.query("SELECT v FROM kv_state WHERE k=?").get(`pubsnap:${e.eid}`) as any; expect(snap.v).not.toContain("Neha Gupta"); // the snapshot holds masked text only
  });
  test("an event erased before the snapshot existed fails closed: typed label and reason fields are replaced, never shown", async () => {
    const h = await H.make(); const e = await eventWithTypedNames(h) as any;
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org)).status).toBe(200);
    h.raw.query("DELETE FROM kv_state WHERE k=? OR k LIKE ?").run(`pubsnap:${e.eid}`, `nameidx:${e.eid}:%`); // as if the erasure happened with an older build (no snapshot, no index)
    for (const p of [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/r/${e.eid}`, `/api/r/${e.eid}/data`]) { const r = await h.call("GET", p); for (const n of SECRETS) expect(r.text, p + " " + n).not.toContain(n); expect(r.text, p).toContain("[hidden after an erasure]"); }
  });
  test("the check answer hides a person's name in any letter case", async () => {
    const h = await H.make(); const e = await eventWithTypedNames(h) as any;
    expect((await h.call("GET", `/api/r/${e.eid}/check`)).text.toLowerCase()).not.toContain("neha gupta");
  });
});

describe("FIX5 minors: the scan helper keeps seeing real numbers", () => {
  test("a 14-digit run with a phone number, and a phone number inside an embedded data string, are still flagged", () => {
    expect(scanForTest("call 98765432109876 now").length).toBeGreaterThan(0);
    expect(scanForTest('<script type="application/json" id="aoa-data">{"note":"ring 9876543210 please","hash":"' + "ab".repeat(32) + '"}</script>').map((f) => f.kind)).toContain("phone");
  });
});

// ---------------------------------------------------------------------------------------------- FIX6 (0.3.15)
describe("FIX6: the robust fold and the hashed name index", () => {
  const M = (n: string) => maskName(n);
  test("every listed hiding trick, joined words and reversed order are masked in the ORIGINAL text", () => {
    const N = ["Meera Krishnan"];
    const variants = ["Meera\u034FKrishnan", "Mee\u0000ra Krishnan", "Meera\u3164Krishnan", "Meera\u00B7Krishnan", "Meera Krish\u1E45an", "MeeraKrishnan", "Krishnan Meera", "KrishnanMeera", "MEERA-krishnan", "Meera_Krishnan", "Meera.Krishnan", "\uFF2Deera Krishnan", "Mee\u00ADra\u200B Krishnan", "Meera\u2060 \uFEFFKrishnan"];
    for (const v of variants) expect(maskNamesInText("x " + v + " y", N), JSON.stringify(v)).toBe("x " + M("Meera Krishnan") + " y");
    expect(maskNamesInText("Ed presides, edit, credit", ["Ed"])).toBe(`${M("Ed")} presides, edit, credit`);
  });
  test("a name typed AFTER its owner was erased (and after a shred) is hidden by the index: full, joined, reversed, a part, with tricks", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const host = await h.call("POST", `/api/events/${e.eid}/people`, { name: "Meera Krishnan", email: "meera.krishnan@example.com", phone: "9812345678", role: "host" }, e.org); expect(host.status).toBe(201);
    expect((await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: host.body.personId, reason: "asked" }, e.org)).status).toBe(200);
    const idx = h.raw.query("SELECT k, v FROM kv_state WHERE k LIKE ?").all(`nameidx:${e.eid}:%`) as any[]; expect(idx.length).toBeGreaterThan(3);
    expect(JSON.stringify(idx)).not.toMatch(/meera|krishnan/i); // one-way fingerprints and masked forms only
    const typed = ["Meera Krishnan", "MeeraKrishnan", "Krishnan Meera", "Meera\u034FKrishnan", "Meera\u00B7Krish\u1E45an", "Krishnan"];
    for (let i = 0; i < typed.length; i++) expect((await h.call("POST", `/api/events/${e.eid}/officials`, { group: "committee", groupLabel: "Chair " + typed[i], name: "Official Number" + "ABCDEFG"[i] + " Person" }, e.org)).status).toBeLessThan(300);
    expect((await h.call("POST", `/api/events/${e.eid}/crypto-shred`, {}, e.org)).status).toBe(200);
    const r = await h.call("GET", `/api/events/${e.eid}`); const labels = r.body.model.officials.map((o: any) => o.groupLabel as string);
    for (let i = 0; i < typed.length; i++) expect(labels[i], typed[i]).toBe("Chair " + (i === 5 ? M("Krishnan") : M("Meera Krishnan"))); // masked text appears, not just "name absent"
    for (const p of [`/api/events/${e.eid}/log`, `/api/r/${e.eid}/data`, `/api/r/${e.eid}`]) { const t = (await h.call("GET", p)).text; expect(t, p).not.toMatch(/Meera|Krishnan|Krish.an/); expect(t, p).toContain(M("Meera Krishnan")); }
  });
  test("fail closed: a contact that cannot be read makes every public path fail instead of showing text unmasked", async () => {
    const h = await H.make(); const e = await setup(h, { flats: 3 });
    const host = await h.call("POST", `/api/events/${e.eid}/people`, { name: "Neha Gupta", email: HOSTP.email, phone: HOSTP.phone, role: "host", label: "Neha Gupta (treasurer)" }, e.org); expect(host.status).toBe(201);
    h.raw.exec("DROP TRIGGER private_contacts_no_update"); // test only: simulate a damaged stored contact
    h.raw.query("UPDATE private_contacts SET ct=? WHERE person_id=?").run("not-a-valid-ciphertext", host.body.personId);
    for (const p of [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/events/${e.eid}/template`, `/api/r/${e.eid}`, `/api/r/${e.eid}/data`]) { const r = await h.call("GET", p); expect(r.status, p).toBeGreaterThanOrEqual(500); expect(r.text, p).not.toContain("Neha Gupta"); }
  });
  test("the public check hides a person's name in any letter case (maskProblems)", () => {
    expect(maskProblems(["entry for NEHA GUPTA does not fit", "neha-gupta changed it"], ["Neha Gupta"]).join(" ")).not.toMatch(/neha/i);
  });
  test("the public page says plainly that this copy cannot be checked in the page, and the verify button is hidden", async () => {
    const h = await H.make(); const e = await closedWithFreeText(h); const page = (await h.call("GET", `/api/r/${e.eid}`)).text;
    expect(page).toContain('data-testid="public-copy-check"'); expect(page).toMatch(/id="vbtn" type="button" hidden/); expect(page).not.toContain("Not checked yet.");
  });
  test("the scan helper blanks only exact random shapes: a phone in a hash field or a wrong-length value is still seen", () => {
    const ok = '{"hash":"' + "ab".repeat(32) + '","sig":"' + "A".repeat(86) + '"}'; expect(scanForTest(ok)).toEqual([]);
    expect(scanForTest('{"hash":"9876543210"}').map((f) => f.kind)).toContain("phone");
    expect(scanForTest('{"sig":"call 9876543210"}').map((f) => f.kind)).toContain("phone");
    expect(scanForTest("ref 12345678901234abcdef 9876543210").map((f) => f.kind)).toContain("phone");
  });
});

// ---------------------------------------------------------------------------------------------- FIX7 (0.3.16)
describe("FIX7: C1 every free-text string, M1 name parts live, the legacy path", () => {
  const FULLNAME = "Meera Kumari Krishnan Iyer";
  const TRICKS = ["Meera Krishnan", "Meera\u200BKrishnan", "Meera\u034FKrishnan", "Meer\u00ADa Kumari", "Meera\u00B7Krishnan", "Iyer Krishnan Kumari Meera", "MeeraKumariKrishnanIyer", "Meera1Krishnan", "M\u0435era Krishnan", "Krishnan", "Meera"];
  /** a person is added, ERASED, and only then are points typed with the name; the event is then run to the end */
  async function typedAfterErase(h: H, erase = true) {
    const e = await setup(h, { flats: 6 });
    const host = await h.call("POST", `/api/events/${e.eid}/people`, { name: FULLNAME, email: "meera.krishnan@example.com", phone: "9812345678", role: "host", label: "Meera Krishnan (treasurer)" }, e.org); expect(host.status).toBe(201);
    if (erase) expect((await h.call("POST", `/api/events/${e.eid}/privacy/erase`, { personId: host.body.personId, reason: "asked" }, e.org)).status).toBe(200);
    for (let i = 0; i < TRICKS.length; i++) expect((await h.call("POST", `/api/events/${e.eid}/points`, { kind: "discussion", title: "Election of " + TRICKS[i] + " as Treasurer", body: "Proposed by " + TRICKS[i] + " for the year" }, e.org)).status, TRICKS[i]).toBeLessThan(300);
    const off = await appointVerified(h, e, OFFP, "attendance_officer");
    expect((await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)).status).toBe(200);
    expect((await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org)).status).toBe(200);
    for (let i = 0; i < 3; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner A-" + (101 + i), mode: "physical", method: "visual" }, off.token);
    expect((await h.call("POST", `/api/events/${e.eid}/close`, {}, e.org)).status).toBe(200);
    return e;
  }
  const LEAKS = /Meera|Krishnan|Kumari|Iyer|Meer.a Kumari/;
  test("C1: after the erasure, titles and bodies typed with the name (and every trick) are hidden on every public path, PDF included, and the masked text appears", async () => {
    const h = await H.make(); const e = await typedAfterErase(h);
    for (const p of [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/events/${e.eid}/template`, `/api/r/${e.eid}`, `/api/r/${e.eid}/data`, `/api/r/${e.eid}/pdf`]) {
      const r = await h.call("GET", p); expect(r.status, p).toBe(200); expect(r.text, p).not.toMatch(LEAKS); expect(r.text, p).toMatch(/Mee\*{6}|Kri\*{6}|Iye\*{6}|Kum\*{6}/);
    }
    const titles = (await h.call("GET", `/api/events/${e.eid}`)).body.model.points.map((x: any) => x.title as string);
    expect(titles.some((t: string) => t.startsWith("Election of ") && t.endsWith(" as Treasurer") && !LEAKS.test(t))).toBe(true);
    expect((await h.call("GET", `/api/events/${e.eid}/report/original`, undefined, e.org)).text).toContain("Election of Meera Krishnan as Treasurer"); // the sealed original keeps what was typed
  });
  test("M1: a person who is NOT erased: parts alone, any order and joined forms are hidden in titles, bodies and labels; an ordinary word is not", async () => {
    const h = await H.make(); const e = await typedAfterErase(h, false);
    for (const p of [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/r/${e.eid}`, `/api/r/${e.eid}/data`, `/api/r/${e.eid}/pdf`]) { const r = await h.call("GET", p); expect(r.text, p).not.toMatch(LEAKS); }
    const t = (await h.call("GET", `/api/events/${e.eid}`)).body.model; expect(JSON.stringify(t)).toContain("Annual General Meeting 2026"); // words that are not part of a name stay
    const { maskNamesInText } = await import("../src/public-mask");
    expect(maskNamesInText("Green Park Apartments, the Park", ["Mohan Park"])).toBe("Green Park Apartments, the Park"); // "Park" is a stop word: not hidden on its own
    expect(maskNamesInText("Mohan Park", ["Mohan Park"])).toBe(maskName("Mohan Park"));
  });
  test("legacy: an erased event with no snapshot and no index replaces typed titles and bodies too, never shows them", async () => {
    const h = await H.make(); const e = await typedAfterErase(h);
    h.raw.query("DELETE FROM kv_state WHERE k LIKE ? OR k=?").run(`nameidx:${e.eid}:%`, `pubsnap:${e.eid}`);
    for (const p of [`/api/events/${e.eid}`, `/api/events/${e.eid}/log`, `/api/r/${e.eid}`]) { const r = await h.call("GET", p); expect(r.text, p).not.toMatch(LEAKS); expect(r.text, p).toContain("[hidden after an erasure]"); }
  });
  test("an id-shaped field is left alone, a name that is hex letters (Dead) does not corrupt it", async () => {
    const { maskKnownNames } = await import("../src/public-mask");
    expect((maskKnownNames({ hash: "0123dead4567beef0123dead4567beef", note: "Dead Beef spoke" }, ["Dead Beef"]) as any).hash).toBe("0123dead4567beef0123dead4567beef");
    expect((maskKnownNames({ id: "Dead", note: "x" }, ["Dead"]) as any).id).not.toBe("Dead");
  });
  test("the public check: with a damaged stored log it reports problems, and none of them shows a name", async () => {
    const h = await H.make(); const e = await typedAfterErase(h, false);
    h.raw.exec("DROP TRIGGER IF EXISTS log_entries_no_update"); h.raw.query("UPDATE log_entries SET hash=? WHERE event_id=? AND seq=3").run("0".repeat(64), e.eid);
    const r = await h.call("GET", `/api/r/${e.eid}/check`); expect(r.status).toBe(200); expect(r.body.ok).toBe(false); expect(r.body.problems.length).toBeGreaterThan(0); expect(r.text).not.toMatch(LEAKS);
  });
});
