import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MAX_HOSTS, MemoryStore, bootstrapOrganizer, checkToken, generateSigningKey, grantRole, issueSession, liveChecksFrom,
  publishKeySet, removeRole, requestCode, revokeById, revokePerson, signIn, signOut, signToken, verifyCode, verifySession,
  b64u, unb64u, type KeyPairJwk, type MailMessage, type MailSender, type Role, type SessionClaims, type SigninStore,
  type Challenge, type AttemptClaim, type Product,
} from "../src/index";

const T0 = Date.UTC(2026, 0, 1, 10, 0, 0);
const MIN = 60_000;
const ISS = "signin.example.org";
const SOC = "green-park";
const ANN = "ann@example.org";
const BOB = "bob@example.org";
const ADDR = "198.51.100.7";

class Outbox implements MailSender {
  sent: MailMessage[] = [];
  async send(m: MailMessage) { this.sent.push(m); }
  lastCode(to: string) {
    const m = [...this.sent].reverse().find((x) => x.to === to);
    return /\b(\d{6})\b/.exec(m!.body)![1]!;
  }
}
const jitter = () => new Promise<void>((r) => setTimeout(r, Math.floor(Math.random() * 3)));
const key1 = await generateSigningKey("k1");
const key2 = await generateSigningKey("k2");
const KEYS = publishKeySet([key1]);
const signer = { kid: key1.kid, privateJwk: key1.privateJwk };
const BIG = { requestPerEmail: 1000, requestPerAddress: 1000, checkPerEmail: 1000, checkPerAddress: 1000 };

async function world(store: MemoryStore = new MemoryStore()) {
  const mail = new Outbox();
  await bootstrapOrganizer({ store, society: SOC, person: ANN });
  await grantRole({ store, society: SOC, actor: ANN, person: BOB, role: "host" });
  const login = async (email = ANN, aud: Product = "meeting", at = T0, address = ADDR) => {
    await requestCode({ defer: () => {}, store, mail, email, address, now: at });
    return signIn({ store, signer, issuer: ISS, audience: aud, society: SOC, email, code: mail.lastCode(email), address, now: at + 1000 });
  };
  const verify = (token: string, o: Partial<Parameters<typeof verifySession>[0]> = {}) =>
    verifySession({ token, keys: KEYS, issuer: ISS, audience: "meeting", society: SOC, now: T0 + 2000, ...liveChecksFrom(store), ...o });
  return { store, mail, login, verify };
}
async function token(w: Awaited<ReturnType<typeof world>>) {
  const r = await w.login();
  if (!r.ok) throw new Error("login failed " + JSON.stringify(r));
  return r;
}

// ---- code request and check ----------------------------------------------------------------
describe("codes", () => {
  test("a mailed code works once and the answer says how to go on", async () => {
    const w = await world();
    const a = await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    expect(a.ok).toBe(true);
    expect(w.mail.sent).toHaveLength(1);
    expect(w.mail.sent[0]!.body).not.toMatch(/\byour\b/i);
    const code = w.mail.lastCode(ANN);
    const ok = await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 1000 });
    expect(ok).toEqual({ ok: true, email: ANN });
  });

  test("the code is stored only as a salted hash", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const c = w.store.challenges.get(ANN)!;
    expect(JSON.stringify(c)).not.toContain(w.mail.lastCode(ANN));
    expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: BOB, address: ADDR, now: T0 });
    expect(w.store.challenges.get(BOB)!.salt).not.toBe(c.salt);
  });

  test("wrong code is not accepted; the right one still works inside the limit", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const code = w.mail.lastCode(ANN);
    const wrong = code === "000000" ? "000001" : "000000";
    const r = await verifyCode({ store: w.store, email: ANN, code: wrong, address: ADDR, now: T0 + 1000 });
    expect(r.ok).toBe(false);
    expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 2000 })).ok).toBe(true);
  });

  test("expired code is refused, at the exact expiry moment too", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0, config: { codeTtlMs: 5 * MIN } });
    const code = w.mail.lastCode(ANN);
    expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 5 * MIN })).ok).toBe(false);
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: BOB, address: ADDR, now: T0, config: { codeTtlMs: 5 * MIN } });
    expect((await verifyCode({ store: w.store, email: BOB, code: w.mail.lastCode(BOB), address: ADDR, now: T0 + 5 * MIN - 1 })).ok).toBe(true);
  });

  test("a code cannot be used twice", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const code = w.mail.lastCode(ANN);
    expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 1 })).ok).toBe(true);
    expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 2 })).ok).toBe(false);
  });

  test("two parallel uses of the right code: exactly one wins", async () => {
    const w = await world(new MemoryStore({ delay: jitter }));
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const code = w.mail.lastCode(ANN);
    const rs = await Promise.all([1, 2, 3, 4].map(() => verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 1 })));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
  });

  test("a new request replaces the old code", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const first = w.mail.lastCode(ANN);
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 + 1 });
    const second = w.mail.lastCode(ANN);
    if (first !== second) expect((await verifyCode({ store: w.store, email: ANN, code: first, address: ADDR, now: T0 + 2 })).ok).toBe(false);
    expect((await verifyCode({ store: w.store, email: ANN, code: second, address: ADDR, now: T0 + 3 })).ok).toBe(true);
  });

  test("after maxAttempts wrong guesses even the right code is refused", async () => {
    const w = await world();
    const cfg = { maxAttempts: 3, ...BIG };
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0, config: cfg });
    const code = w.mail.lastCode(ANN);
    const wrong = code === "123456" ? "654321" : "123456";
    for (let i = 0; i < 3; i++) expect((await verifyCode({ store: w.store, email: ANN, code: wrong, address: ADDR, now: T0 + i, config: cfg })).ok).toBe(false);
    expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 + 10, config: cfg })).ok).toBe(false);
  });

  test("malformed codes and e-mail IDs are refused", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    for (const code of ["12345", "1234567", "abcdef", "", "12 456"]) {
      expect((await verifyCode({ store: w.store, email: ANN, code, address: ADDR, now: T0 })).ok).toBe(false);
    }
    expect((await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: "not-an-email", address: ADDR, now: T0 })).ok).toBe(false);
    expect((await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: 5 as unknown as string, address: ADDR, now: T0 })).ok).toBe(false);
  });

  test("same answer for a known and an unknown e-mail ID; mail only for the known one", async () => {
    const w = await world();
    const isKnown = async (e: string) => e === ANN;
    const a = await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0, isKnown });
    const b = await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: "stranger@example.org", address: ADDR, now: T0, isKnown });
    expect(b).toEqual(a);
    expect(w.mail.sent.map((m) => m.to)).toEqual([ANN]);
    // the stored state looks the same, and a guess at the unknown one gets the same refusal as a wrong code
    expect(Object.keys(w.store.challenges.get("stranger@example.org")!)).toEqual(Object.keys(w.store.challenges.get(ANN)!));
    const x = await verifyCode({ store: w.store, email: "stranger@example.org", code: "111111", address: ADDR, now: T0 + 1 });
    const y = await verifyCode({ store: w.store, email: ANN, code: w.mail.lastCode(ANN) === "111111" ? "222222" : "111111", address: ADDR, now: T0 + 1 });
    expect(x).toEqual(y);
    // never asked for: same refusal again
    expect(await verifyCode({ store: w.store, email: "nobody@example.org", code: "111111", address: ADDR, now: T0 + 1 })).toEqual(x);
  });

  test("a failing mail sender does not change the answer", async () => {
    const w = await world();
    const broken: MailSender = { send: async () => { throw new Error("down"); } };
    let seen = 0;
    let sent: Promise<void> = Promise.resolve();
    const a = await requestCode({ defer: (p) => { sent = p; }, store: w.store, mail: broken, email: ANN, address: ADDR, now: T0, onSendError: () => { seen++; } });
    await sent;
    expect(a.ok).toBe(true);
    expect(seen).toBe(1);
  });
});

describe("rate limits", () => {
  test("per e-mail: the 4th request in a window is slowed, and the next window is fine", async () => {
    const w = await world();
    const ask = (at: number, addr = ADDR) => requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: addr, now: at });
    for (let i = 0; i < 3; i++) expect((await ask(T0 + i, `10.0.0.${i}`)).ok).toBe(true);
    const r = await ask(T0 + 10, "10.0.0.9");
    expect(r).toMatchObject({ ok: false, reason: "slow_down" });
    expect(w.mail.sent).toHaveLength(3);
    expect((await ask(T0 + 10 * MIN, "10.0.0.9")).ok).toBe(true);
  });

  test("per address: many different e-mail IDs from one address are slowed", async () => {
    const w = await world();
    let slowed = 0;
    for (let i = 0; i < 12; i++) {
      const r = await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: `p${i}@example.org`, address: ADDR, now: T0 });
      if (!r.ok && r.reason === "slow_down") slowed++;
    }
    expect(slowed).toBe(2);
    expect((await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: "q@example.org", address: "203.0.113.5", now: T0 })).ok).toBe(true);
  });

  test("slow-down text is the same for known and unknown e-mail IDs", async () => {
    const w = await world();
    const isKnown = async (e: string) => e === ANN;
    const out: unknown[] = [];
    for (const e of [ANN, "stranger@example.org"]) {
      let last: unknown;
      for (let i = 0; i < 4; i++) last = await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: e, address: `10.1.${out.length}.${i}`, now: T0, isKnown });
      out.push(last);
    }
    expect(out[0]).toEqual(out[1]);
  });

  test("code checks are limited per e-mail ID and per address", async () => {
    const w = await world();
    await requestCode({ defer: () => {}, store: w.store, mail: w.mail, email: ANN, address: ADDR, now: T0 });
    const cfg = { checkPerEmail: 4, maxAttempts: 100 };
    const rs = [];
    for (let i = 0; i < 6; i++) rs.push(await verifyCode({ store: w.store, email: ANN, code: "000000", address: `10.2.0.${i}`, now: T0 + i, config: cfg }));
    expect(rs.filter((r) => !r.ok && r.reason === "slow_down")).toHaveLength(2);
    const byAddr = [];
    for (let i = 0; i < 5; i++) byAddr.push(await verifyCode({ store: w.store, email: `z${i}@example.org`, code: "000000", address: "10.3.0.1", now: T0, config: { checkPerAddress: 3 } }));
    expect(byAddr.filter((r) => !r.ok && r.reason === "slow_down")).toHaveLength(2);
  });
});

describe("parallel guesses", () => {
  const guesses = (n: number, not: string) => Array.from({ length: n }, (_, i) => String((Number(not) + 1 + i) % 1_000_000).padStart(6, "0"));

  test("at most maxAttempts codes are ever tested, even in a burst with random delays", async () => {
    const store = new MemoryStore({ delay: jitter });
    const w = await world(store);
    const cfg = { maxAttempts: 5, ...BIG };
    await requestCode({ defer: () => {}, store, mail: w.mail, email: ANN, address: ADDR, now: T0, config: cfg });
    const code = w.mail.lastCode(ANN);
    await Promise.all(guesses(40, code).map((g) => verifyCode({ store, email: ANN, code: g, address: ADDR, now: T0 + 1, config: cfg })));
    expect(store.claimsGranted).toBe(5);
    expect(store.challenges.get(ANN)!.attempts).toBe(5);
    expect((await verifyCode({ store, email: ANN, code, address: ADDR, now: T0 + 2, config: cfg })).ok).toBe(false);
  });

  // Falsifiability: the same burst against a store whose attempt counter is read, then written, later.
  class RacyStore extends MemoryStore {
    tested = 0;
    override async claimAttempt(email: string): Promise<AttemptClaim> {
      const c = this.challenges.get(email);
      if (!c || c.attempts >= c.maxAttempts) return { granted: false };
      await new Promise((r) => setTimeout(r, 1)); // read ... pause ... write
      c.attempts += 1;
      this.tested++;
      return { granted: true, challenge: { ...c } };
    }
  }
  test("FALSIFIABLE: with a read-then-write store the same test sees more than maxAttempts guesses", async () => {
    const store = new RacyStore();
    const w = await world(store);
    const cfg = { maxAttempts: 5, ...BIG };
    await requestCode({ defer: () => {}, store, mail: w.mail, email: ANN, address: ADDR, now: T0, config: cfg });
    const code = w.mail.lastCode(ANN);
    await Promise.all(guesses(40, code).map((g) => verifyCode({ store, email: ANN, code: g, address: ADDR, now: T0 + 1, config: cfg })));
    expect(store.tested).toBeGreaterThan(5); // the guard in the real store is what keeps this at 5
  });

  test("a store that breaks the contract is caught by the check order too: the count comes before the compare", async () => {
    // Slow compare + one claim: claims are taken first, so a burst cannot out-run the limit.
    const store = new MemoryStore({ delay: jitter });
    const w = await world(store);
    const cfg = { maxAttempts: 2, ...BIG };
    await requestCode({ defer: () => {}, store, mail: w.mail, email: ANN, address: ADDR, now: T0, config: cfg });
    const code = w.mail.lastCode(ANN);
    const all = await Promise.all([...guesses(5, code), code, code].map((g) => verifyCode({ store, email: ANN, code: g, address: ADDR, now: T0 + 1, config: cfg })));
    expect(store.claimsGranted).toBe(2);
    expect(all.filter((r) => r.ok).length).toBeLessThanOrEqual(1);
  });
});

// ---- tokens ------------------------------------------------------------------------------
describe("token", () => {
  test("sign-in gives a token with issuer, one audience, society, expiry, unique ID, key ID and a role snapshot", async () => {
    const w = await world();
    const r = await token(w);
    const [h, b] = r.token.split(".");
    const head = JSON.parse(new TextDecoder().decode(unb64u(h!)!));
    const claims = JSON.parse(new TextDecoder().decode(unb64u(b!)!));
    expect(head).toEqual({ alg: "ES256", kid: "k1", typ: "tr-session" });
    expect(claims).toMatchObject({ iss: ISS, aud: "meeting", soc: SOC, sub: ANN, roles: ["organizer"], iat_ms: T0 + 1000 });
    expect(claims.exp_ms - claims.iat_ms).toBe(30 * MIN);
    const r2 = await w.login(ANN, "meeting", T0 + 20 * MIN);
    expect(r2.ok && r.ok && r2.claims.jti !== r.claims.jti).toBe(true);
    expect((await w.verify(r.token)).ok).toBe(true);
  });

  test("a person with no role in the society gets no token", async () => {
    const w = await world();
    const r = await w.login("nobody@example.org");
    expect(r).toMatchObject({ ok: false, reason: "no_role" });
  });

  test("the public key set holds no private number", () => {
    const text = JSON.stringify(publishKeySet([key1, key2]));
    expect(text).not.toContain(key1.privateJwk.d!);
    expect(text).not.toContain('"d"');
    expect(JSON.parse(text).keys.map((k: { kid: string }) => k.kid)).toEqual(["k1", "k2"]);
  });

  test("expiry: valid just before, refused at the expiry moment; a token from the future is refused", async () => {
    const w = await world();
    const r = await token(w);
    expect((await w.verify(r.token, { now: r.claims.exp_ms - 1 })).ok).toBe(true);
    expect(await w.verify(r.token, { now: r.claims.exp_ms })).toEqual({ ok: false, reason: "expired" });
    expect(await w.verify(r.token, { now: r.claims.iat_ms - 1 })).toEqual({ ok: false, reason: "not_yet_valid" });
  });

  test("a correctly signed token that lives too long is refused", async () => {
    const w = await world();
    const c: SessionClaims = { iss: ISS, aud: "meeting", soc: SOC, sub: ANN, jti: "a".repeat(32), iat_ms: T0, exp_ms: T0 + 3 * 60 * MIN, roles: ["organizer"] };
    expect(await w.verify(await signToken(signer, c))).toEqual({ ok: false, reason: "too_long_lived" });
  });

  test("tamper with every payload field (signature left as it was): refused each time", async () => {
    const w = await world();
    const r = await token(w);
    const [h, b, s] = r.token.split(".") as [string, string, string];
    const payload = JSON.parse(new TextDecoder().decode(unb64u(b)!));
    const swaps: Record<string, unknown> = {
      iss: "other.example.org", aud: "records", soc: "blue-lake", sub: BOB, jti: "b".repeat(32),
      iat_ms: payload.iat_ms - 1, exp_ms: payload.exp_ms + MIN, roles: ["organizer", "host"],
    };
    expect(Object.keys(swaps).sort()).toEqual(Object.keys(payload).sort());
    for (const [field, value] of Object.entries(swaps)) {
      const forged = b64u(new TextEncoder().encode(JSON.stringify({ ...payload, [field]: value })));
      const res = await w.verify(`${h}.${forged}.${s}`, { now: r.claims.iat_ms + 1 });
      expect(res).toEqual({ ok: false, reason: "bad_signature" });
    }
    // removing or adding a field
    const { roles: _r, ...rest } = payload;
    for (const p of [rest, { ...payload, extra: 1 }]) {
      expect((await w.verify(`${h}.${b64u(new TextEncoder().encode(JSON.stringify(p)))}.${s}`)).ok).toBe(false);
    }
  });

  test("tamper with the header and the signature: refused", async () => {
    const w = await world();
    const r = await token(w);
    const [h, b, s] = r.token.split(".") as [string, string, string];
    const head = JSON.parse(new TextDecoder().decode(unb64u(h)!));
    const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
    for (const bad of [{ ...head, kid: "k2" }, { ...head, typ: "JWT" }, { ...head, extra: 1 }, { ...head, jku: "https://evil.example" }, { alg: "ES256", kid: "k1" }]) {
      expect((await w.verify(`${enc(bad)}.${b}.${s}`)).ok).toBe(false);
    }
    const sig = unb64u(s)!;
    sig[10] = (sig[10]! ^ 1);
    expect(await w.verify(`${h}.${b}.${b64u(sig)}`)).toEqual({ ok: false, reason: "bad_signature" });
    expect(await w.verify(`${h}.${b}.${b64u(sig.slice(0, 63))}`)).toEqual({ ok: false, reason: "bad_signature" });
    for (const junk of ["", "a.b", "a.b.c.d", `${h}.${b}.${s}.`, `${h}.${b}`, `${h}.${b}.${s}=`, "x".repeat(5000)]) {
      expect((await w.verify(junk)).ok).toBe(false);
    }
    expect((await w.verify(undefined as unknown as string)).ok).toBe(false);
  });

  test("wrong audience, wrong society, wrong issuer", async () => {
    const w = await world();
    const r = await token(w);
    expect(await w.verify(r.token, { audience: "election" })).toEqual({ ok: false, reason: "wrong_audience" });
    expect(await w.verify(r.token, { society: "blue-lake" })).toEqual({ ok: false, reason: "wrong_society" });
    expect(await w.verify(r.token, { issuer: "other.example.org" })).toEqual({ ok: false, reason: "wrong_issuer" });
  });

  test("a token for one product is refused by each of the other four", async () => {
    const w = await world();
    const r = await token(w);
    for (const p of ["voter-list", "attendance", "election", "records"] as Product[]) {
      expect((await w.verify(r.token, { audience: p })).ok).toBe(false);
    }
  });

  test("wrong key: signed by another key under the same key ID, under an unknown ID, or not in the set", async () => {
    const w = await world();
    const c: SessionClaims = { iss: ISS, aud: "meeting", soc: SOC, sub: ANN, jti: "c".repeat(32), iat_ms: T0, exp_ms: T0 + 5 * MIN, roles: ["organizer"] };
    expect(await w.verify(await signToken({ kid: "k1", privateJwk: key2.privateJwk }, c))).toEqual({ ok: false, reason: "bad_signature" });
    expect(await w.verify(await signToken({ kid: "k2", privateJwk: key2.privateJwk }, c))).toEqual({ ok: false, reason: "unknown_key" });
    const both = publishKeySet([key1, key2]);
    expect((await w.verify(await signToken({ kid: "k2", privateJwk: key2.privateJwk }, c), { keys: both })).ok).toBe(true);
    expect((await w.verify((await token(w)).token, { keys: { keys: [] } })).ok).toBe(false);
  });

  test("a key set entry that carries private material, or is not P-256 EC, is refused", async () => {
    const w = await world();
    const r = await token(w);
    const withD = { keys: [{ ...KEYS.keys[0]!, d: key1.privateJwk.d } as never] };
    expect((await w.verify(r.token, { keys: withD })).ok).toBe(false);
    const oct = { keys: [{ kty: "oct", k: "AAAA", kid: "k1", alg: "HS256" } as never] };
    expect((await w.verify(r.token, { keys: oct })).ok).toBe(false);
  });

  test("algorithm confusion: none, HMAC with the public key as secret, other algorithms, odd spellings", async () => {
    const w = await world();
    const r = await token(w);
    const [, b] = r.token.split(".") as [string, string, string];
    const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
    const pubText = JSON.stringify(KEYS.keys[0]);
    const hmacKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(pubText), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const hs = enc({ alg: "HS256", kid: "k1", typ: "tr-session" });
    const hsSig = b64u(new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(`${hs}.${b}`))));
    const forgeries = [
      `${enc({ alg: "none", kid: "k1", typ: "tr-session" })}.${b}.`,
      `${enc({ alg: "none", kid: "k1", typ: "tr-session" })}.${b}.${b64u(new Uint8Array(64))}`,
      `${hs}.${b}.${hsSig}`,
      `${enc({ alg: "ES384", kid: "k1", typ: "tr-session" })}.${b}.${b64u(new Uint8Array(96))}`,
      `${enc({ alg: "es256", kid: "k1", typ: "tr-session" })}.${b}.${b64u(new Uint8Array(64))}`,
      `${enc({ alg: "EdDSA", kid: "k1", typ: "tr-session" })}.${b}.${b64u(new Uint8Array(64))}`,
      `${enc({ kid: "k1", typ: "tr-session" })}.${b}.${b64u(new Uint8Array(64))}`,
    ];
    for (const f of forgeries) expect((await w.verify(f)).ok).toBe(false);
  });

  test("FALSIFIABLE: a verifier that trusts the header would accept the HMAC forgery; this one does not", async () => {
    const w = await world();
    const r = await token(w);
    const [, b] = r.token.split(".") as [string, string, string];
    const secret = new TextEncoder().encode(JSON.stringify(KEYS.keys[0]));
    const hs = b64u(new TextEncoder().encode(JSON.stringify({ alg: "HS256", kid: "k1", typ: "tr-session" })));
    const k = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${hs}.${b}`)));
    // naive logic: "use whatever the header says, with the published key as the secret"
    const naive = await crypto.subtle.verify("HMAC", k, sig, new TextEncoder().encode(`${hs}.${b}`));
    expect(naive).toBe(true); // so the forgery is well formed and the pinning is what stops it
    expect((await w.verify(`${hs}.${b}.${b64u(sig)}`)).ok).toBe(false);
  });

  test("a validly signed token with bad claims is refused (missing, extra, wrong types, unknown role or product)", async () => {
    const w = await world();
    const good: SessionClaims = { iss: ISS, aud: "meeting", soc: SOC, sub: ANN, jti: "d".repeat(32), iat_ms: T0, exp_ms: T0 + 5 * MIN, roles: ["organizer"] };
    const variants: unknown[] = [
      { ...good, aud: ["meeting"] }, { ...good, aud: "billing" }, { ...good, roles: [] }, { ...good, roles: ["admin"] },
      { ...good, roles: "organizer" }, { ...good, exp_ms: "soon" }, { ...good, exp_ms: null }, { ...good, soc: "" }, { ...good, jti: "short" },
      { ...good, extra: true }, { ...good, exp: 9999999999 },
    ];
    for (const v of variants) {
      expect((await w.verify(await signToken(signer, v as SessionClaims), { now: T0 + 1 })).ok).toBe(false);
    }
    expect((await w.verify(await signToken(signer, good), { now: T0 + 1 })).ok).toBe(true);
  });

  test("verification needs no private key and no store: only the public key set", async () => {
    const w = await world();
    const r = await token(w);
    const res = await checkToken({ token: r.token, keys: KEYS, issuer: ISS, audience: "meeting", society: SOC, now: T0 + 2000 });
    expect(res.ok).toBe(true);
  });
});

// ---- roles -------------------------------------------------------------------------------
describe("roles", () => {
  test("one Organizer; a second is refused", async () => {
    const store = new MemoryStore();
    expect((await bootstrapOrganizer({ store, society: SOC, person: ANN })).ok).toBe(true);
    expect(await bootstrapOrganizer({ store, society: SOC, person: BOB })).toEqual({ ok: false, reason: "organizer_exists" });
    expect(await grantRole({ store, society: SOC, actor: ANN, person: BOB, role: "organizer" })).toEqual({ ok: false, reason: "organizer_exists" });
    expect((await bootstrapOrganizer({ store, society: "other-society", person: BOB })).ok).toBe(true); // per society
  });

  test("up to 10 hosts; the 11th is refused; also in a parallel burst", async () => {
    const store = new MemoryStore();
    await bootstrapOrganizer({ store, society: SOC, person: ANN });
    for (let i = 0; i < MAX_HOSTS; i++) expect((await grantRole({ store, society: SOC, actor: ANN, person: `h${i}@example.org`, role: "host" })).ok).toBe(true);
    expect(await grantRole({ store, society: SOC, actor: ANN, person: "h10@example.org", role: "host" })).toEqual({ ok: false, reason: "host_limit" });
    const s2 = new MemoryStore({ delay: jitter });
    await bootstrapOrganizer({ store: s2, society: SOC, person: ANN });
    const rs = await Promise.all(Array.from({ length: 25 }, (_, i) => grantRole({ store: s2, society: SOC, actor: ANN, person: `p${i}@example.org`, role: "host" })));
    expect(rs.filter((r) => r.ok)).toHaveLength(MAX_HOSTS);
  });

  test("only the live Organizer can give or take roles; the Organizer role stays", async () => {
    const store = new MemoryStore();
    await bootstrapOrganizer({ store, society: SOC, person: ANN });
    await grantRole({ store, society: SOC, actor: ANN, person: BOB, role: "host" });
    expect(await grantRole({ store, society: SOC, actor: BOB, person: "c@example.org", role: "voter" })).toEqual({ ok: false, reason: "not_allowed" });
    expect(await removeRole({ store, society: SOC, actor: BOB, person: ANN, role: "organizer" })).toEqual({ ok: false, reason: "not_allowed" });
    expect(await removeRole({ store, society: SOC, actor: ANN, person: ANN, role: "organizer" })).toEqual({ ok: false, reason: "organizer_stays" });
    expect(await grantRole({ store, society: SOC, actor: ANN, person: BOB, role: "host" })).toEqual({ ok: false, reason: "already" });
    expect(await grantRole({ store, society: SOC, actor: ANN, person: BOB, role: "chair" as Role })).toEqual({ ok: false, reason: "bad_input" });
    for (const role of ["voter", "official", "signer"] as Role[]) expect((await grantRole({ store, society: SOC, actor: ANN, person: "v@example.org", role })).ok).toBe(true);
    expect(await store.getRoles(SOC, "v@example.org")).toHaveLength(3);
  });

  test("a removed role stops working at once, with the same token", async () => {
    const w = await world();
    const r = await w.login(BOB);
    if (!r.ok) throw new Error("login");
    expect((await w.verify(r.token)).ok).toBe(true);
    await removeRole({ store: w.store, society: SOC, actor: ANN, person: BOB, role: "host" });
    expect(await w.verify(r.token)).toEqual({ ok: false, reason: "no_role" });
  });

  test("a role added after sign-in is not used until the next sign-in; a role removed is dropped from the answer", async () => {
    const w = await world();
    const r = await w.login(BOB);
    if (!r.ok) throw new Error("login");
    await grantRole({ store: w.store, society: SOC, actor: ANN, person: BOB, role: "voter" });
    const a = await w.verify(r.token);
    expect(a.ok && a.roles).toEqual(["host"]);
    const r2 = await w.login(BOB, "meeting", T0 + 5 * MIN);
    if (!r2.ok) throw new Error("login");
    await removeRole({ store: w.store, society: SOC, actor: ANN, person: BOB, role: "host" });
    const b = await w.verify(r2.token, { now: T0 + 5 * MIN + 2000 });
    expect(b.ok && b.roles).toEqual(["voter"]);
  });

  test("requireAnyRole", async () => {
    const w = await world();
    const r = await w.login(BOB);
    if (!r.ok) throw new Error("login");
    expect((await w.verify(r.token, { requireAnyRole: ["host", "organizer"] })).ok).toBe(true);
    expect(await w.verify(r.token, { requireAnyRole: ["organizer"] })).toEqual({ ok: false, reason: "role_not_allowed" });
  });

  test("the live checks are required: missing or throwing callbacks mean refused", async () => {
    const w = await world();
    const r = await token(w);
    expect(await w.verify(r.token, { liveRoles: undefined as never })).toEqual({ ok: false, reason: "no_live_check" });
    expect(await w.verify(r.token, { isRevoked: undefined as never })).toEqual({ ok: false, reason: "no_live_check" });
    expect(await w.verify(r.token, { liveRoles: async () => { throw new Error("db down"); } })).toEqual({ ok: false, reason: "check_failed" });
    expect(await w.verify(r.token, { isRevoked: async () => { throw new Error("db down"); } })).toEqual({ ok: false, reason: "check_failed" });
  });

  test("FALSIFIABLE: a role check that only trusts the token snapshot would still let a removed role in", async () => {
    const w = await world();
    const r = await w.login(BOB);
    if (!r.ok) throw new Error("login");
    await removeRole({ store: w.store, society: SOC, actor: ANN, person: BOB, role: "host" });
    const snapshotOnly = await w.verify(r.token, { liveRoles: async () => r.claims.roles });
    expect(snapshotOnly.ok).toBe(true); // the weak variant lets the removed role through ...
    expect((await w.verify(r.token)).ok).toBe(false); // ... the real live check does not
  });

  test("issuing needs a live role too", async () => {
    const store = new MemoryStore();
    const none = await issueSession({ signer, issuer: ISS, audience: "meeting", society: SOC, person: ANN, now: T0, liveRoles: (s, p) => store.getRoles(s, p) });
    expect(none).toEqual({ ok: false, reason: "no_role" });
    const bad = await issueSession({ signer, issuer: ISS, audience: "billing" as Product, society: SOC, person: ANN, now: T0, liveRoles: async () => ["host"] });
    expect(bad).toEqual({ ok: false, reason: "bad_input" });
  });
});

// ---- revoke and sign-out -----------------------------------------------------------------
describe("sign-out and revoke", () => {
  test("sign-out stops that session only", async () => {
    const w = await world();
    const a = await token(w);
    const b = await w.login(ANN, "meeting", T0 + MIN);
    if (!b.ok) throw new Error("login");
    expect(await signOut({ store: w.store, token: a.token, keys: KEYS, issuer: ISS, audience: "meeting", society: SOC, now: T0 + 2000 })).toEqual({ ok: true });
    expect(await w.verify(a.token)).toEqual({ ok: false, reason: "revoked" });
    expect((await w.verify(b.token, { now: T0 + MIN + 2000 })).ok).toBe(true);
  });

  test("sign-out with a bad token does nothing", async () => {
    const w = await world();
    const a = await token(w);
    const res = await signOut({ store: w.store, token: a.token.slice(0, -3) + "AAA", keys: KEYS, issuer: ISS, audience: "meeting", society: SOC, now: T0 });
    expect(res.ok).toBe(false);
    expect(w.store.revokedJti.size).toBe(0);
  });

  test("revoke by ID", async () => {
    const w = await world();
    const a = await token(w);
    await revokeById({ store: w.store, jti: a.claims.jti, expiresAtMs: a.claims.exp_ms });
    expect(await w.verify(a.token)).toEqual({ ok: false, reason: "revoked" });
  });

  test("revoke by person: every earlier session stops, in every product; a later sign-in works", async () => {
    const w = await world();
    const m = await token(w);
    const e = await w.login(ANN, "election", T0 + 100);
    const other = await w.login(BOB, "meeting", T0 + 100);
    if (!e.ok || !other.ok) throw new Error("login");
    expect(await revokePerson({ store: w.store, person: ANN, now: T0 + 5000 })).toEqual({ ok: true });
    expect(await w.verify(m.token, { now: T0 + 6000 })).toEqual({ ok: false, reason: "revoked" });
    expect(await w.verify(e.token, { audience: "election", now: T0 + 6000 })).toEqual({ ok: false, reason: "revoked" });
    expect((await w.verify(other.token, { now: T0 + 6000 })).ok).toBe(true);
    const later = await w.login(ANN, "meeting", T0 + 10_000);
    if (!later.ok) throw new Error("login");
    expect((await w.verify(later.token, { now: T0 + 12_000 })).ok).toBe(true);
  });

  test("FALSIFIABLE: without the revocation check a signed-out token still verifies", async () => {
    const w = await world();
    const a = await token(w);
    await revokeById({ store: w.store, jti: a.claims.jti, expiresAtMs: a.claims.exp_ms });
    expect((await w.verify(a.token, { isRevoked: async () => false })).ok).toBe(true);
    expect((await w.verify(a.token)).ok).toBe(false);
  });
});

// ---- scope -------------------------------------------------------------------------------
describe("scope", () => {
  const src = join(import.meta.dir, "..", "src");
  const files = readdirSync(src).map((f) => readFileSync(join(src, f), "utf8"));

  test("no cookie is set or read anywhere in the package", () => {
    for (const t of files) expect(/cookie/i.test(t)).toBe(false);
  });

  test("no dependency, and the package does not touch the live app", () => {
    const pkg = JSON.parse(readFileSync(join(src, "..", "package.json"), "utf8"));
    expect(pkg.dependencies).toEqual({});
    for (const t of files) expect(/from "(?!\.\/|node:)/.test(t)).toBe(false);
  });

  test("wording: no second-person possessive in messages or docs", () => {
    for (const t of files) expect(/\byour\b/i.test(t)).toBe(false);
  });
});
