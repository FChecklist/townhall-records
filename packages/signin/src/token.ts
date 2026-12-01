// Session tokens: compact "header.payload.signature", ES256 (ECDSA P-256 + SHA-256) via WebCrypto only.
// The algorithm is FIXED in this file. Nothing read from a token ever chooses an algorithm or a key type.
import { PRODUCTS, ROLES, type Product, type PublicJwk, type PublicKeySet, type Role, type SessionClaims } from "./types";
import { validSociety } from "./util";

export const ALG = "ES256";
export const TYP = "tr-session";
export const MAX_TOKEN_CHARS = 4096;
/** The verifier refuses any token that lives longer than this, even if it is correctly signed. */
export const MAX_LIFETIME_MS = 2 * 60 * 60_000;
export const DEFAULT_TTL_MS = 30 * 60_000;

const ECDSA = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

export function b64u(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Strict decode: only the canonical form is accepted (so one token has one spelling). */
export function unb64u(s: string): Uint8Array<ArrayBuffer> | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return undefined;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
    const out = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return b64u(out) === s ? out : undefined;
  } catch { return undefined; }
}

export interface KeyPairJwk { kid: string; privateJwk: JsonWebKey; publicJwk: PublicJwk }

/**
 * Make a fresh key pair (for tests and set-up tools). The private half goes to the caller's secret
 * store; it is never written anywhere by this package, and must never be put in the repository.
 */
export async function generateSigningKey(kid: string): Promise<KeyPairJwk> {
  const pair = (await crypto.subtle.generateKey(ECDSA, true, ["sign", "verify"])) as CryptoKeyPair;
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { kid, privateJwk, publicJwk: toPublicJwk(privateJwk, kid) };
}

/** The public part of a private JWK (the private number `d` is dropped). */
export function toPublicJwk(jwk: JsonWebKey, kid: string): PublicJwk {
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || typeof jwk.x !== "string" || typeof jwk.y !== "string") {
    throw new Error("key must be an EC P-256 JWK");
  }
  return { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, kid, alg: ALG, use: "sig" };
}

/** The published key set: public keys only. A product fetches this and needs nothing secret. */
export function publishKeySet(keys: { kid: string; publicJwk: PublicJwk }[]): PublicKeySet {
  return { keys: keys.map((k) => toPublicJwk(k.publicJwk as unknown as JsonWebKey, k.kid)) };
}

export async function signToken(p: { kid: string; privateJwk: JsonWebKey }, claims: SessionClaims): Promise<string> {
  if (p.privateJwk.kty !== "EC" || p.privateJwk.crv !== "P-256" || typeof p.privateJwk.d !== "string") {
    throw new Error("signing key must be an EC P-256 private JWK");
  }
  const key = await crypto.subtle.importKey("jwk", { ...p.privateJwk, key_ops: ["sign"], ext: true }, ECDSA, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ alg: ALG, kid: p.kid, typ: TYP })));
  const body = b64u(enc.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign(SIGN, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}

export type TokenFailure =
  | "malformed" | "bad_header" | "unknown_key" | "bad_signature" | "bad_claims"
  | "wrong_issuer" | "wrong_audience" | "wrong_society" | "expired" | "not_yet_valid" | "too_long_lived"
  | "bad_clock"; // `now` (or the lifetime cap) was not a usable finite number: refused, never guessed

export type TokenCheck = { ok: true; claims: SessionClaims } | { ok: false; reason: TokenFailure };

function parseJson(bytes: Uint8Array): Record<string, unknown> | undefined {
  try {
    const v = JSON.parse(dec.decode(bytes));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch { return undefined; }
}
const sameKeys = (o: object, keys: string[]) => {
  const k = Object.keys(o).sort();
  return k.length === keys.length && [...keys].sort().every((x, i) => x === k[i]);
};

async function importPublic(j: PublicJwk): Promise<CryptoKey | undefined> {
  // Strict: only a public EC P-256 key. A key that carries private material, or any other type, is refused.
  const o = j as unknown as Record<string, unknown>;
  if (o.kty !== "EC" || o.crv !== "P-256" || typeof o.x !== "string" || typeof o.y !== "string" || "d" in o) return undefined;
  try {
    return await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: o.x, y: o.y, ext: true }, ECDSA, false, ["verify"]);
  } catch { return undefined; }
}

/** Check signature and claims. No private key needed. Live role / revocation checks are in session.ts. */
export async function checkToken(p: {
  token: string; keys: PublicKeySet; issuer: string; audience: Product; society: string; now: number; maxLifetimeMs?: number;
}): Promise<TokenCheck> {
  const bad = (reason: TokenFailure): TokenCheck => ({ ok: false, reason });
  // Every caller value is read EXACTLY ONCE here. A getter may answer differently each time; only these locals are used below.
  const now: unknown = p.now, cap: unknown = p.maxLifetimeMs;
  const token: unknown = p.token, keys: unknown = p.keys;
  const issuer: unknown = p.issuer, audience: unknown = p.audience, society: unknown = p.society;
  // A clock that is not a finite number makes every time comparison false, so an expired token would pass.
  if (typeof now !== "number" || !Number.isFinite(now)) return bad("bad_clock");
  // The caller may only LOWER the cap; it never goes above MAX_LIFETIME_MS (documented as the verifier's ceiling).
  if (cap !== undefined && (typeof cap !== "number" || !Number.isFinite(cap) || cap <= 0)) return bad("bad_clock");
  const lifetimeCap = Math.min(cap ?? MAX_LIFETIME_MS, MAX_LIFETIME_MS);
  if (typeof token !== "string" || token.length > MAX_TOKEN_CHARS) return bad("malformed");
  const parts = token.split(".");
  if (parts.length !== 3) return bad("malformed");
  const [h, b, s] = parts as [string, string, string];
  const hb = unb64u(h), bb = unb64u(b), sb = unb64u(s);
  if (!hb || !bb || !sb) return bad("malformed");

  const head = parseJson(hb);
  // The header must be exactly {alg, kid, typ}, and alg must be the one value this code supports.
  if (!head || !sameKeys(head, ["alg", "kid", "typ"]) || head.alg !== ALG || head.typ !== TYP || typeof head.kid !== "string") {
    return bad("bad_header");
  }
  const keyList: unknown = (keys as PublicKeySet | undefined)?.keys;
  const jwk = Array.isArray(keyList) ? (keyList as PublicJwk[]).find((k) => k && k.kid === head.kid) : undefined;
  if (!jwk) return bad("unknown_key");
  const key = await importPublic(jwk);
  if (!key) return bad("unknown_key");
  if (sb.length !== 64) return bad("bad_signature");
  let valid = false;
  try { valid = await crypto.subtle.verify(SIGN, key, sb, enc.encode(`${h}.${b}`)); } catch { valid = false; }
  if (!valid) return bad("bad_signature");

  // Only a correctly signed payload is looked at from here on.
  const c = parseJson(bb);
  if (!c || !sameKeys(c, ["iss", "aud", "soc", "sub", "jti", "iat_ms", "exp_ms", "roles"])) return bad("bad_claims");
  if (typeof c.iss !== "string" || typeof c.sub !== "string" || typeof c.jti !== "string" || c.jti.length < 16) return bad("bad_claims");
  if (typeof c.aud !== "string" || !(PRODUCTS as readonly string[]).includes(c.aud)) return bad("bad_claims");
  if (!validSociety(c.soc)) return bad("bad_claims");
  if (!Number.isFinite(c.iat_ms) || !Number.isFinite(c.exp_ms) || typeof c.iat_ms !== "number" || typeof c.exp_ms !== "number") return bad("bad_claims");
  if (!Array.isArray(c.roles) || c.roles.length === 0 || !c.roles.every((r) => (ROLES as readonly string[]).includes(r as string))) return bad("bad_claims");
  const claims = c as unknown as SessionClaims;

  if (claims.iss !== issuer) return bad("wrong_issuer");
  if (claims.aud !== audience) return bad("wrong_audience");
  if (claims.soc !== society) return bad("wrong_society");
  if (claims.exp_ms - claims.iat_ms > lifetimeCap || claims.exp_ms <= claims.iat_ms) return bad("too_long_lived");
  if (now < claims.iat_ms) return bad("not_yet_valid");
  if (now >= claims.exp_ms) return bad("expired");
  return { ok: true, claims };
}

