import { describe, expect, test } from "bun:test";
import {
  MAX_LIFETIME_MS, MemoryStore, b64u, bootstrapOrganizer, checkToken, generateSigningKey, issueSession, liveChecksFrom,
  publishKeySet, requestCode, signIn, signOut, signToken, verifyCode, verifySession,
  type MailMessage, type MailSender, type SessionClaims,
} from "../src/index";

const T0 = Date.UTC(2026, 0, 1, 10, 0, 0);
const MIN = 60_000;
const ISS = "signin.example.org";
const SOC = "green-park";
const ANN = "ann@example.org";
const key = await generateSigningKey("k1");
const KEYS = publishKeySet([key]);
const signer = { kid: key.kid, privateJwk: key.privateJwk };

const claims = (iat: number, exp: number): SessionClaims => ({
  iss: ISS, aud: "meeting", soc: SOC, sub: ANN, jti: "0123456789abcdef0123456789abcdef", iat_ms: iat, exp_ms: exp, roles: ["organizer"],
});
const base = { keys: KEYS, issuer: ISS, audience: "meeting" as const, society: SOC };
const BAD_CLOCKS: [string, unknown][] = [
  ["NaN", NaN], ["Infinity", Infinity], ["-Infinity", -Infinity], ["undefined", undefined], ["null", null],
  ["numeric string", String(T0 + 99 * MIN)], ["empty string", ""], ["object", {}],
];
class Outbox implements MailSender {
  sent: MailMessage[] = [];
  async send(m: MailMessage) { this.sent.push(m); }
}

describe("clock: checkToken and verifySession", () => {
  test("a good token is accepted with a good clock (control)", async () => {
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    expect((await checkToken({ ...base, token: t, now: T0 + MIN })).ok).toBe(true);
  });

  for (const [name, v] of BAD_CLOCKS) {
    test(`an EXPIRED token with now = ${name} is refused as bad_clock`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await checkToken({ ...base, token: t, now: v as number })).toEqual({ ok: false, reason: "bad_clock" });
    });
    test(`a valid token with now = ${name} is refused too (never ok)`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect((await checkToken({ ...base, token: t, now: v as number })).ok).toBe(false);
    });
  }

  test("verifySession passes the refusal on, before any live callback runs", async () => {
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    let called = 0;
    const r = await verifySession({
      ...base, token: t, now: NaN, liveRoles: async () => { called++; return ["organizer"]; }, isRevoked: async () => { called++; return false; },
    });
    expect(r).toEqual({ ok: false, reason: "bad_clock" });
    expect(called).toBe(0);
  });

  test("signOut with a bad clock does not revoke and says not ok", async () => {
    const store = new MemoryStore();
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    expect(await signOut({ store, token: t, ...base, now: NaN })).toEqual({ ok: false });
    expect(await store.isRevoked("0123456789abcdef0123456789abcdef", ANN, T0)).toBe(false);
  });

  // The cap. Documented as the verifier's ceiling ("refuses any token that lives longer than this").
  const BAD_CAPS: [string, unknown][] = [["NaN", NaN], ["Infinity", Infinity], ["0", 0], ["negative", -5], ["string", "60000"], ["null", null]];
  for (const [name, v] of BAD_CAPS) {
    test(`maxLifetimeMs = ${name} is refused`, async () => {
      const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
      expect(await checkToken({ ...base, token: t, now: T0 + MIN, maxLifetimeMs: v as number })).toEqual({ ok: false, reason: "bad_clock" });
    });
  }
  test("a token longer than MAX_LIFETIME_MS is refused even if the caller asks for a higher cap", async () => {
    const t = await signToken(signer, claims(T0, T0 + MAX_LIFETIME_MS + 1));
    expect(await checkToken({ ...base, token: t, now: T0 + MIN, maxLifetimeMs: MAX_LIFETIME_MS * 10 })).toEqual({ ok: false, reason: "too_long_lived" });
    expect(await checkToken({ ...base, token: t, now: T0 + MIN })).toEqual({ ok: false, reason: "too_long_lived" });
  });
  test("a caller may lower the cap", async () => {
    const t = await signToken(signer, claims(T0, T0 + 30 * MIN));
    expect(await checkToken({ ...base, token: t, now: T0 + MIN, maxLifetimeMs: 10 * MIN })).toEqual({ ok: false, reason: "too_long_lived" });
    expect((await checkToken({ ...base, token: t, now: T0 + MIN, maxLifetimeMs: 30 * MIN })).ok).toBe(true);
  });

  // Claims that carry a non-finite time. JSON.stringify writes null for NaN/Infinity, so sign the raw text by hand.
  async function rawToken(payload: string): Promise<string> {
    const enc = new TextEncoder();
    const head = b64u(enc.encode(JSON.stringify({ alg: "ES256", kid: key.kid, typ: "tr-session" })));
    const body = b64u(enc.encode(payload));
    const k = await crypto.subtle.importKey("jwk", { ...key.privateJwk, key_ops: ["sign"], ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(`${head}.${body}`)));
    return `${head}.${body}.${b64u(sig)}`;
  }
  const rawClaims = (iat: string, exp: string) =>
    `{"iss":"${ISS}","aud":"meeting","soc":"${SOC}","sub":"${ANN}","jti":"0123456789abcdef0123456789abcdef","iat_ms":${iat},"exp_ms":${exp},"roles":["organizer"]}`;
  for (const [name, iat, exp] of [
    ["exp_ms = 1e999 (Infinity)", String(T0), "1e999"], ["iat_ms = -1e999", "-1e999", String(T0 + MIN)],
    ["exp_ms = null", String(T0), "null"], ["iat_ms = string", `"${T0}"`, String(T0 + MIN)],
  ] as const) {
    test(`claims with ${name} stay refused as bad_claims`, async () => {
      expect(await checkToken({ ...base, token: await rawToken(rawClaims(iat, exp)), now: T0 + 1 })).toEqual({ ok: false, reason: "bad_claims" });
    });
  }
});

describe("clock: issuing and codes", () => {
  const issue = (o: Record<string, unknown>) => {
    const store = new MemoryStore();
    return bootstrapOrganizer({ store, society: SOC, person: ANN }).then(() =>
      issueSession({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, now: T0, liveRoles: (s: string, p: string) => store.getRoles(s, p), ...o } as never));
  };
  test("issueSession accepts a normal ttl (control)", async () => { expect((await issue({ ttlMs: 10 * MIN })).ok).toBe(true); });
  for (const [name, v] of [["NaN", NaN], ["Infinity", Infinity], ["string", "600000"], ["0", 0], ["negative", -1]] as [string, unknown][]) {
    test(`issueSession refuses ttlMs = ${name}`, async () => {
      expect(await issue({ ttlMs: v })).toEqual({ ok: false, reason: "bad_input" });
    });
  }
  for (const [name, v] of BAD_CLOCKS.filter(([n]) => n !== "undefined")) {
    test(`issueSession refuses now = ${name}`, async () => {
      expect(await issue({ now: v })).toEqual({ ok: false, reason: "bad_input" });
    });
  }

  const cfgCases: [string, Record<string, unknown>][] = [
    ["maxAttempts = Infinity (unlimited guesses)", { maxAttempts: Infinity }],
    ["maxAttempts = NaN", { maxAttempts: NaN }],
    ["maxAttempts = string", { maxAttempts: "5" }],
    ["codeTtlMs = string", { codeTtlMs: "600000" }],
    ["codeTtlMs = NaN", { codeTtlMs: NaN }],
    ["codeTtlMs = Infinity", { codeTtlMs: Infinity }],
    ["windowMs = NaN", { windowMs: NaN }],
    ["windowMs = 0", { windowMs: 0 }],
    ["windowMs = Infinity", { windowMs: Infinity }],
    ["requestPerEmail = NaN (limit never applies)", { requestPerEmail: NaN }],
    ["requestPerAddress = Infinity", { requestPerAddress: Infinity }],
    ["checkPerEmail = NaN", { checkPerEmail: NaN }],
    ["checkPerAddress = Infinity", { checkPerAddress: Infinity }],
    ["checkPerAddress = undefined", { checkPerAddress: undefined }],
  ];
  for (const [name, config] of cfgCases) {
    test(`requestCode and verifyCode refuse config ${name}`, async () => {
      const store = new MemoryStore(), mail = new Outbox();
      await expect(requestCode({ defer: () => {}, store, mail, email: ANN, address: "a", now: T0, config: config as never })).rejects.toThrow();
      await expect(verifyCode({ store, email: ANN, code: "123456", address: "a", now: T0, config: config as never })).rejects.toThrow();
      expect(mail.sent).toHaveLength(0);
    });
  }

  for (const [name, v] of BAD_CLOCKS) {
    test(`requestCode, verifyCode and signIn refuse now = ${name}`, async () => {
      const store = new MemoryStore(), mail = new Outbox();
      await expect(requestCode({ defer: () => {}, store, mail, email: ANN, address: "a", now: v as number })).rejects.toThrow();
      await expect(verifyCode({ store, email: ANN, code: "123456", address: "a", now: v as number })).rejects.toThrow();
      await expect(signIn({ store, signer, issuer: ISS, audience: "meeting", society: SOC, email: ANN, code: "123456", address: "a", now: v as number })).rejects.toThrow();
      expect(mail.sent).toHaveLength(0);
    });
  }
  test("liveChecksFrom stays usable (import check)", () => { expect(typeof liveChecksFrom(new MemoryStore()).liveRoles).toBe("function"); });
});
