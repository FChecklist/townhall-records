// Project TOWN (Townhall Records) v0.3.9, change TOWN-20261214-FINAL. Tests for the final fixes: erasure disclosure, weighted secret ballots,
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
    for (const part of ["flat numbers stay in the public record", "people.flat_no", "subject_ref", "last four digits of the phone", "RRN", "/api/pay/link/:token/*", "platform key", "docLast4", "attendance_evidence", "monitor_hash", "ip_idx", "masked email and masked phone", "ARE cleared"]) expect(r.body.note).toContain(part);
    expect(r.body.note).not.toContain("masked name, the last four digits of the card"); expect(r.body.note).not.toContain("any route with no event id");
    expect(r.body.note).not.toContain("opened by anyone"); expect(r.body.note).not.toContain("read by anyone");
  });
  test("the privacy page, the Hindi file and the handler carry no 'can no longer be opened by anyone'", () => {
    for (const f of ["public/assets/privacy.js", "public/assets/ui-hi.json", "src/handler.ts"]) expect(readFileSync(join(import.meta.dir, "..", f), "utf8")).not.toContain("can no longer be opened by anyone");
    const hi = JSON.parse(readFileSync(join(import.meta.dir, "..", "public/assets/ui-hi.json"), "utf8"));
    const k = Object.keys(hi).find((x) => x.startsWith("What stays after an erasure"))!; expect(k).toBeTruthy(); expect(hi[k].length).toBeGreaterThan(50);
    expect(readFileSync(join(import.meta.dir, "..", "public/assets/privacy.js"), "utf8")).toContain(k);
  });
});

describe("A2: weighted secret ballots", () => {
  const attempt = async (pack: string, weights: number[]) => {
    const h = await H.make({ SECRET_MIN_ROLL: "5" }); const e = await setup(h, { flats: weights.length, secret: true, pack }); const off = await appointVerified(h, e, OFFP, "attendance_officer");
    expect((await h.call("PUT", `/api/events/${e.eid}/roll`, { flats: weights.map((w, i) => ({ flatNo: `A-${101 + i}`, weight: w, eligible: true })) }, e.org)).status).toBe(200);
    await h.call("POST", `/api/events/${e.eid}/agenda/publish`, {}, e.org); await h.call("POST", `/api/events/${e.eid}/start`, {}, e.org);
    for (let i = 0; i < weights.length; i++) await h.call("POST", `/api/events/${e.eid}/attendance`, { flatNo: `A-${101 + i}`, attendeeName: "Owner " + i, mode: "physical", method: "visual" }, off.token);
    const open = await h.call("POST", `/api/events/${e.eid}/points/${e.pointId}/open`, { minutes: 20 }, e.org);
    return { h, e, open };
  };
  test("weightage on and more than one distinct weight: 409 secret_weighted (handler.ts, the secret_weighted check in the point-open route)", async () => {
    const r = await attempt("in-up-aoa", [1, 2, 1, 3, 1, 1]); expect(r.open.status).toBe(409); expect(r.open.body.error).toBe("secret_weighted");
  });
  test("weightage on and one distinct weight: opens", async () => { expect((await attempt("in-up-aoa", [2, 2, 2, 2, 2, 2])).open.status).toBe(200); });
  test("weightage off (one flat, one vote): the point opens and the public log's vote entries carry no weight", async () => {
    const r = await attempt("in-mh-coop-society", [1, 2, 1, 3, 1, 1]); expect(r.open.status).toBe(200);
    const log = await r.h.call("GET", `/api/events/${r.e.eid}/log`); expect(log.status).toBe(200);
    const raw = log.body.entries ?? log.body.log ?? log.body; const entries = (Array.isArray(raw) ? raw : []) as any[];
    for (const x of entries.filter((y) => y?.entry?.type === "vote_recorded")) expect(JSON.stringify(x.entry.payload)).not.toContain("weight");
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
