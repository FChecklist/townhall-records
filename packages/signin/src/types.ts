// Types for the signin module. No dependencies.

export const PRODUCTS = ["voter-list", "attendance", "meeting", "election", "records"] as const;
export type Product = (typeof PRODUCTS)[number];

export const ROLES = ["organizer", "host", "voter", "official", "signer"] as const;
export type Role = (typeof ROLES)[number];

/** One Organizer per society, up to this many hosts. */
export const MAX_HOSTS = 10;

/** A pending 6-digit code for one e-mail ID. The code itself is never stored. */
export interface Challenge {
  email: string; // normalised e-mail ID
  salt: string; // random, hex
  hash: string; // scrypt(code, salt), hex
  expiresAt: number; // ms since epoch
  attempts: number; // attempts claimed so far (counted BEFORE the code is checked)
  maxAttempts: number;
}

export type AttemptClaim = { granted: true; challenge: Challenge } | { granted: false };
export type AssignResult = "ok" | "already" | "organizer_exists" | "host_limit";

/**
 * Storage the caller provides. Every method below is ONE atomic step. In a database that means
 * one statement or one transaction; never a read followed by a separate write.
 */
export interface SigninStore {
  /** Store the challenge for challenge.email; replaces an earlier one for the same e-mail ID. */
  putChallenge(c: Challenge): Promise<void>;
  /**
   * ATOMIC, called BEFORE the code is checked. If a challenge exists for the e-mail ID and
   * attempts < maxAttempts: add 1 to attempts and return { granted: true, challenge } (the
   * challenge as stored after adding). Otherwise change nothing and return { granted: false }.
   * (SQL idea: UPDATE ... SET attempts = attempts + 1 WHERE email = ? AND attempts < max_attempts
   * RETURNING ..., granted when exactly one row changed.) A slot is never given back.
   * Then N parallel guesses can test at most maxAttempts codes.
   */
  claimAttempt(email: string): Promise<AttemptClaim>;
  /**
   * ATOMIC: delete the challenge only if it still exists AND its hash equals `hash`. Returns true
   * for exactly one caller; a second use of the same code, or a parallel one, gets false.
   */
  consumeChallenge(email: string, hash: string): Promise<boolean>;
  /**
   * ATOMIC: add 1 to the counter for `key` in the fixed window that contains `now`
   * (window = floor(now / windowMs)) and return the new count. Never read-then-write.
   */
  hit(key: string, now: number, windowMs: number): Promise<number>;
  /**
   * ATOMIC check-and-write. Rules: "already" if the person has the role; for "organizer":
   * "organizer_exists" if the society has one (another person); for "host": "host_limit" if the
   * society already has MAX_HOSTS hosts. Otherwise write and return "ok".
   */
  assignRole(society: string, person: string, role: Role): Promise<AssignResult>;
  removeRole(society: string, person: string, role: Role): Promise<boolean>;
  getRoles(society: string, person: string): Promise<Role[]>;
  /** Sign-out by session ID. `expiresAtMs` lets a store forget the entry later. */
  revokeSession(jti: string, expiresAtMs: number): Promise<void>;
  /** Sign-out everywhere for one person: sessions issued at or before `atMs` stop working. */
  revokePerson(person: string, atMs: number): Promise<void>;
  isRevoked(jti: string, person: string, issuedAtMs: number): Promise<boolean>;
}

export interface MailMessage { to: string; subject: string; body: string }
/** The caller's sender. This package never sends anything itself. */
export interface MailSender { send(m: MailMessage): Promise<void> }

export interface SigninConfig {
  codeTtlMs: number; // how long a code works
  maxAttempts: number; // wrong guesses allowed per code
  windowMs: number; // rate-limit window
  requestPerEmail: number; // code requests per e-mail ID per window
  requestPerAddress: number; // code requests per address per window
  checkPerEmail: number; // code checks per e-mail ID per window
  checkPerAddress: number; // code checks per address per window
}

export const DEFAULT_CONFIG: SigninConfig = {
  codeTtlMs: 10 * 60_000,
  maxAttempts: 5,
  windowMs: 10 * 60_000,
  requestPerEmail: 3,
  requestPerAddress: 10,
  checkPerEmail: 10,
  checkPerAddress: 30,
};

export interface PublicJwk {
  kty: "EC"; crv: "P-256"; x: string; y: string; kid: string; alg: "ES256"; use: "sig";
}
export interface PublicKeySet { keys: PublicJwk[] }

/** The signed claims. Times are milliseconds (named *_ms so a generic library never misreads them). */
export interface SessionClaims {
  iss: string;
  aud: Product;
  soc: string; // society
  sub: string; // person (normalised e-mail ID)
  jti: string; // unique session ID
  iat_ms: number;
  exp_ms: number;
  roles: Role[]; // snapshot at sign-in; the live check decides
}
