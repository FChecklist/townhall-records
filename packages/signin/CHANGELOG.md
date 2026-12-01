# Changelog

## 0.1.1 - release date: (blank, not deployed)

Version file: `packages/signin/version.json` (commit `87b504c`, release date blank until deployed).

Fail-closed fix, found before the package is wired in. The live app is unchanged.

- `checkToken` (and so `verifySession`, `signOut`) refuses with the new reason `bad_clock` when `now` is not a finite number (NaN, Infinity, undefined, null, string). Before, every time comparison was false and an expired token was accepted.
- `maxLifetimeMs` must be a finite positive number, else `bad_clock`. It can only lower the cap; it can no longer raise it above `MAX_LIFETIME_MS` (2 hours, the documented ceiling). NaN used to switch the cap off.
- `issueSession` refuses a non-finite or string `ttlMs` (Infinity was accepted; a string was concatenated into the expiry).
- Code config (`codeTtlMs`, `maxAttempts`, `windowMs`, `requestPerEmail`, `requestPerAddress`, `checkPerEmail`, `checkPerAddress`) must be finite numbers, else an error is thrown. Before, Infinity attempts or a NaN rate limit meant no limit.
- Non-finite `iat_ms` / `exp_ms` in claims were already refused (`bad_claims`); now covered by a test.
- 67 new tests in `test/clock.test.ts`; with the fixes removed 33 of them fail.
- Read once, use the snapshot: `checkToken` reads `now`, `maxLifetimeMs`, token, keys, issuer, audience and society exactly once; `verifySession`, `signOut`, `issueSession`, `revokePerson`, `requestCode`, `verifyCode` and `signIn` do the same and pass the snapshot on (signIn gives one `now` to both steps). Before, an object whose getter answered with a finite number first and NaN, undefined or a string later got `ok: true` for an expired or over-long token.
- `liveRoles` must return a real array of known roles. A string (`"voter"`), an object with `includes()`, an array-like, a Set or an array with an unknown entry is refused: `verifySession` answers `check_failed`, `issueSession` answers `bad_input`. `isRevoked` must answer with a boolean, else `check_failed`.
- 58 new tests in `test/snapshot.test.ts` (getter objects for each function, expired and over-long tokens, bad `liveRoles` values). With the `src` changes removed, 53 of the 58 fail (the other 5 are controls or were already safe). Package total 176 tests, all pass.


## 0.1.0 - release date: (blank, not deployed)

Version file: `packages/signin/version.json` (commit `a8cf1bc`, release date blank until deployed).

First slice of the shared sign-in (TR-2). A new package; the live app's sign-in is unchanged.

- Request and check a 6-digit code for an e-mail ID: salted scrypt hash, 10-minute default expiry, attempts counted atomically BEFORE the check, rate limits per e-mail ID and per address, same answer for known and unknown IDs. Store and mail sender are interfaces; no real sender.
- Session token signed with ES256 (WebCrypto): issuer, one audience (a product), society, person, unique ID, key ID, short expiry, role snapshot. Public key set and a verify function that needs no private key. Algorithm pinned in code.
- Roles per society (organizer, host, voter, official, signer): one Organizer, up to 10 hosts, atomic in the store. Verification requires live role and revocation callbacks. Sign-out by session and by person.
- No cookie set. In-memory store for tests with a documented atomicity contract. No D1 store (listed as open in `docs/SIGNIN.md`).
- 50 tests with fixed clocks, including three falsifiability tests (racy attempt counter, header-trusting verifier, snapshot-only role check).
- No dependencies (built-in `node:crypto` and WebCrypto only).
