import { verifyCode } from "./codes";
import { checkToken, DEFAULT_TTL_MS, signToken, type TokenFailure } from "./token";
import { PRODUCTS, ROLES, type Product, type PublicKeySet, type Role, type SessionClaims, type SigninConfig, type SigninStore } from "./types";
import { normaliseEmail, randomId, validSociety } from "./util";

export interface Signer { kid: string; privateJwk: JsonWebKey }
export type LiveRoles = (society: string, person: string) => Promise<readonly Role[]>;
export type IsRevoked = (jti: string, person: string, issuedAtMs: number) => Promise<boolean>;

/** The two live checks a product must supply. Both are required: a token alone is never enough. */
export const liveChecksFrom = (store: SigninStore) => ({
  liveRoles: ((s, p) => store.getRoles(s, p)) as LiveRoles,
  isRevoked: ((j, p, i) => store.isRevoked(j, p, i)) as IsRevoked,
});

/** A real array whose every entry is a known role, copied once; anything else (string, object with includes()) is refused. */
function realRoles(v: unknown): Role[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const copy: unknown[] = [...v];
  return copy.every((r) => typeof r === "string" && (ROLES as readonly string[]).includes(r)) ? (copy as Role[]) : undefined;
}

export type IssueAnswer =
  | { ok: true; token: string; claims: SessionClaims }
  | { ok: false; reason: "bad_input" | "no_role" };

/** Make a token for a person who has already proved the e-mail ID (see signIn). One product per token. */
export async function issueSession(p: {
  signer: Signer; issuer: string; audience: Product; society: string; person: string; now: number;
  liveRoles: LiveRoles; ttlMs?: number;
}): Promise<IssueAnswer> {
  // Each caller value is read once; only these locals are used from here on (a getter may answer differently each time).
  const now: unknown = p.now, ttlRaw: unknown = p.ttlMs, society: unknown = p.society, audience: unknown = p.audience;
  const issuer: unknown = p.issuer, signer = p.signer, liveRoles = p.liveRoles;
  const person = normaliseEmail(p.person);
  const ttl = ttlRaw ?? DEFAULT_TTL_MS;
  if (!person || !validSociety(society) || typeof audience !== "string" || !(PRODUCTS as readonly string[]).includes(audience)
    || typeof issuer !== "string" || !issuer || typeof now !== "number" || !Number.isFinite(now)
    || typeof ttl !== "number" || !Number.isFinite(ttl) || !(ttl > 0) || typeof liveRoles !== "function") return { ok: false, reason: "bad_input" };
  const roles = realRoles(await liveRoles(society, person));
  if (!roles) return { ok: false, reason: "bad_input" };
  if (roles.length === 0) return { ok: false, reason: "no_role" };
  const claims: SessionClaims = {
    iss: issuer, aud: audience as Product, soc: society, sub: person, jti: randomId(),
    iat_ms: now, exp_ms: now + ttl, roles,
  };
  return { ok: true, token: await signToken(signer, claims), claims };
}

export type SignInAnswer =
  | { ok: true; token: string; claims: SessionClaims }
  | { ok: false; reason: "not_accepted" | "slow_down" | "no_role" | "bad_input"; message: string };

/** Check the code, then issue a token for one product and one society. */
export async function signIn(p: {
  store: SigninStore; signer: Signer; issuer: string; audience: Product; society: string;
  email: string; code: string; address: string; now: number; ttlMs?: number; config?: Partial<SigninConfig>;
}): Promise<SignInAnswer> {
  // One snapshot of the clock, ttl and config feeds BOTH steps (a getter could answer differently on a second read).
  const now: unknown = p.now, ttlMs: unknown = p.ttlMs, config = p.config;
  const c = await verifyCode({ store: p.store, email: p.email, code: p.code, address: p.address, now: now as number, config });
  if (!c.ok) return c;
  const r = await issueSession({
    signer: p.signer, issuer: p.issuer, audience: p.audience, society: p.society, person: c.email, now: now as number,
    ttlMs: ttlMs as number | undefined, liveRoles: (s, x) => p.store.getRoles(s, x),
  });
  if (!r.ok) {
    return { ok: false, reason: r.reason, message: r.reason === "no_role" ? "This e-mail ID has no role in this society." : "The society or product was not understood." };
  }
  return r;
}

export type VerifyFailure = TokenFailure | "no_live_check" | "check_failed" | "revoked" | "no_role" | "role_not_allowed";
export type VerifyAnswer =
  | { ok: true; claims: SessionClaims; roles: Role[] } // roles = the live roles that the token also carried
  | { ok: false; reason: VerifyFailure };

/**
 * What a product calls on each request. Needs only the public key set. Order: signature and claims
 * first, then the LIVE role check and the revocation check. A callback that throws means refused.
 * `roles` in the answer are the roles the person has right now AND that the token carried: a role
 * added later needs a new sign-in, a role removed stops at once.
 */
export async function verifySession(p: {
  token: string; keys: PublicKeySet; issuer: string; audience: Product; society: string; now: number;
  liveRoles: LiveRoles; isRevoked: IsRevoked; requireAnyRole?: readonly Role[]; maxLifetimeMs?: number;
}): Promise<VerifyAnswer> {
  // Each caller value is read once; the snapshot is what checkToken sees too.
  const liveRoles: unknown = p.liveRoles, isRevoked: unknown = p.isRevoked;
  const requireAny: unknown = p.requireAnyRole;
  if (typeof liveRoles !== "function" || typeof isRevoked !== "function") return { ok: false, reason: "no_live_check" };
  const t = await checkToken({
    token: p.token, keys: p.keys, issuer: p.issuer, audience: p.audience, society: p.society, now: p.now, maxLifetimeMs: p.maxLifetimeMs,
  });
  if (!t.ok) return t;
  const c = t.claims;
  let liveRaw: unknown, revoked: unknown;
  try {
    [liveRaw, revoked] = await Promise.all([(liveRoles as LiveRoles)(c.soc, c.sub), (isRevoked as IsRevoked)(c.jti, c.sub, c.iat_ms)]);
  } catch { return { ok: false, reason: "check_failed" }; }
  const live = realRoles(liveRaw); // not a real array of known roles: refused, never guessed
  if (!live || typeof revoked !== "boolean") return { ok: false, reason: "check_failed" };
  if (revoked) return { ok: false, reason: "revoked" };
  const roles = c.roles.filter((r) => live.includes(r));
  if (roles.length === 0) return { ok: false, reason: "no_role" };
  if (requireAny !== undefined) {
    if (!Array.isArray(requireAny)) return { ok: false, reason: "role_not_allowed" };
    const need: unknown[] = [...requireAny];
    if (!need.some((r) => roles.includes(r as Role))) return { ok: false, reason: "role_not_allowed" };
  }
  return { ok: true, claims: c, roles };
}

/** Sign out one session. Works on a token whose signature checks out; otherwise there is nothing to revoke. */
export async function signOut(p: {
  store: SigninStore; token: string; keys: PublicKeySet; issuer: string; audience: Product; society: string; now: number;
}): Promise<{ ok: boolean }> {
  const t = await checkToken({
    token: p.token, keys: p.keys, issuer: p.issuer, audience: p.audience, society: p.society, now: p.now,
  });
  if (!t.ok) return { ok: false };
  await p.store.revokeSession(t.claims.jti, t.claims.exp_ms);
  return { ok: true };
}

/** Sign out by session ID (for an Organizer's screen or a support tool; the caller decides who may). */
export async function revokeById(p: { store: SigninStore; jti: string; expiresAtMs: number }): Promise<void> {
  await p.store.revokeSession(p.jti, p.expiresAtMs);
}

/** Sign out everywhere for one person: every session issued up to `now` stops working. Later sign-ins are fine. */
export async function revokePerson(p: { store: SigninStore; person: string; now: number }): Promise<{ ok: boolean }> {
  const now: unknown = p.now;
  const person = normaliseEmail(p.person);
  if (!person || typeof now !== "number" || !Number.isFinite(now)) return { ok: false };
  await p.store.revokePerson(person, now);
  return { ok: true };
}
