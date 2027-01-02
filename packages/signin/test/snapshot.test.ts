import { describe, expect, test } from "bun:test";
import {
  MemoryStore, bootstrapOrganizer, checkToken, generateSigningKey, issueSession, publishKeySet, requestCode, revokePerson,
  signIn, signOut, signToken, verifyCode, verifySession,
  type MailMessage, type MailSender, type SessionClaims,
} from "../src/index";

const T0 = Date.UTC(2026, 0, 1, 10, 0, 0);
const MIN = 60_000;
const ISS = "signin.example.org";
const SOC = "green-park";
const ANN = "ann@example.org";
const JTI = "0123456789abcdef0123456789abcdef";
const key = await generateSigningKey("k1");
const KEYS = publishKeySet([key]);
const signer = { kid: key.kid, privateJwk: key.privateJwk };
const claims = (iat: number, exp: number): SessionClaims => ({
  iss: ISS, aud: "meeting", soc: SOC, sub: ANN, jti: JTI, iat_ms: iat, exp_ms: exp, roles: ["organizer"],
});
const base = { keys: KEYS, issuer: ISS, audience: "meeting" as const, society: SOC };
const live = async () => ["organizer" as const];
const notRevoked = async () => false;
class Outbox implements MailSender {
  sent: MailMessage[] = [];
  async send(m: MailMessage) { this.sent.push(m); }
}
const codeOf = (mail: Outbox) => /code is (\d{6})/.exec(mail.sent[0]!.body)![1]!;

/** An object whose field answers `first` for the first `n` reads and `later` for every read after that. */
function flip(o: object, field: string, first: unknown, later: unknown, n: number): never {
  let reads = 0;
  Object.defineProperty(o, field, { enumerable: true, get: () => (++reads <= n ? first : later) });
  return o as never;
}
const LATER: [string, unknown][] = [["NaN", NaN], ["undefined", undefined], ["string", "x"], ["-Infinity", -Infinity]];

describe("snapshot: a getter that changes its answer cannot get an expired or over-long token through", () => {
  for (const [name, later] of LATER) {
    test(`checkToken: now is finite first, then ${name}: expired token stays expired`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await checkToken(flip({ ...base, token: t }, "now", T0 + 99 * MIN, later, 2))).toEqual({ ok: false, reason: "expired" });
    });
    test(`checkToken: now first finite, then ${name}: a not-yet-valid token stays not valid`, async () => {
      const t = await signToken(signer, claims(T0 + 50 * MIN, T0 + 80 * MIN));
      expect(await checkToken(flip({ ...base, token: t }, "now", T0, later, 2))).toEqual({ ok: false, reason: "not_yet_valid" });
    });
    test(`checkToken: maxLifetimeMs is 10 min first, then ${name}: a 30 min token stays too long`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await checkToken(flip({ ...base, token: t, now: T0 + MIN }, "maxLifetimeMs", 10 * MIN, later, 4))).toEqual({ ok: false, reason: "too_long_lived" });
    });
    test(`verifySession: now first finite then ${name}: expired token refused`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await verifySession(flip({ ...base, token: t, liveRoles: live, isRevoked: notRevoked }, "now", T0 + 99 * MIN, later, 2))).toEqual({ ok: false, reason: "expired" });
    });
    test(`verifySession: maxLifetimeMs 10 min first then ${name}: over-long token refused`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await verifySession(flip({ ...base, token: t, now: T0 + MIN, liveRoles: live, isRevoked: notRevoked }, "maxLifetimeMs", 10 * MIN, later, 4))).toEqual({ ok: false, reason: "too_long_lived" });
    });
    test(`signOut: now first finite then ${name}: expired token is not revoked`, async () => {
      const store = new MemoryStore();
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await signOut(flip({ ...base, store, token: t }, "now", T0 + 99 * MIN, later, 2))).toEqual({ ok: false });
      expect(await store.isRevoked(JTI, ANN, T0)).toBe(false);
    });
    test(`issueSession: now first finite then ${name}: the token carries the first value`, async () => {
      const store = new MemoryStore();
      await bootstrapOrganizer({ store, society: SOC, person: ANN });
      const o = flip({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, liveRoles: (s: string, p: string) => store.getRoles(s, p) }, "now", T0, later, 1);
      const r = await issueSession(o);
      expect(r.ok).toBe(true);
      if (r.ok) { expect(r.claims.iat_ms).toBe(T0); expect(r.claims.exp_ms).toBe(T0 + 30 * MIN); }
    });
    test(`revokePerson: now first finite then ${name}: the finite value is stored`, async () => {
      const store = new MemoryStore();
      expect(await revokePerson(flip({ store, person: ANN }, "now", T0 + 60 * MIN, later, 1))).toEqual({ ok: true });
      expect(await store.isRevoked(JTI, ANN, T0)).toBe(true);
    });
    test(`requestCode: now first finite then ${name}: the code is stored with a finite expiry`, async () => {
      const store = new MemoryStore(), mail = new Outbox();
      await requestCode(flip({ defer: () => {}, store, mail, email: ANN, address: "a" }, "now", T0, later, 1));
      expect(await verifyCode({ store, email: ANN, code: codeOf(mail), address: "a", now: T0 + MIN })).toEqual({ ok: true, email: ANN });
    });
  }

  test("verifyCode: now is the expired time first, then -1e15: the expired code is refused", async () => {
    const store = new MemoryStore(), mail = new Outbox();
    await requestCode({ defer: () => {}, store, mail, email: ANN, address: "a", now: T0 });
    const r = await verifyCode(flip({ store, email: ANN, code: codeOf(mail), address: "a" }, "now", T0 + 20 * MIN, -1e15, 1));
    expect(r.ok).toBe(false);
  });
  test("signIn: now is the expired time first, then -1e15: no token for an expired code", async () => {
    const store = new MemoryStore(), mail = new Outbox();
    await bootstrapOrganizer({ store, society: SOC, person: ANN });
    await requestCode({ defer: () => {}, store, mail, email: ANN, address: "a", now: T0 });
    const r = await signIn(flip({ store, signer, issuer: ISS, audience: "meeting", society: SOC, email: ANN, code: codeOf(mail), address: "a" }, "now", T0 + 20 * MIN, -1e15, 1));
    expect(r.ok).toBe(false);
  });
  test("signIn: now is finite first then NaN: the token is issued with the first value only", async () => {
    const store = new MemoryStore(), mail = new Outbox();
    await bootstrapOrganizer({ store, society: SOC, person: ANN });
    await requestCode({ defer: () => {}, store, mail, email: ANN, address: "a", now: T0 });
    const r = await signIn(flip({ store, signer, issuer: ISS, audience: "meeting", society: SOC, email: ANN, code: codeOf(mail), address: "a" }, "now", T0 + MIN, NaN, 1));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.claims.iat_ms).toBe(T0 + MIN);
  });
});

describe("snapshot: liveRoles must return a real array of known roles", () => {
  const BAD: [string, unknown][] = [
    ["a string 'organizer'", "organizer"],
    ["an object with includes() that says yes", { includes: () => true, length: 1 }],
    ["an array-like", { 0: "organizer", length: 1 }],
    ["a Set", new Set(["organizer"])],
    ["an array with an unknown role", ["organizer", "root"]],
    ["an array with a non-string", ["organizer", 7]],
    ["null", null], ["undefined", undefined],
  ];
  for (const [name, v] of BAD) {
    test(`verifySession refuses liveRoles returning ${name}`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      const r = await verifySession({ ...base, token: t, now: T0 + MIN, liveRoles: async () => v as never, isRevoked: notRevoked });
      expect(r.ok).toBe(false);
    });
    test(`issueSession refuses liveRoles returning ${name}`, async () => {
      const r = await issueSession({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, now: T0, liveRoles: async () => v as never });
      expect(r.ok).toBe(false);
    });
  }
  test("a string 'voter' does not become the roles v,o,t,e,r", async () => {
    const r = await issueSession({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, now: T0, liveRoles: async () => "voter" as never });
    expect(r).toEqual({ ok: false, reason: "bad_input" });
  });
  test("an empty real array is still no_role; a real array of known roles still works (control)", async () => {
    expect(await issueSession({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, now: T0, liveRoles: async () => [] })).toEqual({ ok: false, reason: "no_role" });
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    expect((await verifySession({ ...base, token: t, now: T0 + MIN, liveRoles: live, isRevoked: notRevoked })).ok).toBe(true);
  });
  test("verifySession refuses an isRevoked that does not answer with a boolean", async () => {
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    const r = await verifySession({ ...base, token: t, now: T0 + MIN, liveRoles: live, isRevoked: (async () => undefined) as never });
    expect(r).toEqual({ ok: false, reason: "check_failed" });
  });
});
