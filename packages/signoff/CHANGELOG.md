# Changelog

## 0.6.0 - release date: (blank, not deployed)

First version of the shared signoff module (TR-5).

- Request signatures on a document from named people by e-mail link plus 6-digit code.
- Hash-chained signature rows, threshold (N of M) to FINAL, decline, replay and stale-document refusal.
- Chain verification (edited, removed, reordered rows) and a plain-words report.
- In-memory store for tests; the module returns messages and never sends them.
- No dependencies (only built-in `node:crypto`).

### Tests

42 tests in `test/signoff.test.ts`, all green on the finished code.
The repo had no tests before this change (empty repo, 0 test files), so 0 pass / 0 fail before, 42 pass / 0 fail after.

### Break-on-purpose check (one rule at a time, then reverted)

Each line: the change made, and which tests went red. After each, the file was restored and the suite was green again (42 pass).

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
