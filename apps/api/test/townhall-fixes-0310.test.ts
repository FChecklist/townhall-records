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
import { H, HOSTP, appointVerified, newEvent, setup } from "./harness";
import { build } from "./states";
import { MASKED_FREE_TEXT } from "../src/public-mask";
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
    for (const [r, what] of [[p, "person"], [f, "flat"], [s, "event"]] as const) {
      expect(r.body.note).toContain(`Erasing destroys the key to the private details held for this ${what}, so the app can no longer read them.`);
      expect(r.body.note).toContain("Ask the Grievance Officer for the exact list.");
      expect(r.body.note).not.toContain("masked names"); expect(r.body.note).not.toContain("It does not remove:");
      expect(r.body.note.length).toBeLessThan(420); // short
    }
  });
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
