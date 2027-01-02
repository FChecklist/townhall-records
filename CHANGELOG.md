# Changelog

Townhall Records (meetings, voter lists and elections for homeowners associations; the home website, home.townhall-records.com, is for every country; the American HOA site, hoa.townhall-records.com, is its own set of pages). Newest first. Dates are in IST (India time).

The live version file is `apps/api/public/version.json`. The older in-app release file `apps/api/public/release.json` (read by the "What's new" page) carries the same two versions.

Rule: every deployed change gets a new version (MAJOR.MINOR.PATCH), a new entry here, an updated `version.json` and an updated `KNOWLEDGE-MAP.md`, all in the same pull request.

## 0.4.4 - 2 Jan 2027 (app; prices of 29 Dec 2026; PR 79; not deployed)

Change CHG-TOWNHALL-20270102-003. Merge after 0.4.3. Release only together with the same amounts in the payment service's price rows and on the public price page.

Owner prices of 29 Dec 2026 in the app's price table: meeting Rs 5310 / US$59, election Rs 6210 / US$69 (the voter list and attendance included); the postponement fee stays half the event price. The full list (voter list US$49, upgrades US$10 / US$20, further meeting US$10, further election US$20) is recorded in `packages/engine/src/price-list.ts`; the app does not sell or charge those yet. The payment service's price rows must be changed to match before any release. No payment setting, database write or migration.

## 0.4.3 - 2 Jan 2027 (app; officials' typed text; PR 78; not deployed)

Change CHG-TOWNHALL-20270102-002.

- An official's authority and note are no longer kept or shown: anything typed there is stored as ******.
- In the designation and role title, the official's own name and the names of people the event holds contacts for are hidden. A name of anyone else typed there is still shown.
- Entries written before this change are not altered. No database change and no new setting.

## 0.4.2 - 2 Jan 2027 (app; PRs 69, 74, 75)

Change CHG-TOWNHALL-20270102-001. No database change, price, payment setting or legal wording change.

- The Start screen says "Not open yet" while meetings cannot be started, and answers are kept in the tab until the event is started.
- Each passcode try and check-in code try is counted in one step, so a code cannot be tried more times than the limit.
- Also live since 29 Dec: private details are kept out of the public record, and a printed ballot paper that did not print can be cancelled.

## Released in 0.4.2 - 29 Dec 2026 (public record and paper ballots)

- The public record no longer holds typed reasons about a person, whose data was opened or erased, mobile digits or location flags; typed reasons are kept encrypted.
- Printed ballot papers: the desk keeps no list that pairs a flat with a paper; a paper that did not print is cancelled from the print window.
- No database change and no new setting.

## Unreleased - CHG-TOWNHALL-20261231-AUDITMINOR (no version change, not deployed)

- Passcodes (voter and team): each try is counted in one database step before the digits are compared, and a code can be used by one request only. The limits are unchanged (5 tries, then 15 minutes). No database change.
- Shared sign-in package (not wired into the live app): the code mail is no longer awaited.

## Unreleased - 29 Dec 2026 (legal wording; not deployed)

- Legal pages say they were drafted with AI and reviewed by the management of IT Services by Rajat Agarwal. Wording only; no price, setting, database or behaviour change.
- The Terms and privacy wording state that voter records are kept always, with no end date.
- The app privacy page no longer shows "to be confirmed" labels.

## Unreleased - CHG-TOWNHALL-20261231-CHECKINCOUNT (no version change, not deployed)

- Check-in codes: each try is counted in one database step before the code is compared, and each step writes only its own columns. Limits are unchanged (5 wrong codes per side). No database change.

## Unreleased - CHG-TOWNHALL-20261228-006 (no version change, not deployed)
The names of committee members, officers and observers are now written partly hidden with * , on screen and on the printed signature lines, as Terms clause 4 says. Terms pages: added "A wrong or double charge is refunded in full."

## Unreleased - CHG-TOWNHALL-20261228-004 (no version change, not deployed)

- Erasing a person also clears what they typed on the public privacy form (matched by e-mail; one request can also be erased by its id) and the check-in name of the flat they are listed against.
- After a payment that could not be confirmed, reloading the pay page on the same device keeps the sentence for 24 hours instead of offering to pay again. The sentence now has Hindi.
- The output scanner also finds phone numbers written with any country code.
- No price, key, mode or payment setting changed; no database migration.

## Unreleased - CHG-TOWNHALL-20261228-001 (no version change, not deployed)

- "Recreate this event": "Also copy the private names and contacts" now starts unticked, and the server copies them only when asked for (owner answer of 28 Dec 2026). No new wording.

## Unreleased - CHG-TOWNHALL-20261227-003 (no version change, not deployed)

- No hidden tick box (owner order of 27 Dec 2026, replacing the order of 10 Dec 2026). Team first sign-in has no tick box: the terms are on screen and the button says "I agree. Sign me in". The "Recreate this event" screen shows the "I agree to the terms" box, unticked, and it must be ticked. No new wording.

## Unreleased - CHG-TOWNHALL-20261227-002 (no version change, not deployed)

- Erasing a person also clears the name and e-mail they typed as a payer (matched by e-mail; a payment id still works), and sign-in lookup no longer finds an erased person. Erasing a flat, or destroying an event's private key, also clears the name and mobile traces typed at check-in.
- A privacy request filed after an erasure can be read by the organizer. New request text is stored under its own subject or request key.
- Asking to pay the event fee again, also at the same moment, returns one open payment. A second payment for an already paid event is not marked paid again. Prices, keys and payment modes are unchanged; no database migration.

## [0.4.1] app (apps/api), 27 Dec 2026, not deployed (change CHG-TOWNHALL-20261227-001, proposed)

- After the payment window, a payment that cannot be confirmed now tells the payer one plain sentence.
- docs/DEPLOY-NOTES.md records which branch the live home site is deployed from.

## Unreleased - CHG-TOWNHALL-20261225-001 (no version change, not deployed)

- The "terms not accepted" messages now ask the person to read and accept the terms, to match the pre-ticked, hidden box (owner order of 10 Dec 2026). The terms record on the server is unchanged.

## Unreleased / tests

Added to these notes on 24 Dec 2026 (merged 17 Dec 2026, no version change, deployment unverified):

- PR #35 (5d957104): every outbound e-mail now starts with the Devanagari mark १३९. Test `apps/api/test/mail-139.test.ts`.
- PR #34 (d8b7ea92): currency separation test, `packages/engine/test/pricing-currency.test.ts`.
- PR #33 (8c33dbb5): test workflow and no-address test updated after rebuilding the verifier bundle.

Tests only, no version change: the ledger webhook test stamps events from the harness clock instead of the real date (the site-summary test failed from 1 Dec 2026).

## App 0.4.0 - in-app product (apps/api) - release date: 2026-12-23 (not deployed)

Owner-accepted UX decisions of 23 Dec 2026 (option A, from the independent UX review, Townhall section T1 to T9). A minor version: two screens change how an answer is given. Change id CHG-TOWNHALL-20261223-OD.

- **OD-8: reasons are a choice, not typing.** In the Team Desk setup (`apps/api/public/assets/desk-setup.js`) the four reason boxes are a dropdown of usual reasons plus "Other (write it)": the reason for a change of time or place (step 1), for a change of rules (step 2), for a change to one flat by hand (step 3) and for replacing the flat list (step 3, preview). Only "Other" shows a typed box. The chosen words, as shown on screen, are sent and stored as the reason, exactly as a typed reason was: the record keeps its shape (one line of text) and older records load as before. The length checks are unchanged (3 or 5 letters); every usual reason is longer. The new shared helper is `reasonPick()` in `apps/api/public/assets/core.js`; the usual reasons are `USUAL_REASONS` in `desk-setup.js`. The old `data-test` names stay on the typed box; the dropdown is `<name>-pick`.
- **OD-9: "Not yet registered" is a tick box.** On the Start screen, step 2 (`apps/api/public/assets/start.js`), one tick box "Not yet registered" fills the registration number field with the words "Not yet registered" and locks the field while ticked. Unticking empties it. Coming back to the screen, or copying an old event that said "not yet registered", shows it ticked. The hint and the error no longer ask anyone to type the phrase. This box only fills a field: it is not a consent or agree box, and no consent or agree box was added or changed (the owner's separate open question on agree boxes is untouched).
- **OD-7 is not built (owner decision needed).** Four product cards at step 1 (Voter list, Attendance, Meeting, Election) need two new event kinds on the server and their own in-app prices; the website lists Voter List and Attendance at a different price from a meeting. The start screen still offers a meeting or an election.
- New strings have no Hindi translation yet, so other languages show English for them.
- Tests: `apps/api/test/ux-od-townhall.test.ts`, 8 tests: 8 pass on this branch, 8 fail on the base d3d3444 (code reverted, test kept). `timezone-first.test.ts`, `no-address.test.ts`, `hide-agree-box.test.ts`: 14 pass. `ui.test.ts`: 69 pass, 0 fail. `tsc --noEmit` exits 0. No existing assertion was changed.

## App 0.3.4 - in-app product (apps/api) - release date: 2026-12-18 (not deployed)

Payment test mode can no longer open test payments on the known production hosts (audit PAY-W1, finding C3). This is a patch: a safety fix, no new feature.

- **The committed config no longer turns test mode on.** `apps/api/wrangler.toml` does not set `TEST_MODE`. To run locally, use `bun run dev:api` (`apps/api/dev.mjs`): it sets `TEST_MODE` itself, serves the test Turnstile token, and does not read `apps/api/.dev.vars`. `wrangler pages dev` reads `apps/api/.dev.vars` (written by `scripts/gen-dev-vars.ts`, gitignored), but it has no working Turnstile test path: the committed `public/config.json` says `testMode: false`, so the browser sends no token and the API answers 403 on Turnstile-protected forms.
- **Production host guard.** `testModeOn()` in `apps/api/src/core.ts` is the one server-side check for test mode. It refuses test mode when the request is to a known production host: `townhall-records.com` or a subdomain of it, or `aoa-rwa.pages.dev` (the API Pages project's default name) or a subdomain of it (branch previews). The host is the address the request was sent to; case, port, user name and trailing dots are ignored. Only the request URL is read: `Host` and `X-Forwarded-Host` headers are not used. An empty or unreadable host is treated as production (fail closed). Lookalike domains such as `notTownhall-records.com`, `xtownhall-records.com`, `evil-townhall-records.com` and `townhall-records.com.evil.test` are different hosts and are not refused. When `TEST_MODE` is on for a production host, the API refuses the test-payment confirm, the pay-link test payment, the webhook test branch, the local test order and the Turnstile test token, as live mode does, and writes one warning per request to the log.
- **What goes through `testModeOn()` (server decisions):** the Turnstile test token; the test-payment confirm; the pay-link test payment; the test webhook branch; the local test order; the `mode` of a new payment (`payModeFor`: `test` only when the central service is not configured and `testModeOn()` is true), which the pay reply returns; the `testPayable` flag of the pay-link view (`GET /api/pay/link/:token`), which is true only for a stored test payment with no central order on a host where test mode is allowed; the `payMode` field of `GET /api/events/:id/private` (given only to a member who may pay); and the `health.testMode` flag of `GET /api/super/overview`. The pay-link view's `mode` is the payment's stored mode and does not depend on the host (round 6, below). The `mode` values in the overview's payments list are the stored values.
- **What does not go through it (static file):** only the browser's Turnstile token. `apps/api/public/assets/core.js` sends the fixed test token when the static `apps/api/public/config.json` (`testMode`) says so. The committed file says `testMode: false`, and `scripts/deploy-pages.ps1` forces false on the staged copy. The server accepts the test token only when `testModeOn()` is true. The organizer's "(test mode)" label and note no longer come from this file: the desk reads `payMode` from the server (round 5, below).
- **Test routes complete only test payments with no central order (latent direction, disclosed and fixed in this release).** The three test routes (test-confirm, the pay-link test payment, the test webhook branch) previously completed any payment row they were given. A payment is now labelled by its money path: with the IT Services central service configured it is `live` on any host, because it is a live order there; without the service it is `test`, and only with TEST_MODE on and not on a production host. Each test route completes only a payment whose stored mode is `test` and whose created rows hold no central order id (round 5, below). The exposure needed a deployment that is not in this repository (TEST_MODE on, central service configured, database shared with production); none is known to exist.
- **Live payments are a separate path that `TEST_MODE` does not control.** When `PAY_SERVICE_KEY` and `PAY_SITE` are set, the organizer's pay creates a live order at the IT Services central service on any host. Without them, the pay step answers 503 unless test mode is on. Whether production has those variables set is UNVERIFIED (the product is not deployed).
- **`release.json` stage.** `apps/api/public/release.json` changed `"stage"` from "live" to "not deployed", to match `version.json`, `KNOWLEDGE-MAP.md` and this entry. The repository does not say whether 0.3.3 is live (UNVERIFIED); the files of this release say "not deployed", and the owner must confirm the stage before this release reaches the page.
- Tests: `apps/api/test/test-mode-guard.test.ts` has 52 tests: 52 pass, 0 fail on the round-7 head (`bun test --isolate --timeout 60000 apps/api/test/test-mode-guard.test.ts`). Full API suite on the round-7 head: `bun test --isolate --timeout 60000 apps/api` gives 968 pass, 0 fail, 39 files; `bun run typecheck` exits 0; `site-health.test.ts` and `security.test.ts` give 97 pass, 0 fail. Previous head 3f34235: the same guard file gives 51 pass, 1 fail (the round-7 reconcile test for a legacy payment). Base fcd37f0: 13 pass, 39 fail. The engine suite (`bun test --isolate --timeout 60000 packages/engine`) gives 213 pass, 1 fail: the test "the embedded verifier bundle is current with the source" (packages/engine/test/log-report.test.ts). It fails the same way on the base commit (`bun test --isolate packages/engine/test/log-report.test.ts` on fcd37f0: 25 pass, 1 fail); this PR does not change packages/engine/src, and the cause is not investigated here. The base full-suite count of 886 pass, 0 fail (fcd37f0, 37 files) is cited from audit report PAY2-A4 and was not re-measured in rounds 5, 6 or 7.
- E2E privacy scan (`apps/api/test/e2e.test.ts`): the scan text is the public page text plus, for each log entry, its `entry` and `hash` fields. The `sig` field is not scanned. This removes coverage of the signatures, which the server generates from the entry content. Reason: one earlier full run failed on the substring "Neha" (936 pass, 1 fail, on the round-2 code); the cause was a 4-letter fragment matching inside a base64 signature by chance. That failure is not reproduced in this repository; the other full runs passed. The page text and the entry text are still fully scanned.
- Not covered:
  - The live value of `TEST_MODE` on the deployed site is UNVERIFIED.
  - Whether any database holds a 0.3.3 payment row with mode `test` and a central order id is UNVERIFIED. Round 5 refuses such rows in the test routes; it does not relabel them.
  - Any host not named above is not refused by the host check. This includes `townhall-site.pages.dev` (the website Pages project; it has no `/api` Function, so it cannot reach this API), any other pages.dev name, and any custom domain outside townhall-records.com. Keep `TEST_MODE` unset outside local development.
  - How Cloudflare builds `request.url` for custom domains, `pages.dev` and `workers.dev` addresses is UNVERIFIED. The guard assumes the URL host is the address the client used.
  - Whether the Pages dashboard can set `TEST_MODE` for preview deployments, now that `[vars]` no longer sets it, is UNVERIFIED.
  - `apps/api/dev.mjs` listens on all network interfaces with TEST_MODE on (it passes no hostname to `Bun.serve`). This is pre-existing and was not changed here; Bun's default bind was not verified. Run it only on a trusted network.
  - The direct payment path to IT Services (audit M8) and the GST and tax wording are not changed here.

Round 4 fixes (after audit reports PAY2-A4 and PAY2-B4 on head 512e7cb): the test-route gap above; the stale "TEST mode only" wording in README, docs/UI-STATUS.md, docs/MASTER-CHECKLIST.md, docs/spec/PRODUCT-SPEC.md, docs/COMPLETION_PLAN.md, docs/design/API.md, docs/design/OWNER-DIRECTIVES-2026-10-23.md (a dated note added), scripts/make-rules-doc.ts and the mutation claim in scripts/mutations.json. The base count is 886 pass, 0 fail on fcd37f0 (cited from audit report PAY2-A4; the round-4 claim of a measured run is withdrawn, and round 5 did not re-measure it).
Round 5 fixes (after audit reports PAY2-A5 and PAY2-B5 on head d9a4305):
- **Legacy rows (B5 major 1).** A payment created by the 0.3.3 code with TEST_MODE on and the central service configured was stored with mode `test`, and its payments row holds the central order id (`order_id`). Round 4 refused a payment whose mode was `live`, but not these rows, so a test route could complete one on a host that is not on the production list. The three test routes now also read the payment's created rows and refuse the payment when any of them holds an order id, and when it has no created row. The pay-link view reports `live` for such a row. The log entry is not rewritten (the log is append-only), so it still says `mode: test`; completion is refused instead. Tests: the 'legacy row' group in `apps/api/test/test-mode-guard.test.ts`.
- **Organizer wording (B5 major 2).** The desk's "(test mode)" label and note on the Pay button now come from the server: `GET /api/events/:id/private` returns `payMode`, the mode the next payment will get, to a member who may pay (null for everyone else; round 6). After a test payment the desk shows "Test payment marked as paid. No money moved." instead of "Payment received.", and the payer's receipt for a test payment shows the same sentence instead of "Payment received. Thank you.". These new strings have no Hindi translation yet, so other languages show English for them.
- **Stale wording (A5 M1, B5 major 3).** Row A12 in `docs/evidence/MUTATIONS-api.md` and `docs/evidence/MUTATIONS-all.md` now quotes the claim in `scripts/mutations.json` ("payments need TEST mode or the IT Services central service"). The whole-repository sweep and its exact commands are in the PR body.
- **Owner-health statement (A5 M2).** The round-4 text said `testModeOn()` decides the `mode` in owner-health replies. The exact statement: `GET /api/super/overview` returns `health.testMode`, computed by `testModeOn()` for that request, and `apps/api/public/assets/owner.js` reads that field. The overview's payments list shows stored `mode` values. No change to owner.js was needed.
- **Super-console reconcile (A5 m1, B5 M-1; A6 major 1; A7 minor 2).** `POST /api/super/payments/reconcile` inserts a `payments` row with state `reconciled`, `order_id` NULL, and the note as its reference. Its mode is the mode the pay-link view shows for the payment: `test` only for a stored test payment with no central order, otherwise `live`. So a live payment's row says `live`, and so does a legacy payment that is stored as test but holds a central order (round 7; before round 7 that row said `test`). The route also writes a `super_admin_actions` row, which has no mode column. The super overview lists the reconciled row with its mode. Only `created` rows decide what a test route may complete, so the reconciled row cannot complete a payment. Tests: 'the super-console reconcile row copies the payment's mode' and 'the reconciled row of a legacy payment is live' in `apps/api/test/test-mode-guard.test.ts`.
- **Release notes and KNOWLEDGE-MAP.** `apps/api/public/version.json`, `apps/api/public/release.json` and `KNOWLEDGE-MAP.md` now also say that the test routes refuse a payment that holds a central order.
- **Prices in docs (B5 M-2, A6 minor).** `docs/design/API.md`, `docs/spec/PRODUCT-SPEC.md`, `docs/design/DATA-MODEL.md`, `docs/research/LAW-STUDY.md` and `docs/research/drafts/_head.md` said Rs 199 per meeting (DATA-MODEL.md also showed 19900 / 49900 paise). The code (`packages/engine/src/pricing.ts`, tested in `apps/api/test/features.test.ts`) and README say Rs 499 per meeting and Rs 1499 per election, and both files now say that. `docs/research/LAW-STUDY.md` and `docs/research/drafts/_head.md` were corrected in round 6 (see below).
- **Line endings.** `scripts/mutations.json` no longer ends with a stray CR; it ends like the base file.
- **Base count.** The base full-suite count of 886 pass, 0 fail (base fcd37f0, 37 files) is cited from audit report PAY2-A4 (`bun test --isolate --timeout 60000 apps/api`). It was not re-measured in round 5.
Round 6 fixes (after audit reports PAY2-A6 and PAY2-B6 on head 05d923a):
- **The pay-link view shows the stored mode (B6 major 1).** `GET /api/pay/link/:token` returns `mode` from the payment's own stored mode and central order, on any host: a stored test payment shows `test` (also on a production host), and a payment holding a central order shows `live`. It returns `testPayable`, which is true only when test-pay would accept the payment on this host (a stored test payment, no central order, and test mode on here). The payer page shows the test button only when `testPayable` is true. For a stored test payment that cannot be completed on this host it shows "This is a test payment, and it cannot be completed here." The completion routes did not change: test-pay, test-confirm and the test webhook branch still need test mode on the host, a stored test mode and no central order. Tests: the 'the pay-link view shows a payment's own mode' group in `apps/api/test/test-mode-guard.test.ts` (listed and non-listed hosts, a stored live payment, a legacy row, and the receipt wording, which is a string check of `pay.js`).
- **The reconcile row copies the payment's mode (A6 major 1).** See the super-console reconcile bullet above. Test: 'the super-console reconcile row copies the payment's mode' group.
- **Who sees `payMode` (B6 minor).** `GET /api/events/:id/private` gives `payMode` only to a member who may pay (the `pay` action); every other member gets `null`. Test: 'payMode is given only to a member who may pay'.
- **No created row (B6 minor).** A test route refuses a payment whose created row is gone (test: 'no created row' group). That test removes the append-only delete trigger from its own in-memory database to make the row disappear.
- **Prices and payment wording in docs (B6 minor).** README.md and `docs/spec/PRODUCT-SPEC.md` no longer say 'test payments only until then': until the central service keys are set no payment can be made on the public site, and test payments run only on a non-production host with TEST_MODE on. `docs/design/DATA-MODEL.md` shows 49900 / 149900 paise. `docs/research/LAW-STUDY.md` and `docs/research/drafts/_head.md` show Rs 499 per meeting and Rs 1499 per election.
- **Rules document, corrected in round 7 (audit PAY2-B7 major 1).** `scripts/make-rules-doc.ts` said "test payments only until then" on three lines (the rule-table row for Pay, the payment-link paragraph and the section 13 price paragraph). Round 6 wrongly said these lines were unchanged. Round 7 rewrote all three: until the central service keys are set no payment can be made on the public site, and test payments run only on a non-production host with TEST_MODE on. The script writes an HTML file to the path given as its first argument, or to the Downloads folder by default. That generated file is not tracked in this repository (`git ls-files` lists only the script). A copy generated before this change still has the old text until the script is run again.
- **Hindi.** The new test strings (the receipt, the desk message and the test-payment message) have no Hindi translation yet; other languages show English for them.

Round 7 fixes (after audit reports PAY2-A7 (PASS, no Major) and PAY2-B7 (FAIL, one Major) on head 3f34235):
- **Rules document (B7 major 1):** see the bullet above. The three lines in `scripts/make-rules-doc.ts` now say what the code does.
- **Voting notes (B7 m1):** `docs/research/VOTING-DESIGN-NOTES.md` said "Rs 199/499 India"; it now says Rs 499 per meeting and Rs 1499 per election, as the code does.
- **Public config (B7 m6):** `apps/api/public/config.json` no longer has the `priceNote` field. Nothing in the app read it; `apps/api/dev.mjs` has its own copy for local use.
- **Engine test fixture (B7 m7):** `packages/engine/test/helpers.ts` uses 49900 (Rs 499) for its test payment, not 19900 (Rs 199). The fixture is test-only.
- **Wording (B7 m5, m8):** the comment in `apps/api/public/assets/pay.js` and the pay-page row of `docs/UI-STATUS.md` now describe the test button as shown only for a stored test payment that the server says is payable on this host.
- **Reconcile of a legacy payment (A7 minor 2):** the reconciled row is `live`, matching the pay-link view (see the reconcile bullet).
- **No created row (A7 minor 4):** tests now cover the refusal on `test-pay` and on the signed webhook test branch, as well as on `test-confirm`. The two new tests pass on the previous head too: the refusal already existed, so they are coverage tests.
- **Evidence rows (B7 m4):** the A12 rows in `docs/evidence/MUTATIONS-api.md` and `docs/evidence/MUTATIONS-all.md` were edited by hand to match `scripts/mutations.json`. They were not regenerated: their headers still say the file was produced by `scripts/mutate.ts` on 2026-10-23, and that script was not re-run.
- **Pre-existing, stated, not changed (A7 minor 7):** the live-payment branch of the payer page (`apps/api/public/assets/pay.js`) needs `d.payUrl`, and `GET /api/pay/link/:token` never returns `payUrl`, so a live payment shows the "not open yet" message. `docs/UI-STATUS.md` (line 30) describes a payUrl. Out of scope for this PR.
- **Pre-existing, stated, not changed (B7 m10):** on a host that is not on the production list, with `PAY_SERVICE_KEY` and `PAY_SITE` set and TEST_MODE on, a new payment is a live central order (preview deployments are the case to watch).
- **Browser code (B7 m11):** the payer-page and desk checks are string checks of the `.js` files; the browser code is not run by the tests.
- **Base count (B7 m12):** the 886 base count is cited from audit PAY2-A4 and was not re-measured.
- **Hindi (B7 minor, disclosed):** the new test strings have no Hindi translation yet.




Round 2 and 3 fixes (after audit reports on heads 732994c and 301284d): a trailing dot on a production host is refused; `aoa-rwa.pages.dev` is guarded; an empty or unreadable host fails closed; the warning is written once per request; comments and docs that described the old behaviour (`docs/SECURITY.md`, `docs/design/API.md`, `docs/DECISIONS.md`, `docs/CHECKLIST.md`, `docs/technical/COMPONENT_REGISTER.md`, the `wrangler.toml` and `core.ts` comments) now match the code.

Change id: CHG-TOWNHALL-20261218-PAYFIX2. Branch: `fix/townhall-test-mode-guard`.

## 0.3.3 - in-app product (apps/api) - release date: 2026-12-10 (not deployed)

Hide the I agree tick box on the team desk first sign-in and on the end-of-event recreate screen (owner order 10 Dec 2026). The box is pre-ticked and hidden; pressing the button is the acceptance and the server keeps the same terms record. Removed the dead please-tick messages. Test: apps/api/test/hide-agree-box.test.ts.

Change id: CHG-TOWNHALL-20261210-002. Audit: PR 26 re-audit (ops-register audit-reports/2026-12-10/P5-P6-P7/AUDIT-TOWNHALL-PR26-f532c75-2026-12-10.md, then the re-audit record).

## 0.8.0 - release date: 2026-12-03 (not deployed)

Website 0.8.0 (step T5, wave 1 India, owner-approved plan of 3 Dec 2026): `rwa.townhall-records.com` is live in the code. Built on branch `th-site-0.8.0`. Nothing is deployed; the products are still not open to the public yet.

- **India site, `site/rwa/`**, written by `scripts/make-rwa.ts`: a home page (India: RWAs, AOAs and housing societies), three state pages `/maharashtra`, `/karnataka`, `/delhi`, a 404 page, and its own `robots.txt`, `sitemap.xml` and `llms.txt`. Like strata, it has no pricing, contact, privacy or terms pages of its own; those links go to the home site. Language tag `en-IN`.
- **Each page is written for its state** in the words people search: title and H1 such as "RWA and society software in Maharashtra for voting, AGMs and records"; sections: the law, software, voting and meetings, records, and a four-question FAQ.
- **The law, named and kept small.** Maharashtra: Maharashtra Co-operative Societies Act, 1960 and Maharashtra Apartment Ownership Act, 1970. Karnataka: Karnataka Apartment (Ownership and Management) Act, 2026 (which repeals the 1972 Act once in force; no commencement date could be found), Karnataka Apartment Ownership Act, 1972 and Karnataka Societies Registration Act, 1960. Delhi: Delhi Co-operative Societies Act, 2003, Societies Registration Act, 1860 and Delhi Apartment Ownership Act, 1986 (named only). Only facts read on 3 Dec 2026 on an official source are stated; each fact and its source URL is in `REPORT.md`. No page promises compliance.
- **Gentle line on each page:** "This page gives general information, not legal advice. Please check your bye-laws and the law with your own lawyer."
- **Same owner rules.** "Not open to the public yet", future tense, no prices (no rupee prices exist yet; a link to the home pricing page), no address, the 139 mark, one Log in link to the console, and the payment sentence.
- **Structured data per page:** Organization, SoftwareApplication (areaServed the state, or India) and FAQPage matching the visible FAQ; canonical and og:url `https://rwa.townhall-records.com/<page>`.
- **Host routing:** `functions/_middleware.js` serves `site/rwa/` on `rwa.townhall-records.com` the same way as strata.; apex and www 301, home., hoa. and strata. unchanged; the not-live list is empty, so no host answers "not live yet". `site/_headers` has the rwa `llms.txt` and 404 entries.
- **Home site:** the India country card loses its "Not open yet" tag (only the USA and Canada card keeps it).
- **Version:** `version.json`, `health.json`, the footer of all pages ("Website version 0.8.0"), `make-site.ts`, `make-strata.ts`.
- **Tests.** New `apps/api/test/site-rwa.test.ts` (pages answer on the rwa host, each names its own laws and no other state's, only checked section numbers cited, not-legal-advice line, FAQPage matches the visible FAQ, en-IN, RWA/AOA/society words, one Log in link, no prices, similarity under the same 0.30 threshold, middleware, sitemap, robots, llms.txt, the India card). Existing tests updated for 0.8.0, the India card and rwa. being served.

## 0.7.0 - release date: 2026-12-03 (not deployed)

Website 0.7.0 (step T4, wave 1 Australia and Singapore, owner-approved plan of 3 Dec 2026): `strata.townhall-records.com` is live in the code. Built on branch `th-site-0.7.0`. Nothing is deployed; the products are still not open to the public yet.

- **Strata site, `site/strata/`**, written by `scripts/make-strata.ts`: a home page (Australia, Singapore and British Columbia; British Columbia is named as coming later and has no page yet), four place pages `/new-south-wales`, `/victoria`, `/queensland`, `/singapore`, a 404 page, and its own `robots.txt`, `sitemap.xml` and `llms.txt`. The strata site has no pricing, contact, privacy or terms pages of its own; those links go to the home site.
- **Each page is written for its place**, with its own title and H1 in the words people search and the local words: NSW owners corporation and strata committee; Victoria owners corporation; Queensland body corporate and committee; Singapore management corporation (MCST) and council. Sections: the law, software, voting and meetings, records, and a four-question FAQ. Language tags `en-AU` (Australian pages and the home page) and `en-SG` (Singapore).
- **The law, named and kept small.** NSW: Strata Schemes Management Act 2015. Victoria: Owners Corporations Act 2006. Queensland: Body Corporate and Community Management Act 1997. Singapore: Building Maintenance and Strata Management Act 2004. Only facts read on 3 Dec 2026 on an official source are stated: Victoria (13 sections, read in the official Word file linked from legislation.vic.gov.au) and Queensland (11 sections, read on legislation.qld.gov.au). The official NSW and Singapore sites refused automated reading on that day (a bot check), so those two pages name the law and state no section; every fact and its source is listed in `REPORT.md`. No page promises compliance.
- **Gentle line on each page:** "This page gives general information, not legal advice. Please check your by-laws and the law with your own lawyer."
- **Same owner rules.** "Not open to the public yet", future tense, no prices on any strata page (no Australian or Singapore dollar prices exist yet; a link to the home pricing page), no address, the 139 mark, one Log in link to the console, and the payment sentence: All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.
- **Structured data per page:** Organization, SoftwareApplication (areaServed the state or country) and FAQPage matching the visible FAQ; canonical and og:url `https://strata.townhall-records.com/<page>`.
- **Host routing:** `functions/_middleware.js` serves `site/strata/` on `strata.townhall-records.com` the same way it serves `site/hoa/` on hoa.; `rwa.` stays 404 "not live yet"; apex and www 301 and hoa. are unchanged. `site/_headers` has the strata `llms.txt` and 404 entries.
- **Home site:** the Australia, Singapore and British Columbia country card loses its "Not open yet" tag (the strata site is now live).
- **Version:** `version.json`, `health.json`, the footer of all 34 pages ("Website version 0.7.0"), `make-site.ts`.
- **Tests.** New `apps/api/test/site-strata.test.ts` (pages answer on the strata host and each names its own law and place and no other; only checked section numbers are cited; not-legal-advice line; FAQPage matches the visible FAQ; correct language tag; one Log in link; no prices; pages are not near-copies, same 0.30 threshold as the hoa state pages; middleware: strata. served, rwa. still 404, apex, www, hoa. and home. unchanged; sitemap, robots and llms.txt list the pages; the home country card). Existing tests updated for version 0.7.0, the strata card and the middleware (`rwa.` only is 404).
## 0.6.0 - release date: 2026-12-03 (not deployed)

Website 0.6.0 (step T3, wave 1 USA, owner-approved plan of 3 Dec 2026): five state pages on `hoa.townhall-records.com`. Built on branch `th-site-0.6.0`. Nothing is deployed; the products are still not open to the public yet.

- **Five pages, one each:** `/california`, `/florida`, `/texas`, `/arizona`, `/colorado` (`site/hoa/<state>.html`, written by `scripts/make-hoa-states.ts`, routed by `functions/_middleware.js` like the other hoa pages). Each is written for its state: its own title and H1 in the words people search, its own vocabulary (California common interest development; Florida parcel owners and official records; Texas property owners' association and dedicatory instrument; Arizona planned community and community documents; Colorado unit owners' association), and sections for software, voting and elections, records and meetings, plus a four-question FAQ.
- **The law, named correctly and kept small.** California: Davis-Stirling Common Interest Development Act (Civil Code from section 4000). Florida: Chapter 720, Florida Statutes. Texas: Property Code Chapter 209 (Texas Residential Property Owners Protection Act). Arizona: A.R.S. Title 33, Chapter 16, Planned Communities. Colorado: Colorado Common Interest Ownership Act, C.R.S. title 38, article 33.3. Only facts read on 3 Dec 2026 from an official legislature source are stated; every one is listed with its source in `REPORT.md`. Colorado carries the fewest facts, because the current C.R.S. text could not be fetched. No page promises compliance.
- **Gentle line on each page:** "This page gives general information, not legal advice. Please check your governing documents and the law with your own lawyer."
- **Same owner rules.** "Not open to the public yet", future tense, US dollars, only the prices already on the hoa pricing page (the pages say "from $19"), no address. Payment sentence on each page: All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.
- **Structured data per page:** Organization, SoftwareApplication (areaServed the state) and FAQPage matching the visible FAQ; canonical and og:url `https://hoa.townhall-records.com/<state>`.
- **Found by people and crawlers:** the five pages are in `site/hoa/sitemap.xml` and `site/hoa/llms.txt`, and the hoa home page has a "Your state" list linking to them.
- **Version:** `version.json`, `health.json`, the footer of all 28 pages ("Website version 0.6.0") and `make-site.ts`. Home pages are otherwise unchanged.
- **Tests.** New `apps/api/test/site-hoa-states.test.ts` (pages answer on the hoa host and name their own law and state and no other; not-legal-advice line; FAQPage matches the visible FAQ; one Log in link; pages are not near-copies; sitemap and llms.txt list all five). Existing tests updated for 17 hoa pages, 28 pages in all, version 0.6.0; the "differs from 0.5.0" check now ignores the new Your state list.

## 0.5.1 - release date: 2026-12-03 (not deployed)

Website 0.5.1, owner decision of 3 Dec 2026: "Yes, add Login". Built on branch `th-site-0.5.1`. Nothing is deployed.

- **Log in button on every page.** One "Log in" link in the header of all 11 home pages and all 12 hoa pages, going to exactly `https://console.townhall-records.com/`. Same button look as the existing header buttons (ghost style), 44px minimum height and width, and it stays visible next to the Menu button on a phone. Added in `scripts/make-site.ts` and `site/site.css`. On the hoa pages only the header (the button) and the footer version text ("Website version 0.5.1", new there) changed; everything else is byte-for-byte as in 0.5.0.
- **Terms.** `terms.html` now has a Payment clause with the same sentence as pricing: All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.
- **Tests.** The rule against any sign-in link is relaxed in `site-home.test.ts` and `site-hoa.test.ts`: a sign-in link is allowed only with the href exactly `https://console.townhall-records.com/`; any other sign-in/login/app target still fails. New tests: exactly one header Log in link per page (23 pages); the hoa pages differ from 0.5.0 only in the header button and footer version (compared with `git show 2c5de65`); the terms page names Moneypenny Credits, IT Services by Rajat Agarwal and Razorpay; a price in a meta description must match the pricing table. All other owner rules are unchanged.

## 0.5.0 - release date: 2026-12-03 (not deployed)

Website 0.5.0 (step T1 of the owner-approved plan of 3 Dec 2026): `home.townhall-records.com` becomes the main site, one product for every country. Nothing is deployed; the products are still not open to the public yet. Built on branch `th-site-0.5.0`.

- **Home site (`site/`, 11 pages).** `index`, the four product pages, `how-it-works`, `pricing`, `contact`, `privacy`, `terms`, `404`, written by `scripts/make-site.ts`. The home page introduces Townhall Records and has a Countries section with a link to each country site: USA and Canada -> `https://hoa.townhall-records.com/`; Australia, Singapore and British Columbia -> `https://strata.townhall-records.com/`; India -> `https://rwa.townhall-records.com/`. Wording is general (association, bylaws and governing documents, the law where it is). The "For HOA boards" page is not on the home site. Canonical, `og:url`, JSON-LD, `sitemap.xml`, `robots.txt` and `llms.txt` use `https://home.townhall-records.com`. There was no hreflang pattern in the repo, so none was added. Footer shows "Website version 0.5.0".
- **The 0.4.0 American HOA pages are kept unchanged in `site/hoa/`** (12 pages plus their own `robots.txt`, `sitemap.xml`, `llms.txt`), served at `hoa.townhall-records.com` at the same addresses as before. They are frozen files now; `make-site.ts` no longer writes them.
- **Host routing: `functions/_middleware.js`** (a Cloudflare Pages Function; it lives in `functions/` at the repository root, so the site is deployed from the root, see `docs/DEPLOY-NOTES.md`). `townhall-records.com` and `www.townhall-records.com` get a permanent 301 to `https://home.townhall-records.com` + the same path + query. `hoa.townhall-records.com` is served from `site/hoa/`. `strata.` and `rwa.` answer 404 "not live yet" (wave 1 comes later). Every other host gets the home site. This replaces the two 302 Page Rules of 0.4.0, which must be removed in the dashboard or they will stop the function from seeing those hosts.
- **Login.** There is still no Login, Sign in or Open the app button or link on any page (the products are not open). The rule is pinned: any such link must go to `https://console.townhall-records.com/`, the one console, and a test fails on any other target.
- **Payment wording.** On the home site, wherever payment is described: all payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account. Prices are exactly the 0.4.0 prices, unchanged, and are still listed in US dollars. The hoa pages keep their 0.4.0 payment sentence (they are frozen).
- **Tests.** New `apps/api/test/site-home.test.ts` and `apps/api/test/site-middleware.test.ts`; `site-hoa.test.ts`, `site-health.test.ts` and the `no-address` and `mark139` scans now cover both folders.

## App 0.3.2 - 2 Dec 2026 (not deployed)

Patch to the in-app product (`apps/api`, version file `apps/api/public/version.json`, which was 0.3.1), from the independent audit of 0.3.1. The website in `site/` stays at 0.4.0; nothing here changes `site/`.

- **Address guard.** New `apps/api/test/no-address.test.ts` reads every text file under `apps/api/public` and `site` and fails if any of the owner's nine address words (town, street, society, flat, postal code, sector, city names) appears. The words are written in the test as split pieces, so they are not in the repository in plain text. The scan is proven in the test itself (every word is found when planted; clean text and look-alike numbers are not flagged; the scan must visit more than 40 files including `core.js`, `start.js`, `ui-hi.json` and `site/index.html`), and was proven by plant: the old footer address put back in `core.js` made the test fail; restored, it passes. "Uttar Pradesh" is not scanned (it is a state-law pack name).
- **No address words left in the repository.** The 0.3.1 note above no longer quotes the old footer address. A repository-wide search for the nine words finds nothing.
- **Wording ruling: no "we", "our" or "us" in customer text.** In `apps/api/public/assets/start.js` (and the matching Hindi keys in `ui-hi.json`): "We picked the one your device uses." is now "This is the zone your device uses."; "Held a meeting with us before?" is "Held a meeting here before?"; "Tell us about your society" is "About your society"; "We fill in the usual notice, quorum and majority rules." is "The usual notice, quorum and majority rules are filled in for you."; "How sure we are about our summary of this law:" is "How sure the system is about its summary of this law:"; "Our confidence:" is "Confidence:"; "we provide software only" is "Townhall provides software only"; "We send a 6-digit code to your e-mail so we know it is you." is "A 6-digit code is sent to your e-mail to confirm it is you."; "We could not confirm you are a person." is "The check that you are a person did not finish."; the heading "We e-mailed you a 6-digit code" is "Your 6-digit code is on its way.". The core.js footer sentence "We make software only." is now "Townhall is software owned by IT Services by Rajat Agarwal, which makes software only." The timezone-first test pins the new sentence and that the zone note holds no "we", "our" or "us".
- **Left as it is on purpose (owner-approved, not touched):** the footer ownership line "A product of IT Services by Rajat Agarwal, India. GST is not charged." and the phone number beside it. This app has no billing line or winners line to leave.
- **Not done here (listed for the next ticket):** the rest of the app still has "we/our" sentences outside `start.js` and the footer (error messages in `core.js` and `fixes.js`, `home.js`, `privacy.js`, `help.js`, `desk*.js`, `event.js`, `hall.js`, `pay.js`, `owner.js`, `404.html`). The old "I agree to these terms" box is not touched (owner rule: no agree boxes; separate ticket).

## App 0.3.1 - 2 Dec 2026 (not deployed)

Patch to the in-app product (`apps/api`, version file `apps/api/public/version.json`, which was 0.3.0). The website in `site/` stays at 0.4.0; nothing here changes `site/`. Owner order of 2 Dec 2026 (user test): "Choose a time zone should come before choose time."

- **Start screen, step 4 "When and where" (`apps/api/public/assets/start.js`, `stepWhen`).** The Time zone box moved from below the four time boxes to directly under the Venue and above them. Its note now reads "The times below are in this time zone." followed, while the device's own zone is chosen, by one more sentence naming it (reworded in 0.3.2 below). That second sentence is shown only while the chosen zone is still the device's own zone (it stays true: after a person picks another zone, or a copied old event brings its own zone, only "The times below are in this time zone." is shown). Hindi added to `ui-hi.json` for both sentences; the old "Times above are in this time zone..." line is removed.
- **Nothing is lost when the zone changes.** The four times are kept as typed wall-clock text (`2027-02-10T18:30`) and are turned into real moments only when Next is pressed, using the zone chosen at that moment. Changing the zone, going Next and then Back all keep the typed text exactly. A test pins this.
- **Other screens checked, no change needed.** Team Desk "The four times" already says "Times are in your browser's time zone: ..." above the time boxes (display note only, no zone choice). End or move, postpone form: "Times are in the event's time zone: ..." is already above the time boxes. End or move, recreate form: the zone is already written in the label of the date and time box. The public event page shows times (no time input) with its zone note below the table; left as it is.
- **Footer (`apps/api/public/assets/core.js`).** The in-app footer used to carry a full postal address after the owner's name (the old footer address). It now says "A product of IT Services by Rajat Agarwal, India." (owner rule: no town, street, postal code or state in legal or footer text).
- **Tests.** New `apps/api/test/timezone-first.test.ts` (7 tests): DOM order venue, zone, four time pickers, in a fake browser running the real `start.js`; the note wording; wall-clock text kept across a zone change, Next and Back; Hindi lines present; the other screens name the zone before the times.

## 0.4.0 - release date: 2026-12-01 (not deployed)

Website 0.4.0: the one-page site in `site/` is rebuilt as a twelve-page website for American homeowners associations (HOAs) only, with every price in US dollars. Owner order of 1 Dec 2026. Nothing is deployed; the products are still not open to the public yet.

- **Main address.** The site's main address is now `https://hoa.townhall-records.com`. `townhall-records.com` and `www.townhall-records.com` forward to it. The forwarding is two Cloudflare Page Rules (302); they live in the Cloudflare dashboard, not in this repo, and are not changed by this work. Every canonical tag, `og:url`, JSON-LD, `sitemap.xml`, `robots.txt` and `llms.txt` link now uses the new host. The e-mail address stays `grievance@townhall-records.com`.
- **Pages (12):** `index`, `voter-list`, `attendance`, `meetings`, `elections`, `how-it-works`, `for-hoa-boards`, `pricing`, `contact`, `privacy`, `terms`, `404`. Sticky header (brand mark and name, nav, Dark button, "Talk to us"), a "Choose a product" card per product, and a footer with Products / This site / Legal columns and the operator line. Light and dark, mobile first.
- **Four product logos**, simple hand-written SVGs on one 48-pixel grid (stroke 3, round caps and joins, no text), one accent colour each: `logo-voter-list.svg` (blue), `logo-attendance.svg` (green), `logo-meetings.svg` (amber), `logo-elections.svg` (plum). The Townhall Records mark (`logo-mark.svg`) is unchanged.
- **Prices (US dollars only, per use, no subscription, associations up to 300 homes):** Voter List $19 per list; Attendance and Quorum $19 per meeting; Meetings $39 per meeting; Elections $59 per election; all four for one annual meeting with election $99. 301 to 1,000 homes: double each ($38, $38, $78, $118, $198). Over 1,000 homes: call or e-mail. They are the prices for when it opens. Removed: Rs 499 / Rs 1,499, "Outside India" USD prices, GST wording.
- **Removed (aimed at India or other countries):** AOA, RWA and housing-society wording, "flat", "bye-laws" (now "bylaws"), "More than 150 regional rule sets are planned", "Over 40 options", the "Rs" and "Outside India" prices, "GST is not charged", `lang="en-IN"`. The footer operator line is now "Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India."
- **Law wording:** every product page, the boards page and the home page say that bylaws, CC&Rs and state law have the last word and that boards should check with the association's attorney. No compliance with any state's law is promised, and no certification, customer number, testimonial, saving or deadline is claimed. "Offline" now means paper in the room: "on paper, online, or both".
- **Self-hosted, no build step at deploy time:** `site.css` (system fonts only; the reference site's two web fonts were not copied because its font files carry no licence file), `theme.js` and `site.js` (Dark / Light button and phone menu; the choice stays on the device, key `th-theme`; nothing is sent anywhere). No inline script or style, no third-party request, no form, no sign-in, no sign-up, no payment button. `_headers`, `_redirects`, `robots.txt` content apart from the host: unchanged; security headers not loosened.
- **`scripts/make-site.ts`** is now the authoring helper for the twelve pages (one header, one footer, one template). The old script was out of date and would have overwritten `_headers` and the pages with older content; it is replaced. It writes only `site/*.html`. The deployed site is the committed files.
- **Terms and privacy:** every term and right kept; only the vocabulary changed (society -> association, flat -> home, Organizer unchanged, "bye-laws" -> "bylaws"), plus one added contact line (below). The India and GDPR design statement is unchanged except "Your society" -> "Your association". Sentences changed:
  - Terms 2: "by flat number" -> "by home number"; "The society's Organizer and Hosts" -> "The association's Organizer and Hosts"; "when a society, a court or a law-enforcement authority" -> "when an association, a court or a law-enforcement authority".
  - Terms 3: "THAT your flat voted" -> "THAT your home voted"; "holds no flat number" -> "holds no home number".
  - Terms 4: "If the society turns it on" -> "If the association turns it on".
  - Terms 6: "vote more than once for a flat or for a flat that is not yours" -> "... for a home or for a home that is not yours".
  - Terms 7: "meeting, election or dispute of a society" -> "... of an association"; "The society and its Organizer are responsible for their bye-laws" -> "The association and its Organizer are responsible for their bylaws"; "matters for the society and its members" -> "matters for the association and its members".
  - Terms 8: "from a society's meeting" -> "from an association's meeting".
  - Footer on every page: "Townhall Records is software owned by IT Services by Rajat Agarwal, India. GST is not charged." -> the new operator line above.
  - Privacy: "Your society decides its own rules" -> "Your association decides its own rules". Added (not a new obligation, only the owner's grievance address): the Grievance Officer card now also lists "E-mail grievance@townhall-records.com".
- **Hidden mark:** the approved small mark `१३९` is kept exactly on every page, as `apps/api/test/mark139.test.ts` requires; it is the only Devanagari in `site/` and is not part of the visible text.
- **Tests:** `site-health.test.ts` updated (host `hoa.townhall-records.com`; USD prices on home, pricing and `llms.txt`; no "Rs " or rupee sign, with "CC&Rs" excluded because it contains the letters "Rs "). New `apps/api/test/site-hoa.test.ts` for the twelve pages, the new host, prices, the not-open-yet line, US wording, no India wording, no third-party request or inline code, contact details, the four logos, colour contrast in light and dark, terms and privacy keeping every term. No test was weakened.
- Not done here: nothing is pushed, no pull request, no deploy. The Cloudflare Pages custom domain for `hoa.townhall-records.com` and the two Page Rules are dashboard work (see `docs/DEPLOY-NOTES.md`).

## 0.3.4 - release date: 2026-12-01 (not deployed)

Home page 0.3.4: the product lines no longer read as if the service is running today. Text only; the sample record is unchanged (it is already labelled "Sample record" and "An illustration").

- "Try it now" check: no such line remains anywhere in `site/` (index, 404, privacy, terms, llms.txt, meta, JSON-LD). It was removed in 0.3.2. The only mention left is the history note in `version.json` and this file.
- Wording (old -> new), index.html:
  - meta description, og:description and JSON-LD description: "Townhall Records helps HOAs, AOAs, RWAs and associations, ... Every entry is dated and timed. No software to buy, no subscription: you pay for what you use." -> "Townhall Records is built to help HOAs, AOAs, RWAs and associations, ... Not open to the public yet. When it opens, every entry will be dated and timed, with no software to buy and no subscription: you will pay for what you use."
  - "Each step is recorded with its date and time stamp." -> "When it opens, each step will be recorded with its date and time stamp."
  - "Over 40 options to serve every use case." (promise card) -> "Over 40 options to serve every use case, when it opens."
  - "No subscription. Pay for what you use." -> "No subscription. When it opens, you pay for what you use."
  - New line under "Everything an association runs": "This is what it will cover when it opens."
  - "It follows the order the meeting already follows, ..." -> "When it opens, it will follow the order the meeting already follows, ..."
  - Price note: "Payments are taken by IT Services ..." -> "These are the prices for when it opens. Payments will be taken by IT Services ..."
- llms.txt: intro "It works offline (paper) and online (phones), and every step is recorded ..." -> "When it opens, it will work offline (paper) and online (phones), and every step will be recorded ..."; headings "What the home page says" and "Price, as stated on the home page" now say they are about when the products open; "Payments are taken" -> "Payments will be taken".
- `docs/DEPLOY-NOTES.md`: new section on how `site/` is deployed (own Pages project `townhall-site`, no Git integration, record the current deployment id first, preview checks, rollback).
- Second pass after an audit found present-tense product lines (text only; no prices, terms, payee or privacy meaning changed):
  - New notice in the hero, under the audience line: "Not open to the public yet. This page describes how Townhall Records will work when it opens." (new `.hero .soon` rule in `site.css`; no button or checkbox).
  - Old -> new, index.html: "brings method to" -> "will bring method to"; "It works both offline and online." -> "It will work both offline and online."; "answers these" -> "will answer these"; the four "Why" cards ("is written down", "is updated", "is published", "are done by the software") -> "will be ..."; the four "What it covers" cards (e.g. "Works offline, on paper ..." -> "It will work offline, on paper ..."; "Members are checked in" -> "Members will be checked in"); the three offline/online cards ("Members attend and vote" -> "Members will attend and vote"; "Some members in the room" -> "Some members can be in the room"); "All of it goes on" -> "will go on"; "has options that meet" -> "will have options to meet"; rule list ("sets" -> "will set"; "More than 150 regional rule sets to start from" -> "... are planned to start from"; "always have" -> "will always have"); heading "The association sets the rules" -> "will set"; the five Documentation lines and the "Voting is secret" card -> "will"; the six step cards -> "will"; price heading "You pay" -> "You will pay"; the "Six simple reasons" list ("It is simple", "are set", "Pay only when it is used", "it all goes") -> "will" forms.
  - llms.txt: "150 regional rule sets" -> "are planned", "bye-laws always" -> "will always", "is recorded" -> "will be recorded", "Pay for what is used" -> "You will pay for what is used", "how it works" -> "how it will work".
  - Left in the present tense on purpose: the labelled "Sample record" and its caption; "Designed for ...", "Not open to the public yet", "is built to help"; the price figures and the "These are the prices for when it opens" note; headings that are noun phrases; the legal note and the "software owned by" footer.
- `apps/api/public/version.json` and `release.json` (0.3.0) and the package.json versions are not changed: the home page 0.3.1 to 0.3.3 releases did not change them either.

## 0.3.3 - release date: 2026-12-01

Home page 0.3.3: `site/version.json` carries a release date (it was empty) and `/health` reports 0.3.3. No page text change. The version test now accepts a filled date.

Deploy of the home page: `wrangler pages deploy site --project-name townhall-site --branch main` from the repo root.

## 0.3.2 - release date: 2026-11-30 (deployment 7ec81b81, rollback 8276ca6b)

Home page 0.3.2: llms.txt and honest availability wording.

- New `site/llms.txt` (served as `text/plain; charset=utf-8` through `site/_headers`): short summary for AI assistants. Only facts from the home page, privacy, terms and /health; it says plainly that the four products are not open to the public yet. Prices appear only as the home page states them.
- Wording changed because /health says the four products are not live yet (old line -> new line):
  - index.html heading: "Try it now. It works. It helps the association." -> "Not open to the public yet. It is built to help the association."
  - index.html: "Call us and we will set up the first meeting or election with the association." -> "Call us to talk about a first meeting or election for the association."
  - terms.html: "By using Townhall Records you agree to the following." -> "The four products are not open to the public yet. When they open, by using Townhall Records you agree to the following."
  - privacy.html: "Use the form on the event page, or call (+91) 96503 97480." -> "Once the products open, use the form on the event page. Until then, call (+91) 96503 97480."
- Not changed: present-tense descriptions of what the product does (meta description, cards, steps) and the sample record, which is labelled as an illustration.
- KNOWLEDGE-MAP version line tidied. Tests: `apps/api/test/site-health.test.ts` (llms.txt links resolve, header set, no "your", no checkbox).

## 0.3.1 - release date: 2026-11-30 (deployment 8276ca6b, rollback 82701076)

Home page 0.3.1: honest 404 and a /health page (TR-1). The marketing text is unchanged.

- New `site/404.html`: gentle words, a link home, noindex, same look, absolute paths so it works at any depth. Cloudflare Pages answers 404 (not the home page with 200) for unknown paths.
- New `site/health.json`, served at `/health` through `site/_redirects`, with `application/json` and `no-store` set in `site/_headers`. It names the home page version and, for each of the four products, the state "not live yet". It claims no check that is not made.
- New `docs/SUBDOMAINS.md`: plan for product subdomains and what the owner must do. No DNS change made.
- `site/version.json` is 0.3.1. Tests: `apps/api/test/site-health.test.ts`.
- Merge note: merging the 0.3.0 home page branch conflicted only in this file; both sides were kept.

## 0.7.0 - release date: (blank, not released)

Rule-pack registry (TR-4). Research, not legal advice.

- New `packs/` folder: 338 JSON packs (122 from the countries research file, 51 US states, 165 migrated from line A), a JSON schema, a manifest with the SHA-256 of every pack, a coverage report (counts by confidence) and a generated lawyer-review list.
- Every value carries source URL(s), confidence and verify_with_local_lawyer. A value with no source URL is not written: it becomes an "ask the Organizer" entry.
- New resolver (`packages/engine/src/registry.ts`): pack by country + state + body type + date; a missing value, no pack, or two equal packs returns a question for the Organizer, never a guess.
- New script `scripts/build-packs-from-csv.ts` (`bun run build:packs`, `bun run check:packs`): deterministic, same input gives the same bytes.
- Audit round 1 fixes: a typed reading never drops a condition (line A values with a note or any extra key are text only; 26 typed readings remain, down from 250); the resolver returns a `confirm` text for values with a note or no typed reading; a country with state packs asks "which state?"; impossible dates such as 2026-13-45 are refused; docs say line A and CSV packs overlap unreconciled and only some line A fields are migrated.
- Audit round 2 fixes: no line A value has a typed reading any more (a bare number was read as "no upper limit", and caveats such as "14 clear days" sit in sibling fields `calledBy` and `noticeContent`, which are not migrated); typed readings remain only for CSV cells that are exactly "Yes" or "No" at high confidence (0 in this build, down from 26); the resolver returns `confirm` for every value with no typed reading, a note, confidence other than high, a lawyer-check flag, or a pack-level note, in plain words.
- New `docs/PACKS.md`. Line A packs and loader are unchanged. No deploy; `version.json` not changed.

## 0.3.0 - 28 Nov 2026 (build date; the release date is the day it is deployed, after an audit PASS)

New home page hero, ordered by the owner and designed for more impact.

- What: the hero now reads "Townhall Records brings method to" followed by four lines (Voter List Management, Attendance Management, Meeting Management, Election Management); the two sublines "It works both offline and online." and "With paper and without paper." shown as paired chips; the audience line "Designed for HOAs, AOAs, RWAs and residential / housing associations."; and a new strip of three promises right below the hero: every step recorded with date and time stamp, over 40 options to serve every use case, no subscription and pay for what you use. The old line about "madness" is gone.
- Why: the owner saw the live headline and asked for a clearer, stronger message that names what the product manages and who it is for.
- Where: `site/index.html` (hero and new `.proof` strip), `site/site.css` (new rules at the end, marked "hero v0.3.0"), `site/version.json` (new, served at /version.json), `apps/api/public/version.json`, `apps/api/public/release.json`, `KNOWLEDGE-MAP.md`.
- How: navy and gold look kept; the four products are a numbered list; the sample dated record on the right now appears line by line (CSS only, no script, off for people who prefer reduced motion); no images, no libraries; on a phone the record moves under the text and the promises stack.
- Logic (the number): "over 40" is counted from `packages/engine/src/rules.ts`: 30 rule parameters (`PARAMS`) plus 15 on/off options (`OPTIONS`) = 45 settings an association can set per event, so "over 40" is true. The 165 rule sets (7 in `rule-packs.json` plus 158 in `rule-packs-extra.json`, no overlap) are a different count and the page's existing "More than 150 regional rule sets" stays true.
- Pricing check: the promise matches the existing Price section (Rs 499 per meeting, Rs 1,499 per election; pay per use, no subscription). The three-cup price list in memory belongs to the games, not to Townhall.
- Input: none (static page). Output: the home page; title, meta description, canonical, Open Graph and Organization markup are unchanged.
- Tests: HTML tag balance and duplicate ids checked by script (clean); `#how` anchor exists; no `madness` left; colour contrast computed (lowest 5.6:1 on the brass button, all text 9:1 or better, AA passed); layout inspected for 375px width by static reading of the media rules (not opened in a browser on this low-memory laptop: unverified visually); mark 139 untouched. Audit by a different session is still to be done.

## 0.2.2 - 25 Nov 2026

- The home page content was rewritten from the association's point of view.
- The small mark was added to the three marketing pages (home, privacy, terms) with its approved style; the guard test now covers `site/` too. The privacy and terms menus use the same words as the home page.
- After the first audit round: removed a phone-answering promise the page could not support, replaced the heading "Work done in minutes" (a time claim) by "Work done by the software", and the receipt code now says "each online voter" (paper voters are not promised one).

## 0.2.1 - 25 Nov 2026

- The small mark १३९ (6px, bold, dark blue, thin dark red line under it) at the very top centre of every page, above the header. It does not move content, cannot be clicked, and is hidden from screen readers. A test (`apps/api/test/mark139.test.ts`) checks every page. The work listed below under "Not yet versioned" is still not versioned.

## Not yet versioned (work done after 0.2.0, nothing of it deployed)

This work is in the code but has no version number yet. Give it one (suggested 0.3.0) in the pull request that deploys it.

- 1 Dec 2026: tests only: the ID-fragment check in `transparency.test.ts` now uses a secret (`ZQXW`) that cannot occur inside a hex hash or a timestamp, and the test people in `packages/engine/test/helpers.ts` carry one non-ASCII letter so their names cannot occur by chance inside random hex or base64; the "must not contain" checks are unchanged. Each still fails when the secret is leaked. No src change.
- 1 Dec 2026: `packages/signin` 0.1.2: a rate-limit store that answers with a non-number now makes `requestCode` / `verifyCode` fail closed (before, the limit was silently off). Not wired into the app, not deployed. See `packages/signin/CHANGELOG.md`.
- 30 Nov 2026: new shared package `packages/signin` 0.1.0 (TR-2 first slice: e-mail-ID code sign-in, signed session token, roles per society, sign-out). Not wired into the app, not deployed; `version.json` not changed. See `docs/SIGNIN.md` and `packages/signin/CHANGELOG.md`.
- 14 Nov 2026: added the knowledge map (what this repository is for and what the other repositories are for).
- 2 Nov 2026: Team Desk, one common page for Organizer, Host/Co-host and Attendance Monitor; parts a role may not use are greyed out, with the reason written out; works on a phone.
- 2 Nov 2026: a meeting's title or place can be edited; after the notice, the change is mailed to flat holders who have an e-mail on the list, with the old and the new words.
- 2 Nov 2026: an agenda point taken off after the notice went out is marked withdrawn, never deleted; the reason and time stay in the log and the report.
- 2 Nov 2026: if the Attendance Monitor is absent, an Organizer or Host can take over the check-in, hand it back, or replace the Monitor; every change is a signed log entry with the reason.
- 2 Nov 2026: flat list kept in the model; request to correct a name.
- 2 Nov 2026: new marketing site (home, terms, privacy, sitemap, headers) and plain "how to fix" sentences for four new error codes.
- 2 Nov 2026: verifier bundle rebuilt, and a test pins the two copies of it as identical.
- 29 Oct 2026: Townhall website and logo; more roles (Chair, Secretary, Treasurer, Auditor and others) and association kinds (NGO, Association, Club, Other); wording that says payment is collected by IT Services by Rajat Agarwal through Razorpay.

## 0.2.0 - 27 Oct 2026

Screens arrive.

- First screens for the public page, the team desk and the voter page (12 addresses, laptop and phone, English and Hindi).
- Plain-words error messages that say how to fix each problem.
- Phone and laptop designs.
- A test grid that opens the screens in a fake browser (69 tests, 117 cases).
- Release file (`release.json`), What's new page and installable app shell added.
- Deploy script and scheduler worker written, not run.

## 0.1.0 - 24 Oct 2026

Engine and rules. First recorded state of the product (work started 23 Oct 2026).

- Signed, tamper-evident record of every action; public page built from that record; sealed report when the event closes.
- 158 rule packs for different regions, plus a society's own rules.
- Online and printed ballots, 4-digit check-in, privacy requests, per-person erasure.
- Flat list upload from a PDF, team limits, attendance photo with time and place.
- Payments through IT Services by Rajat Agarwal (test mode only until the owner switches payments on).
