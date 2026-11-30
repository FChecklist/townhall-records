# Changelog

## 0.6.1 - release date: (blank, not deployed)

Security fix: the wrong-code limit was not strict under parallel guesses (the attempt was counted after the code was checked, so a burst could test more than `maxAttempts` codes).

- New store operation `claimAttempt(tokenHash)` replaces `addWrongAttempt`. It is called BEFORE the code is checked and must be one atomic conditional update; contract documented in `src/types.ts` and the README. N parallel guesses can now test at most `maxAttempts` codes. A correct code within the limit still works.
- The slot is never given back (not after an error while checking either).
- Locked is derived: a pending invitation with `attempts >= maxAttempts` is locked (no separate lock write, so a correct guess already in flight can finish).
- Checked for the same race, found sound (atomic store steps), no change: same link signed twice in parallel, sign vs decline on one link, threshold counting under parallel signs. No resend / new-code function exists in the package, so no counter reset to bound.
- Breaking for store implementers: implement `claimAttempt`, drop `addWrongAttempt`.
- 7 tests added (parallel calls, store with artificial async delays): 3 red on the old code, 4 are guards that pass on both.

## 0.6.0 - release date: (blank, not deployed)

First version of the shared signoff module (TR-5).

- Request signatures on a document from named people by e-mail link plus 6-digit code.
- Hash-chained signature rows, threshold (N of M) to FINAL, decline, replay and stale-document refusal.
- Chain verification (edited, removed, reordered rows) and a plain-words report.
- In-memory store for tests; the module returns messages and never sends them.
- No dependencies (only built-in `node:crypto`).

### Audit round 1 fixes (still 0.6.0, no release date)

- Threshold is now enforced atomically: `SignoffStore.appendRow` decides (already FINAL?) and writes in one step and sets FINAL itself; `setStatus` was removed from the store interface. Parallel signers can no longer record more than N signatures.
- New store operation `releaseInvitation`: if the row cannot be written, or a bad `now` is given, the signer's link is not burned. `now` is validated before anything is claimed.
- `ttlMs` must be finite and above zero; `now` must be finite when creating a request.
- Code proof: own random salt per invitation (was one per request) and scrypt from `node:crypto` (was one SHA-256). `hashCode` is now async.
- Type check: `tsc --noEmit -p tsconfig.json` reports 0 errors (was 74).
- `bun.lock` updated so `bun install --frozen-lockfile` works.
- README states that the head hash and row count must be kept somewhere else.

### Tests

60 tests in `test/signoff.test.ts`, all green on the finished code (42 from the first version, 18 added for the audit fixes; 12 of the 18 were red on the old code first).
The repo had no tests before this change (empty repo, 0 test files), so 0 pass / 0 fail before, 60 pass / 0 fail after.

### Break-on-purpose check (one rule at a time, then reverted; done on the first 42 tests, before the audit fixes)

Each line: the change made, and which tests went red. After each, the file was restored and the suite was green again (42 pass at that time).

| # | Rule broken | Tests red |
|---|-------------|-----------|
| 1 | Row hash ignores the time | 1: edited row is found |
| 2 | Chain does not check the link to the previous row | 1: re-hashed edited row (verifyChain alone) |
| 3 | Chain does not check row numbers | 1: skipped row number (verifyChain alone) |
| 4 | Chain ignores the recorded head | 1: cut-off last row (verifyChain alone) |
| 5 | Someone else's e-mail accepted | 3 |
| 6 | "Already used" claim always succeeds (replay) | 1: two at the same moment |
| 7 | Expiry ignored | 1 |
| 8 | No lock after too many wrong codes | 2 |
| 9 | Stale fingerprint accepted | 1 |
| 10 | Threshold off by one (needs N+1) | 4 |
| 11 | Decline recorded as a signature | 3 |
| 12 | Any code accepted | 4 |
| 13 | Code stored in clear | 24 |
| 14 | Same salt for every request | 1 |
| 15 | Lawyer sentence removed from the message | 1 |
| 16 | FINAL-without-enough-signatures not reported by verify | 1 |

Honest notes from this check:

- First run, mutations 2, 3 and 4 stayed green: other checks caught the same damage (the "not asked to sign" cross-check, the previous-row link, and the FINAL consistency check). Three tests were added that call `verifyChain` alone, and then each went red.
- Removing only the early "link already used" check (without touching the atomic claim) stays green on purpose: the atomic claim in the store still refuses the replay. That is two layers, not a gap. Breaking the claim itself (#6) is red.
- Randomness quality (`crypto.randomBytes` / `randomInt`) is only tested for shape and difference, not for statistical quality.
