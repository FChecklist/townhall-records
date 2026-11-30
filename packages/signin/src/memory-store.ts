import { MAX_HOSTS, type AssignResult, type AttemptClaim, type Challenge, type Role, type SigninStore } from "./types";

/**
 * In-memory store for tests.
 *
 * ATOMICITY CONTRACT: each method does its whole decide-and-write step synchronously, with no
 * `await` inside it, so no other call can run in between. The optional `delay` only waits BEFORE
 * the step starts (to mix up the order of parallel callers in tests); it never splits a step.
 * A real store must give the same guarantee with one conditional statement or one transaction.
 * Nothing is ever pruned here; a real store should drop old windows and expired entries.
 */
export class MemoryStore implements SigninStore {
  challenges = new Map<string, Challenge>();
  counters = new Map<string, number>();
  roles = new Map<string, Set<Role>>(); // key: society, NUL, person
  revokedJti = new Map<string, number>();
  revokedPerson = new Map<string, number>();
  claimsGranted = 0;

  constructor(private opts: { delay?: () => Promise<void> } = {}) {}
  private async wait() { if (this.opts.delay) await this.opts.delay(); }
  private key = (society: string, person: string) => `${society}\u0000${person}`;

  async putChallenge(c: Challenge) { await this.wait(); this.challenges.set(c.email, { ...c }); }

  async claimAttempt(email: string): Promise<AttemptClaim> {
    await this.wait();
    const c = this.challenges.get(email);
    if (!c || c.attempts >= c.maxAttempts) return { granted: false };
    c.attempts += 1;
    this.claimsGranted += 1;
    return { granted: true, challenge: { ...c } };
  }

  async consumeChallenge(email: string, hash: string) {
    await this.wait();
    const c = this.challenges.get(email);
    if (!c || c.hash !== hash) return false;
    this.challenges.delete(email);
    return true;
  }

  async hit(key: string, now: number, windowMs: number) {
    await this.wait();
    const k = `${key}\u0000${Math.floor(now / windowMs)}`;
    const n = (this.counters.get(k) ?? 0) + 1;
    this.counters.set(k, n);
    return n;
  }

  async assignRole(society: string, person: string, role: Role): Promise<AssignResult> {
    await this.wait();
    const mine = this.roles.get(this.key(society, person));
    if (mine?.has(role)) return "already";
    let organizers = 0, hosts = 0;
    for (const [k, set] of this.roles) {
      if (!k.startsWith(`${society}\u0000`)) continue;
      if (set.has("organizer")) organizers++;
      if (set.has("host")) hosts++;
    }
    if (role === "organizer" && organizers >= 1) return "organizer_exists";
    if (role === "host" && hosts >= MAX_HOSTS) return "host_limit";
    const set = mine ?? new Set<Role>();
    set.add(role);
    this.roles.set(this.key(society, person), set);
    return "ok";
  }

  async removeRole(society: string, person: string, role: Role) {
    await this.wait();
    const set = this.roles.get(this.key(society, person));
    return set ? set.delete(role) : false;
  }

  async getRoles(society: string, person: string) {
    await this.wait();
    return [...(this.roles.get(this.key(society, person)) ?? [])];
  }

  async revokeSession(jti: string, expiresAtMs: number) { await this.wait(); this.revokedJti.set(jti, expiresAtMs); }
  async revokePerson(person: string, atMs: number) {
    await this.wait();
    this.revokedPerson.set(person, Math.max(atMs, this.revokedPerson.get(person) ?? 0));
  }
  async isRevoked(jti: string, person: string, issuedAtMs: number) {
    await this.wait();
    if (this.revokedJti.has(jti)) return true;
    const cut = this.revokedPerson.get(person);
    return cut !== undefined && issuedAtMs <= cut;
  }
}
