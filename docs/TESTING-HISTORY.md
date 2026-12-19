# Testing history: townhall-records

Last updated 17 Dec 2026.

Repo: `FChecklist/townhall-records`, default branch `townhall-items-2026-11-02`. Local clone HEAD at collation: `5d957104` (17 Dec 2026, "fix(TOWNHALL): 139 mark on every outbound e-mail ... (#35)").
Product: P06 Townhall Records (site, voter list, attendance, meetings, elections). The sibling repos `voter-list` and `attendance` are in the same P06 group and have their own testing-history files.

## 1. Scope and sources

- **Window:** 18 Oct 2026 to 17 Dec 2026. Registry dates are as written in `tests.csv`. CI dates are UTC.
- **Master note (source of truth for the collation):** https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md (sections 7, 15, 16, 19, 20).
- **Registry rows used:** `tests.csv` rows 103 and 115 are the only registry rows that name this repo. The file is `C:/ct/ops-reg-testing/tests.csv` on the collation machine; row numbers are file line numbers.
- **CI source:** per-repository run data collected on 17 Dec 2026 with `gh run list`. Run list total: 358 runs, all in window. No test suite was re-run for this document.
- **Layers:** unit, integration, e2e, browser/UI, API, security, performance, independent audit, live smoke check. `unverified` means the source does not give that value.

## 2. Dated test and check runs

| Date | Layer | What | Count or result | Commit | Source |
|---|---|---|---|---|---|
| 2026-12-17 | unit | Site 0.8.0 full suite (`bun` full suite) after verifier bundle rebuild, branch fix/p06-verifier-bundle-rebuild-2026-12-17 (PR #33) | 1360 pass, 0 fail | 0865fb28e | tests.csv row 103; scratch log C:/ct/p06-test2.log (not opened for this document) |
| 2026-12-17 | unit (base run before rebuild) | Same suite before the verifier bundle rebuild | 1359 pass, 1 fail. The fail was a stale verifier bundle, fixed by the rebuild | b572079 (base) | tests.csv row 103 |
| 2026-12-17 | CI | "test" workflow, latest success on branch townhall-items-2026-11-02 | success. Test count unverified | 5d957104717e2a3eba73b0eb054b395171a16d7a | tests.csv row 115; https://github.com/FChecklist/townhall-records/actions/runs/49989174154 |
| 2026-12-17 | CI | "test" workflow, latest red run of the day (commit title "full suite 1360/1360") | failure. Failing job not read, cause unverified | b8fe2d1c4 | master note section 7; run 49974868654 (as cited in master note) |
| 2026-12-14 | CI | "build-verifier" workflow, latest run on branch townhall-089-retention-copy | success (55 of 55 runs in window succeeded) | 62956a2d9317f91f8f9501d87541764c21338473 | repo run data; https://github.com/FChecklist/townhall-records/actions/runs/49267473497 |
| 28 Nov to 2 Dec 2026 | independent audit | Audit rows in `audits.csv` for the P06 group (Townhall, voter list, attendance together) | 87 rows: 63 PASS, 23 FAIL, 1 other. Not split by repo, so per-repo count is unverified | unverified | master note section 7 (audits.csv) |

Security: no SAST, DAST or pen-test record exists in the registry for this repo (master note section 20). The payment key rotation (owner step A1) is an owner action, not a test run.

Performance: `PERF.md` exists in `docs/`. No performance run row is in the registry for the window (`unverified`).

Live smoke check: none recorded. Meetings and elections are not live (master note section 7). The README status line is dated 27 Oct 2026 and says nothing is deployed.

## 3. CI run counts per workflow in window (18 Oct to 17 Dec 2026)

Source: per-repository run data, 17 Dec 2026. The window data starts on 12 Dec 2026 for the "test" workflow and 13 Dec for "build-verifier", so no earlier runs exist in the fetched list.

| Workflow | Runs | Success | Failure | Cancelled or skipped | Oldest to newest (UTC) |
|---|---|---|---|---|---|
| test | 303 | 146 | 157 | 0 | 12 Dec to 17 Dec 2026 |
| build-verifier | 55 | 55 | 0 | 0 | 13 Dec to 14 Dec 2026 |

Total: 358 runs in window. Red-run counts are not test-case counts.

## 4. Latest run per workflow

| Workflow | Date and time (UTC) | Commit | Branch | Conclusion | Run URL |
|---|---|---|---|---|---|
| test | 17 Dec 2026 06:07 | 5d957104717e2a3eba73b0eb054b395171a16d7a | townhall-items-2026-11-02 | success | https://github.com/FChecklist/townhall-records/actions/runs/49989174154 |
| build-verifier | 14 Dec 2026 10:40 | 62956a2d9317f91f8f9501d87541764c21338473 | townhall-089-retention-copy | success | https://github.com/FChecklist/townhall-records/actions/runs/49267473497 |

The latest "test" run on 17 Dec 2026 that is red is run 49974868654 on SHA b8fe2d1c4 (master note section 7). The latest run overall is green.

## 5. Known failures and flaky results

**Owner-named (master note section 15):** none for this repo.

**Recurring red workflow (from the run data, not named by the owner):**
- "test": 157 of 303 runs failed in the window. Latest red run: 17 Dec 2026 on SHA b8fe2d1c4 (run 49974868654), commit title "full suite 1360/1360". The failing job was not read, so the cause is `unverified`. Test-case counts for the red runs are `unverified`.

**Earlier local failure, now fixed:** the base run before the 17 Dec verifier bundle rebuild recorded 1 fail (stale verifier bundle). The 1360 pass run on 0865fb28e (tests.csv row 103) is the fix.

**Flaky results:** none recorded in the registry for this repo. Whether a red run was later green on the same code is `unverified`.

## 6. How to run each suite

These are the commands in `package.json` and the README "Commands" section. They were not run for this document.

From `package.json` scripts:
- `bun test --isolate --timeout 60000 packages apps` (script `test`: all engine and API tests; this is the full suite)
- `bun run test:engine` (`bun test --isolate --timeout 60000 packages/engine`)
- `bun run test:api` (`bun test --isolate --timeout 60000 apps/api`)
- `bun run typecheck` (`tsc --noEmit -p tsconfig.json`)
- `bun run dev:api` (`bun run apps/api/dev.mjs`, local site on port 8788 from the README)
- `bun run build:packs` (`bun scripts/build-packs-from-csv.ts`)
- `bun run check:packs` (`bun scripts/build-packs-from-csv.ts --check`)

From the README "Commands" section (single files, with a longer timeout):
- `bun test --isolate --timeout 300000 apps/api/test/grid.test.ts` (generated permission grid)
- `bun test --isolate --timeout 300000 apps/api/test/ui.test.ts` (generated UI grid in a fake browser)

The README also gives local Wrangler commands for D1 migrations and Pages dev on port 8788. Those start local services and were not run.

## 7. Gaps and open owner steps

**Gaps (never tested, or not recorded):**
- Meetings and elections are not live, so no live test exists for them (master note section 7).
- No live smoke check of the site is recorded in the window.
- No e2e or browser test run is recorded in the registry for this repo beyond the UI grid file named in the README. Their results are `unverified`.
- Security and performance: no record in the registry (master note section 20).
- The "test" workflow fails on about half of runs; the cause is not recorded (see section 5).

**Owner steps still open that concern this repo:**
- **A1.** Townhall payment key rotation, which must happen before a payments test. Source: `audit-reports/2026-12-17/TOWNHALL-KEY-ROTATION-OWNER-STEP-2026-12-17.md` (cited in master note section 19). Status: open.

## 8. Master note

Full collation for all products, with the audit verdict table, known failures and gaps:
https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md
