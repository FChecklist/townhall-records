// B1 (owner decision, 2 Nov 2026): after the notice went out, a change of title or place is mailed to the flat holders who have an e-mail on the list, with the old and the new words.
// Real handler and migrations on SQLite; the mails land in the local outbox stub (nothing leaves the machine). A mail problem never undoes the change.
import { describe, expect, test } from "bun:test";
import { H, HOSTP, appointVerified, newEvent } from "./harness";
import { excelLikePdf, sheet } from "../../../packages/engine/test/pdfmaker";

const ok = async (p: Promise<any>) => { const r = await p; if (r.status >= 300) throw new Error(JSON.stringify(r.body)); return r; };
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const SUBJECT = "Meeting details changed%";
const sent = (h: H) => h.raw.query("SELECT to_addr, subject, body FROM mail_outbox WHERE subject LIKE ? ORDER BY id").all(SUBJECT) as Array<{ to_addr: string; subject: string; body: string }>;

/** An event with a flat list whose holders have e-mails (owner1..owner4, owner4 shares owner3's address), one point, paid; the notice is NOT published yet. */
async function world() {
  const h = await H.make(); const e = await newEvent(h, { eventType: "agm" });
  const rows = [["A-101", "Owner Number1 Kumar", "1", "Yes", "9876543211", "owner1@example.com"], ["A-102", "Owner Number2 Kumar", "1", "Yes", "9876543212", "owner2@example.com"],
    ["A-103", "Owner Number3 Kumar", "1", "Yes", "9876543213", "owner3@example.com"], ["A-104", "Owner Number4 Kumar", "1", "Yes", "9876543214", "Owner3@Example.org"], ["A-105", "Owner Number5 Kumar", "1", "Yes", "9876543215", ""]];
  const pdf = b64(await excelLikePdf([sheet(rows)])); const pv = await ok(h.call("POST", `/api/events/${e.eid}/roll/import`, { pdfBase64: pdf }, e.org)); expect(pv.body.ok).toBe(true);
  await ok(h.call("POST", `/api/events/${e.eid}/roll/import`, { pdfBase64: pdf, confirm: pv.body.confirmCode }, e.org));
  await ok(h.call("POST", `/api/events/${e.eid}/points`, { kind: "resolution", title: "Approve the accounts", secret: false, majorityClass: "simple" }, e.org));
  const pay = await ok(h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)); await ok(h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pay.body.paymentId }, e.org));
  return { h, e };
}
const basics = (h: H, eid: string, body: unknown, token: string) => h.call("PUT", `/api/events/${eid}/basics`, body, token);
const model = async (h: H, eid: string) => (await h.call("GET", `/api/events/${eid}`)).body.model;

describe("meeting details changed: mail to the members", () => {
  test("before the notice nobody is mailed; after it, a place change reaches every holder with an e-mail once, with the old and the new words and the reason", async () => {
    const { h, e } = await world();
    const early = await ok(basics(h, e.eid, { venue: "Community hall" }, e.org)); expect(early.body.mailed).toBe(0); expect(sent(h).length).toBe(0); // nobody has been told anything yet
    await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const r = await ok(basics(h, e.eid, { venue: "Garden lawn", reason: "The hall roof is being repaired" }, e.org));
    expect(r.body).toEqual({ ok: true, title: "Annual General Meeting 2026", venue: "Garden lawn", mailed: 3, mailFailed: 0 }); // owner3 and owner4 share one address: one mail; A-105 has none
    const mails = sent(h); expect(mails.map((x) => x.to_addr.toLowerCase()).sort()).toEqual(["owner1@example.com", "owner2@example.com", "owner3@example.com"]);
    for (const m of mails) {
      expect(m.subject).toBe("Meeting details changed: Annual General Meeting 2026");
      expect(m.body).toContain('Place: was "Community hall", now "Garden lawn"'); expect(m.body).not.toContain("Title:"); expect(m.body).toContain("Reason: The hall roof is being repaired"); expect(m.body).toContain(`/e/${e.eid}`);
      expect(m.body).toContain("Green Park Apartments");
    }
    expect((await model(h, e.eid)).venue).toBe("Garden lawn"); // and the change itself is in the record as before
  });
  test("a title change says Title, both together say both; changing nothing mails nobody", async () => {
    const { h, e } = await world(); await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const same = await ok(basics(h, e.eid, { title: "Annual General Meeting 2026", venue: "Clubhouse" }, e.org)); expect(same.body.mailed).toBe(0); expect(sent(h).length).toBe(0);
    const t = await ok(basics(h, e.eid, { title: "Annual General Meeting 2026 (adjourned)" }, e.org)); expect(t.body.mailed).toBe(3);
    const first = sent(h)[0]!; expect(first.subject).toBe("Meeting details changed: Annual General Meeting 2026 (adjourned)"); expect(first.body).toContain('Title: was "Annual General Meeting 2026", now "Annual General Meeting 2026 (adjourned)"'); expect(first.body).not.toContain("Place:");
    h.now += 2 * 3600_000; // the member notice is sent at most once an hour per event
    const both = await ok(basics(h, e.eid, { title: "AGM 2026", venue: "Hall B" }, e.org)); expect(both.body.mailed).toBe(3);
    const last = sent(h).at(-1)!; expect(last.body).toContain('Title: was "Annual General Meeting 2026 (adjourned)", now "AGM 2026"'); expect(last.body).toContain('Place: was "Clubhouse", now "Hall B"');
  });
  test("only holders are mailed, never the team; a Host who also edits the details can trigger it", async () => {
    const { h, e } = await world(); const host = await appointVerified(h, e, HOSTP, "host"); await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const r = await ok(basics(h, e.eid, { venue: "Hall B" }, host.token)); expect(r.body.mailed).toBe(3);
    expect(sent(h).some((x) => x.to_addr === HOSTP.email)).toBe(false);
  });
  test("over the daily mail limit the change is still saved; the mails that could not go are counted", async () => {
    const { h, e } = await world(); await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const used = (h.raw.query("SELECT COALESCE(SUM(n),0) n FROM mail_counter WHERE provider='outbox'").get() as any).n as number; h.env.MAIL_OWNER_RESERVE = "0"; h.env.MAIL_CREATE_POOL = "0"; h.env.MAIL_DAILY_LIMIT = String(used + 2); // the mails of the general pool only (creation and owner mail have their own pools)
    const r = await ok(basics(h, e.eid, { venue: "Hall C" }, e.org)); expect(r.body.mailed).toBe(2); expect(r.body.mailFailed).toBe(1);
    expect(sent(h).length).toBe(2); expect((await model(h, e.eid)).venue).toBe("Hall C");
  });
  test("a flat list without any e-mail mails nobody and reports zero (the Organizer is told on the screen to tell people)", async () => {
    const h = await H.make(); const e = await newEvent(h, { eventType: "agm" });
    await ok(h.call("PUT", `/api/events/${e.eid}/roll`, { flats: [{ flatNo: "A-101", weight: 1, eligible: true }, { flatNo: "A-102", weight: 1, eligible: true }] }, e.org));
    await ok(h.call("POST", `/api/events/${e.eid}/points`, { kind: "resolution", title: "Approve the accounts", secret: false, majorityClass: "simple" }, e.org));
    const pay = await ok(h.call("POST", `/api/events/${e.eid}/pay`, {}, e.org)); await ok(h.call("POST", "/api/pay/test-confirm", { eventId: e.eid, paymentId: pay.body.paymentId }, e.org));
    await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const r = await ok(basics(h, e.eid, { venue: "Hall D" }, e.org)); expect(r.body.mailed).toBe(0); expect(r.body.mailFailed).toBe(0); expect(sent(h).length).toBe(0);
  });
});

describe("0.3.9: member notices have their own pool and go out once an hour", () => {
  const codeMails = (h: H) => (h.raw.query("SELECT COUNT(*) c FROM mail_outbox WHERE subject LIKE 'Your %code'").get() as any).c as number;
  test("with the notice pool used up the Organizer's sign-in codes still work, and nothing is taken from the staff pool", async () => {
    const { h, e } = await world(); h.env.MAIL_DAILY_LIMIT = "40"; await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    h.raw.exec(`INSERT INTO mail_counter(day,provider,n) VALUES('${new Date(h.now).toISOString().slice(0, 10)}','outbox:notice',10) ON CONFLICT(day,provider) DO UPDATE SET n=10`);
    const staffBefore = (h.raw.query("SELECT COALESCE(n,0) n FROM mail_counter WHERE provider='outbox'").get() as any)?.n ?? 0;
    const r = await ok(basics(h, e.eid, { venue: "Garden lawn" }, e.org)); expect(r.body.mailed).toBe(0); expect(r.body.mailFailed).toBe(3);
    expect((h.raw.query("SELECT COALESCE(n,0) n FROM mail_counter WHERE provider='outbox'").get() as any)?.n ?? 0).toBe(staffBefore);
    const c0 = codeMails(h); await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "5.5.5.5"); expect(codeMails(h)).toBe(c0 + 1);
  });
  test("a second edit inside the hour sends no second notice; an edit an hour later does", async () => {
    const { h, e } = await world(); await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org));
    const a = await ok(basics(h, e.eid, { venue: "Garden lawn" }, e.org)); expect(a.body.mailed).toBe(3);
    const b = await ok(basics(h, e.eid, { venue: "Terrace" }, e.org)); expect(b.body.coalesced).toBe(true); expect(b.body.note).toContain("no second mail"); expect(sent(h).length).toBe(3);
    h.now += 2 * 3600_000; const c2 = await ok(basics(h, e.eid, { venue: "Hall B" }, e.org)); expect(c2.body.mailed).toBe(3); expect(sent(h).length).toBe(6);
  });
  test("in production the mails go out after the answer (queued) and each member is mailed once", async () => {
    const { h, e } = await world(); await ok(h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org)); const { handle } = await import("../src/handler"); const pending: Promise<unknown>[] = [];
    const login = (await h.call("POST", "/api/auth/request", { eventId: e.eid, personId: e.pid, email: "rajat.agarwal@example.com" }, undefined, "6.6.6.6")); void login;
    const res = await handle(new Request(`http://localhost/api/events/${e.eid}/basics`, { method: "PUT", headers: { "content-type": "application/json", "x-device-id": "device-test-00000001", authorization: "Bearer " + e.org }, body: JSON.stringify({ venue: "Garden lawn" }) }), h.env, h.now, { waitUntil: (p) => { pending.push(p); } });
    const body: any = await res.json(); expect(body.queued).toBe(true); expect(sent(h).length).toBe(0); await Promise.all(pending); expect(sent(h).length).toBe(3);
  });
});
