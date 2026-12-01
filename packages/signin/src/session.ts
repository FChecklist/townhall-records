import { verifyCode } from "./codes";
import { checkToken, DEFAULT_TTL_MS, signToken, type TokenFailure } from "./token";
import { PRODUCTS, type Product, type PublicKeySet, type Role, type SessionClaims, type SigninConfig, type SigninStore } from "./types";
import { normaliseEmail, randomId, validSociety } from "./util";

export interface Signer { kid: string; privateJwk: JsonWebKey }
export type LiveRoles = (society: string, person: string) => Promise<readonly Role[]>;
export type IsRevoked = (jti: string, person: string, issuedAtMs: number) => Promise<boolean>;

/** The two live checks a product must supply. Both are required: a token alone is never enough. */
export const liveChecksFrom = (store: SigninStore) => ({
  liveRoles: ((s, p) => store.getRoles(s, p)) as LiveRoles,
  isRevoked: ((j, p, i) => store.isRevoked(j, p, i)) as IsRevoked,
});

export type IssueAnswer =
  | { ok: true; token: string; claims: SessionClaims }
  | { ok: false; reason: "bad_input" | "no_role" };

/** Make a token for a person who has already proved the e-mail ID (see signIn). One product per token. */
export async function issueSession(p: {
  signer: Signer; issuer: string; audience: Product; society: string; person: string; now: number;
  liveRoles: LiveRoles; ttlMs?: number;
}): Promise<IssueAnswer> {
  const person = normaliseEmail(p.person);
  const ttl = p.ttlMs ?? DEFAULT_TTL_MS;
  if (!person || !validSociety(p.society) || !(PRODUCTS as readonly string[]).includes(p.audience)
    || !p.issuer || !Number.isFinite(p.now) || typeof ttl !== "number" || !Number.isFinite(ttl) || !(ttl > 0)) return { ok: false, reason: "bad_input" };
  const roles = [...(await p.liveRoles(p.society, person))];
  if (roles.length === 0) return { ok: false, reason: "no_role" };
  const claims: SessionClaims = {
    iss: p.issuer, aud: p.audience, soc: p.society, sub: person, jti: randomId(),
    iat_ms: p.now, exp_ms: p.now + ttl, roles,
  };
  return { ok: true, token: await signToken(p.signer, claims), claims };
}

export type SignInAnswer =
  | { ok: true; token: string; claims: SessionClaims }
  | { ok: false; reason: "not_accepted" | "slow_down" | "no_role" | "bad_input"; message: string };

/** Check the code, then issue a token for one product and one society. */
export async function signIn(p: {
  store: SigninStore; signer: Signer; issuer: string; audience: Product; society: string;
  email: string; code: string; address: string; now: number; ttlMs?: number; config?: Partial<SigninConfig>;
}): Promise<SignInAnswer> {
  const c = await verifyCode(p);
  if (!c.ok) return c;
  const r = await issueSession({ ...p, person: c.email, liveRoles: (s, x) => p.store.getRoles(s, x) });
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
  if (typeof p.liveRoles !== "function" || typeof p.isRevoked !== "function") return { ok: false, reason: "no_live_check" };
  const t = await checkToken(p);
  if (!t.ok) return t;
  const c = t.claims;
  let live: readonly Role[], revoked: boolean;
  try {
    [live, revoked] = await Promise.all([p.liveRoles(c.soc, c.sub), p.isRevoked(c.jti, c.sub, c.iat_ms)]);
  } catch { return { ok: false, reason: "check_failed" }; }
  if (revoked) return { ok: false, reason: "revoked" };
  const roles = c.roles.filter((r) => live.includes(r));
  if (roles.length === 0) return { ok: false, reason: "no_role" };
  if (p.requireAnyRole && !p.requireAnyRole.some((r) => roles.includes(r))) return { ok: false, reason: "role_not_allowed" };
  return { ok: true, claims: c, roles };
}

/** Sign out one session. Works on a token whose signature checks out; otherwise there is nothing to revoke. */
export async function signOut(p: {
  store: SigninStore; token: string; keys: PublicKeySet; issuer: string; audience: Product; society: string; now: number;
}): Promise<{ ok: boolean }> {
  const t = await checkToken(p);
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
  const person = normaliseEmail(p.person);
  if (!person || !Number.isFinite(p.now)) return { ok: false };
  await p.store.revokePerson(person, p.now);
  return { ok: true };
}
