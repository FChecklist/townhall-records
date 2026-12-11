# Changelog

## 0.1.3 - release date: 2026-12-11 (not deployed)

Version file: `packages/signin/version.json` (commit `ac833c8`, release date 2026-12-11, `deployed: false`).

Audit fix: the sign-in code e-mail carried no mark. Every outgoing Townhall mail starts with the small mark on its first line, so the code mail now does too. The mark is the same three Devanagari characters as the app's `MAIL_MARK`; this package keeps its own copy and a test checks the two are equal. The mail stays plain text: no HTML, no attributes. The live app is unchanged.

- `requestCode` in `src/codes.ts` puts the mark on the first line of the body through `markedMailBody`.
- New test file `test/mail-mark.test.ts` (3 tests): the mark matches the app's, the body starts with the mark on its own line, and the body has no HTML tags. Package total 204 tests, all pass.

## 0.1.2 - release date: 2026-12-01 (not deployed)

Version file: `packages/signin/version.json` (commit `f0e3e93`, release date 2026-12-01, `deployed: false`).

Fail-closed fix for the rate-limit store, found before the package is wired in. The live app is unchanged.

- `requestCode` and `verifyCode` now check what `store.hit()` answers. Only a non-negative whole number counts. Anything else (undefined, NaN, a string, null, an object or array, a negative, a fraction, Infinity, a boolean) makes the call reject with an error, the same way a store failure already does. Before, every comparison with such a value was false, so the limit was silently off. In `requestCode` no code is stored and no mail is sent; in `verifyCode` no attempt is claimed.
- 25 new tests in `test/ratelimit.test.ts` (12 bad answers x both functions, plus a control). With the `src` change removed, 24 of the 25 fail (the control passes). Package total 201 tests, all pass.
- Correction to the 0.1.1 note below: it says 53 of the 58 snapshot tests fail "with the `src` changes removed". Measured again on 2026-12-01 with `bun test test/snapshot.test.ts` after restoring `packages/signin/src` to the commit before `7ccd80a` (i.e. only that commit's `src` changes removed): 53 fail, 5 pass. The same 58 tests against the 0.1.0 `src` (commit `a8cf1bc`, before both 0.1.1 fixes) give 33 fail, 25 pass; that is the figure an audit reported. Both are right for their baseline; the 0.1.1 line now names its baseline.


## 0.1.1 - release date: (blank, not deployed)

Version file: `packages/signin/version.json` (commit `7ccd80a`, release date blank until deployed).

Fail-closed fix, found before the package is wired in. The live app is unchanged.

- `checkToken` (and so `verifySession`, `signOut`) refuses with the new reason `bad_clock` when `now` is not a finite number (NaN, Infinity, undefined, null, string). Before, every time comparison was false and an expired token was accepted.
- `maxLifetimeMs` must be a finite positive number, else `bad_clock`. It can only lower the cap; it can no longer raise it above `MAX_LIFETIME_MS` (2 hours, the documented ceiling). NaN used to switch the cap off.
- `issueSession` refuses a non-finite or string `ttlMs` (Infinity was accepted; a string was concatenated into the expiry).
- Code config (`codeTtlMs`, `maxAttempts`, `windowMs`, `requestPerEmail`, `requestPerAddress`, `checkPerEmail`, `checkPerAddress`) must be finite numbers, else an error is thrown. Before, Infinity attempts or a NaN rate limit meant no limit.
- Non-finite `iat_ms` / `exp_ms` in claims were already refused (`bad_claims`); now covered by a test.
- 67 new tests in `test/clock.test.ts`; with the fixes removed 33 of them fail.
- Read once, use the snapshot: `checkToken` reads `now`, `maxLifetimeMs`, token, keys, issuer, audience and society exactly once; `verifySession`, `signOut`, `issueSession`, `revokePerson`, `requestCode`, `verifyCode` and `signIn` do the same and pass the snapshot on (signIn gives one `now` to both steps). Before, an object whose getter answered with a finite number first and NaN, undefined or a string later got `ok: true` for an expired or over-long token.
- `liveRoles` must return a real array of known roles. A string (`"voter"`), an object with `includes()`, an array-like, a Set or an array with an unknown entry is refused: `verifySession` answers `check_failed`, `issueSession` answers `bad_input`. `isRevoked` must answer with a boolean, else `check_failed`.
- 58 new tests in `test/snapshot.test.ts` (getter objects for each function, expired and over-long tokens, bad `liveRoles` values). With the `src` of commit `7ccd80a` removed (restored to its parent `87b504c`), 53 of the 58 fail, measured by running `bun test test/snapshot.test.ts` (against the 0.1.0 `src` it is 33 of 58; the rest are controls or were already safe). Package total 176 tests, all pass.


## 0.1.0 - release date: (blank, not deployed)

Version file: `packages/signin/version.json` (commit `a8cf1bc`, release date blank until deployed).

First slice of the shared sign-in (TR-2). A new package; the live app's sign-in is unchanged.

- Request and check a 6-digit code for an e-mail ID: salted scrypt hash, 10-minute default expiry, attempts counted atomically BEFORE the check, rate limits per e-mail ID and per address, same answer for known and unknown IDs. Store and mail sender are interfaces; no real sender.
- Session token signed with ES256 (WebCrypto): issuer, one audience (a product), society, person, unique ID, key ID, short expiry, role snapshot. Public key set and a verify function that needs no private key. Algorithm pinned in code.
- Roles per society (organizer, host, voter, official, signer): one Organizer, up to 10 hosts, atomic in the store. Verification requires live role and revocation callbacks. Sign-out by session and by person.
- No cookie set. In-memory store for tests with a documented atomicity contract. No D1 store (listed as open in `docs/SIGNIN.md`).
- 50 tests with fixed clocks, including three falsifiability tests (racy attempt counter, header-trusting verifier, snapshot-only role check).
- No dependencies (built-in `node:crypto` and WebCrypto only).
