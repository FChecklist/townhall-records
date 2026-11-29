import { describe, expect, test } from "bun:test";
import {
  MemoryStore, buildRow, computeRowHash, createRequest, decline, fingerprintDocument, report, sha256, sign,
  verifyChain, verifyRequest, type OutgoingMessage,
} from "../src/index";

const T0 = Date.UTC(2026, 0, 1);
const DOC = "Minutes of the town hall, version 1";
const FP = fingerprintDocument(DOC);
const PEOPLE = ["ann@example.org", "bob@example.org", "cy@example.org"];

async function setup(opts: { threshold?: number; maxAttempts?: number; ttlMs?: number } = {}) {
  const store = new MemoryStore();
  const { request, messages } = await createRequest({
    store, title: "Town hall result", docFingerprint: FP, signers: PEOPLE,
    threshold: opts.threshold ?? 2, baseUrl: "https://example.org/sign", now: T0,
    maxAttempts: opts.maxAttempts, ttlMs: opts.ttlMs,
  });
  const by = (who: string) => {
    const m = messages.find((x) => x.to === who) as OutgoingMessage;
    return { token: new URL(m.link).searchParams.get("t")!, code: m.code, person: who, msg: m };
  };
  return { store, request, messages, by };
}
const go = (store: MemoryStore, p: { token: string; code: string; person: string }, extra: object = {}) =>
  sign({ store, ...p, currentFingerprint: FP, now: T0 + 1000, ...extra });

describe("request and message", () => {
  test("returns one message per signer and sends nothing itself", async () => {
    const { messages } = await setup();
    expect(messages.map((m) => m.to)).toEqual(PEOPLE);
    expect(messages[0].body).toContain(messages[0].link);
    expect(messages[0].body).toContain(messages[0].code);
  });
  test("wording is gentle and makes no legal claim; points to a lawyer", async () => {
    const { messages } = await setup();
    expect(messages[0].body).toContain("local lawyer");
    expect(messages[0].body).toContain("no claim that it is legally valid");
    expect(messages[0].body.toLowerCase()).not.toContain("legally binding");
  });
  test("rejects bad input", async () => {
    const store = new MemoryStore();
    const base = { store, title: "t", docFingerprint: FP, baseUrl: "x", now: T0 };
    await expect(createRequest({ ...base, signers: ["a@b.co", "A@B.co"], threshold: 1 })).rejects.toThrow();
    await expect(createRequest({ ...base, signers: ["nope"], threshold: 1 })).rejects.toThrow();
    await expect(createRequest({ ...base, signers: ["a@b.co"], threshold: 2 })).rejects.toThrow();
    await expect(createRequest({ ...base, signers: ["a@b.co"], threshold: 1, docFingerprint: "abc" })).rejects.toThrow();
  });
});

describe("token and code storage", () => {
  test("token and code are random and different per signer", async () => {
    const { by } = await setup();
    const a = by(PEOPLE[0]), b = by(PEOPLE[1]);
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(43);
    expect(a.code).toMatch(/^\d{6}$/);
  });
  test("code and token are never stored in clear; code hash is salted", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    await go(store, a);
    const dump = JSON.stringify([
      [...store.requests.values()], [...store.invitations.values()], [...store.rows.values()],
    ]);
    expect(dump).not.toContain(a.token);
    expect(dump).not.toContain(`"${a.code}"`);
    const inv = [...store.invitations.values()].find((i) => i.person === PEOPLE[0])!;
    expect(inv.codeHash).not.toBe(sha256(a.code));
    expect(inv.codeSalt).toMatch(/^[0-9a-f]{32}$/);
    // salt is per request: another request gives a different salt
    const other = await setup();
    const inv2 = [...other.store.invitations.values()][0];
    expect(inv2.codeSalt).not.toBe(inv.codeSalt);
  });
});

describe("signing", () => {
  test("a valid signature makes a row with all fields", async () => {
    const { store, request, by } = await setup();
    const a = by(PEOPLE[0]);
    const r = await go(store, a);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row).toMatchObject({
      requestId: request.id, seq: 0, action: "sign", person: PEOPLE[0],
      docFingerprint: FP, at: new Date(T0 + 1000).toISOString(),
    });
    expect(r.row.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.row.codeProof).toMatch(/^[0-9a-f]{64}$/);
    expect(r.row.codeProof).not.toContain(a.code);
  });
  test("e-mail is matched without caring about case or spaces", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    expect((await go(store, { ...a, person: "  ANN@Example.org " })).ok).toBe(true);
  });
  test("code with spaces is accepted", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    expect((await go(store, { ...a, code: ` ${a.code.slice(0, 3)} ${a.code.slice(3)} ` })).ok).toBe(true);
  });
});

describe("one person cannot sign as another", () => {
  test("someone else's e-mail with my link is refused", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    const r = await go(store, { ...a, person: PEOPLE[1] });
    expect(r).toMatchObject({ ok: false, reason: "wrong-person" });
  });
  test("using bob's code on ann's link does not work", async () => {
    const { store, by } = await setup();
    const r = await go(store, { token: by(PEOPLE[0]).token, code: by(PEOPLE[1]).code, person: PEOPLE[0] });
    expect(r).toMatchObject({ ok: false });
    expect((r as any).reason).toBe("wrong-code");
  });
  test("nothing was recorded after refusal", async () => {
    const { store, request, by } = await setup();
    await go(store, { ...by(PEOPLE[0]), person: PEOPLE[1] });
    expect(await store.listRows(request.id)).toHaveLength(0);
  });
});

describe("replay and one use only", () => {
  test("the same link twice is refused the second time", async () => {
    const { store, request, by } = await setup();
    const a = by(PEOPLE[0]);
    expect((await go(store, a)).ok).toBe(true);
    expect(await go(store, a)).toMatchObject({ ok: false, reason: "already-used" });
    expect(await store.listRows(request.id)).toHaveLength(1);
  });
  test("two at the same moment: only one wins", async () => {
    const { store, request, by } = await setup();
    const a = by(PEOPLE[0]);
    const [x, y] = await Promise.all([go(store, a), go(store, a)]);
    expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
    expect(await store.listRows(request.id)).toHaveLength(1);
  });
  test("a link used to decline cannot then sign", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    expect((await decline({ store, ...a, now: T0 + 5 })).ok).toBe(true);
    expect(await go(store, a)).toMatchObject({ ok: false, reason: "already-used" });
  });
  test("unknown link is refused", async () => {
    const { store, by } = await setup();
    expect(await go(store, { ...by(PEOPLE[0]), token: "nope" })).toMatchObject({ ok: false, reason: "invalid-link" });
  });
});

describe("expiry", () => {
  test("after the expiry time the link is refused", async () => {
    const { store, by } = await setup({ ttlMs: 60_000 });
    expect(await go(store, by(PEOPLE[0]), { now: T0 + 60_000 })).toMatchObject({ ok: false, reason: "expired" });
  });
  test("just before expiry it still works", async () => {
    const { store, by } = await setup({ ttlMs: 60_000 });
    expect((await go(store, by(PEOPLE[0]), { now: T0 + 59_999 })).ok).toBe(true);
  });
});

describe("wrong attempts and lock", () => {
  test("wrong codes count down, then the link locks even for the right code", async () => {
    const { store, by } = await setup({ maxAttempts: 3 });
    const a = by(PEOPLE[0]);
    const wrong = a.code === "000000" ? "111111" : "000000";
    expect(await go(store, { ...a, code: wrong })).toMatchObject({ reason: "wrong-code", attemptsLeft: 2 });
    expect(await go(store, { ...a, code: wrong })).toMatchObject({ reason: "wrong-code", attemptsLeft: 1 });
    expect(await go(store, { ...a, code: wrong })).toMatchObject({ reason: "locked" });
    expect(await go(store, a)).toMatchObject({ ok: false, reason: "locked" });
  });
  test("a malformed code counts as a wrong attempt", async () => {
    const { store, by } = await setup({ maxAttempts: 2 });
    const a = by(PEOPLE[0]);
    await go(store, { ...a, code: "abc" });
    expect(await go(store, { ...a, code: "" })).toMatchObject({ reason: "locked" });
  });
  test("right code before the limit still works", async () => {
    const { store, by } = await setup({ maxAttempts: 3 });
    const a = by(PEOPLE[0]);
    await go(store, { ...a, code: a.code === "000000" ? "111111" : "000000" });
    expect((await go(store, a)).ok).toBe(true);
  });
  test("locking one person does not lock another", async () => {
    const { store, by } = await setup({ maxAttempts: 1 });
    const a = by(PEOPLE[0]);
    await go(store, { ...a, code: a.code === "000000" ? "111111" : "000000" });
    expect((await go(store, by(PEOPLE[1]))).ok).toBe(true);
  });
});

describe("threshold and FINAL", () => {
  test("stays OPEN below N and becomes FINAL at N", async () => {
    const { store, request, by } = await setup({ threshold: 2 });
    const r1 = await go(store, by(PEOPLE[0]));
    expect(r1.ok && r1.status).toBe("OPEN");
    expect((await store.getRequest(request.id))!.status).toBe("OPEN");
    const r2 = await go(store, by(PEOPLE[1]));
    expect(r2.ok && r2.status).toBe("FINAL");
    expect((await store.getRequest(request.id))!.status).toBe("FINAL");
  });
  test("a decline does not count toward N", async () => {
    const { store, request, by } = await setup({ threshold: 2 });
    await go(store, by(PEOPLE[0]));
    await decline({ store, ...by(PEOPLE[1]), now: T0 + 2 });
    expect((await store.getRequest(request.id))!.status).toBe("OPEN");
  });
  test("after FINAL, remaining links are politely refused", async () => {
    const { store, by } = await setup({ threshold: 1 });
    await go(store, by(PEOPLE[0]));
    expect(await go(store, by(PEOPLE[1]))).toMatchObject({ ok: false, reason: "request-final" });
  });
});

describe("decline", () => {
  test("is recorded in the chain with person and time", async () => {
    const { store, request, by } = await setup();
    const r = await decline({ store, ...by(PEOPLE[0]), now: T0 + 7 });
    expect(r.ok).toBe(true);
    const rows = await store.listRows(request.id);
    expect(rows[0]).toMatchObject({ action: "decline", person: PEOPLE[0], at: new Date(T0 + 7).toISOString() });
    expect((await verifyRequest(store, request.id)).ok).toBe(true);
  });
  test("needs the right code and the right person", async () => {
    const { store, by } = await setup();
    const a = by(PEOPLE[0]);
    expect(await decline({ store, ...a, code: a.code === "000000" ? "111111" : "000000", now: T0 })).toMatchObject({ reason: "wrong-code" });
    expect(await decline({ store, ...a, person: PEOPLE[1], now: T0 })).toMatchObject({ reason: "wrong-person" });
  });
});

describe("stale document", () => {
  test("signing a changed document is refused and the link stays usable", async () => {
    const { store, request, by } = await setup();
    const a = by(PEOPLE[0]);
    const r = await go(store, a, { currentFingerprint: fingerprintDocument(DOC + " edited") });
    expect(r).toMatchObject({ ok: false, reason: "stale-document" });
    expect(await store.listRows(request.id)).toHaveLength(0);
    expect((await go(store, a)).ok).toBe(true); // unchanged document: still fine
  });
});

describe("chain verification", () => {
  async function three() {
    const s = await setup({ threshold: 3 });
    for (const [i, p] of PEOPLE.entries()) await go(s.store, s.by(p), { now: T0 + 1000 * (i + 1) });
    return s;
  }
  test("an untouched chain is fine", async () => {
    const { store, request } = await three();
    expect(await verifyRequest(store, request.id)).toEqual({ ok: true, problems: [] });
  });
  test("an edited row is found", async () => {
    const { store, request } = await three();
    store.rows.get(request.id)![1].at = "2030-01-01T00:00:00.000Z";
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
  test("an edited row that is re-hashed is still found (next row no longer follows)", async () => {
    const { store, request } = await three();
    const rows = store.rows.get(request.id)!;
    const { computeRowHash } = await import("../src/index");
    rows[0].person = "mallory@example.org";
    rows[0].hash = computeRowHash(rows[0]);
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
  test("a removed row (middle) is found", async () => {
    const { store, request } = await three();
    store.rows.get(request.id)!.splice(1, 1);
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
  test("a removed last row is found", async () => {
    const { store, request } = await three();
    store.rows.get(request.id)!.pop();
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
  test("reordered rows are found", async () => {
    const { store, request } = await three();
    const rows = store.rows.get(request.id)!;
    [rows[0], rows[1]] = [rows[1], rows[0]];
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
  test("pure verifyChain finds the same problems", async () => {
    const { store, request } = await three();
    const rows = await store.listRows(request.id);
    expect(verifyChain(request.id, rows).ok).toBe(true);
    expect(verifyChain(request.id, [rows[1], rows[0], rows[2]]).ok).toBe(false);
    expect(verifyChain(request.id, [rows[0], rows[2]]).ok).toBe(false);
  });
  test("verifyChain alone: an edited row that is re-hashed is found by the link to the next row", async () => {
    const { store, request } = await three();
    const rows = await store.listRows(request.id);
    rows[0] = { ...rows[0], person: "mallory@example.org" };
    rows[0].hash = computeRowHash(rows[0]);
    expect(verifyChain(request.id, rows).ok).toBe(false);
  });
  test("verifyChain alone: a cut-off last row is found only with the recorded head", async () => {
    const { store, request } = await three();
    const rows = await store.listRows(request.id);
    const cut = rows.slice(0, 2);
    expect(verifyChain(request.id, cut).ok).toBe(true); // nothing to compare with
    const req = (await store.getRequest(request.id))!;
    expect(verifyChain(request.id, cut, { hash: req.headHash, count: req.rowCount }).ok).toBe(false);
    expect(verifyChain(request.id, rows, { hash: req.headHash, count: req.rowCount }).ok).toBe(true);
  });
  test("verifyChain alone: a fully re-hashed chain with a skipped row number is found", async () => {
    const { store, request } = await three();
    const rows = await store.listRows(request.id);
    const forged = [rows[0], rows[2]].map((r) => ({ ...r }));
    forged[1] = buildRow({ ...forged[1], seq: 2 } as any, forged[0].hash); // links fine, number skips 1
    expect(verifyChain(request.id, forged).ok).toBe(false);
  });
  test("rows chain: each prevHash is the hash before, first is not empty", async () => {
    const { store, request } = await three();
    const rows = await store.listRows(request.id);
    expect(rows[0].prevHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[1].prevHash).toBe(rows[0].hash);
    expect(rows[2].prevHash).toBe(rows[1].hash);
  });
  test("a FINAL flag set by hand without enough signatures is found", async () => {
    const { store, request } = await setup({ threshold: 2 });
    store.requests.get(request.id)!.status = "FINAL";
    expect((await verifyRequest(store, request.id)).ok).toBe(false);
  });
});

describe("report", () => {
  test("lists signed, declined, waiting and says FINAL when reached", async () => {
    const { store, request, by } = await setup({ threshold: 2 });
    await go(store, by(PEOPLE[0]));
    await decline({ store, ...by(PEOPLE[1]), now: T0 + 3 });
    let rep = await report(store, request.id, T0 + 10);
    expect(rep.status).toBe("OPEN");
    expect(rep.signed.map((s) => s.person)).toEqual([PEOPLE[0]]);
    expect(rep.declined.map((s) => s.person)).toEqual([PEOPLE[1]]);
    expect(rep.waiting).toEqual([PEOPLE[2]]);
    expect(rep.canStillReach).toBe(true);
    await go(store, by(PEOPLE[2]));
    rep = await report(store, request.id, T0 + 10);
    expect(rep.status).toBe("FINAL");
    expect(rep.verification.ok).toBe(true);
    expect(rep.text).toContain("not a statement that it is legally valid");
  });
  test("says so when the number needed can no longer be reached", async () => {
    const { store, request, by } = await setup({ threshold: 3 });
    await decline({ store, ...by(PEOPLE[0]), now: T0 + 1 });
    const rep = await report(store, request.id, T0 + 2);
    expect(rep.canStillReach).toBe(false);
  });
  test("shows a broken record", async () => {
    const { store, request, by } = await setup({ threshold: 1 });
    await go(store, by(PEOPLE[0]));
    store.rows.get(request.id)![0].person = "x@example.org";
    const rep = await report(store, request.id, T0 + 2);
    expect(rep.verification.ok).toBe(false);
    expect(rep.text).toContain("please look at this");
  });
});
