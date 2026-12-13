# Changelog

Townhall Records (meetings, voter lists and elections for homeowners associations; the home website, home.townhall-records.com, is for every country; the American HOA site, hoa.townhall-records.com, is its own set of pages). Newest first. Dates are in IST (India time).

The live version file is `apps/api/public/version.json`. The older in-app release file `apps/api/public/release.json` (read by the "What's new" page) carries the same two versions.

Rule: every deployed change gets a new version (MAJOR.MINOR.PATCH), a new entry here, an updated `version.json` and an updated `KNOWLEDGE-MAP.md`, all in the same pull request.

## Unreleased / tests

Tests only, no version change: the ledger webhook test stamps events from the harness clock instead of the real date (the site-summary test failed from 1 Dec 2026).

## 0.3.9 - in-app product (apps/api) - release date: 2026-12-13 (not deployed; CI and two audits before any deploy)

Officials' names on the public routes are masked on output (DEC-P06-001; coordinator option A, 13 Dec 2026; supersedes the public-log part of DEC-P06-003).

- GET /api/events/:id/log, GET /api/r/:id (the page, including the embedded aoa-data) and GET /api/r/:id/data (model and log) show masked official names. The stored signed log is not changed and nothing is re-sealed, so past events are masked on output too.
- Public pages and public JSON carry a notice (apps/api/src/public-mask.ts, PUBLIC_OFFICIAL_NOTICE). Wording needs owner approval, and it was CORRECTED after audit A (the first text wrongly said a masked name cannot be matched against its hash): "The names of committee members, officers and observers are masked on this public page. The signed record keeps the original names. Someone who already holds a list of possible names could still check a name against the signed record by recomputing its fingerprint. The organizer can see the original names when signed in."
- The authenticated full read is GET /api/events/:id/officials/full (Organizer token).
- INTERNAL_SECRET is compared in constant time (M7).
- Not changed in 0.3.9: M1 (internal person ids on public JSON, model.people[].pid). Not removed: the report model is part of the sealed and verified data (the verifier recomputes it and compares), the desk sign-in link carries the person id, and the public verifier and the Organizer screens read it. Removing it would break verification of every sealed report.

Verification (coordinator decision, 13 Dec 2026, DEC-P06-018):
- The sealed report bytes and the stored chain stay exactly as sealed. Nothing is re-sealed.
- NEW GET /api/events/:id/report/original (Organizer or Host sign-in): serves the sealed file byte for byte. It verifies.
- NEW GET /api/r/:id/check (public): the SERVER verifies the raw stored chain and the sealed file and returns only the result (intact or not, chain, figures, seal, key, entry count, times, head hash). No names and no sealed digest leave the server. The verify page by event code uses it and still says "The record is intact", with names shown masked.
- The public report page and download are the masked public view: file name `...-public-view.html`, header `x-townhall-view: public-masked`, a notice that it is not the sealed file, and the button reads "Download the public view (names masked)". A saved copy of it dropped on the verify page is recognised and explained (it is not shown as tampering).
- OWNER-APPROVAL WORDING (new sentences, not invented as legal text; for the owner to approve or change): (1) PUBLIC_VIEW_NOTICE in apps/api/src/public-mask.ts ("This is the public view of the report, with names masked. It is not the sealed file, so its fingerprint is not the signed one. The record is checked on the server over the original; to check the sealed file itself, use the original file the organizer holds."); (2) on the verify page: "Names are shown masked." with "The names of committee members, officers and observers are masked on this public page. The signed record keeps the original names. To check the sealed file itself, use the original file the organizer holds."; (3) "This file is the public view of the report." with "Names are shown masked in it, so it is not the sealed file and cannot be checked against the seal. Type the event code below to check the record, or choose the original file the organizer holds."; (4) the button text above. The notice of DEC-P06-018 itself is unchanged.

Second round (coordinator audit A on c95a3c1, 13 Dec 2026):
- B1 (design, OWNER DECISION): the log entry hash is an unkeyed SHA-256 over the whole entry, name included, and the public log keeps hash, seq and time, so a person with a list of candidate names can still confirm a masked name. The notice now says so (wording above, for owner approval). The forward-only fix (new official_set entries hash a masked display name plus an HMAC of the real name under a server secret, the real name encrypted under the subject key; old events keep their stored chain, no re-seal) is designed in the shared notes file p06-official-hash-design-039.md and NOT implemented: it changes the log entry format, the replay and the browser verifier, so it needs the owner's decision.
- M1: the mail key is checked BEFORE any passcode or log entry is written (issueLogin, /api/auth/request, /api/auth/lookup, the super console request); every address, known or not, gets the same 503 `mail_unavailable`. Test: nothing in outbox, passcodes or log.
- M2: the public PDF is the masked public view: file name `...-public-view.pdf`, header `x-townhall-view: public-masked`, a line saying so, no `x-report-sha256` header and no "Report file SHA-256" line. The page button reads "Download the public view as PDF (names masked)". The mailed PDF to the Returning Officer is unchanged.
- M3: the scanner skips only the exact masked e-mail form (eight stars, then at most four visible letters before the @).
- M4: names containing & < > " or a backslash are masked in the embedded data too (the escaped script form and the HTML form). A name of fewer than four characters is replaced only where it stands alone as a whole value.
- Not changed: free-text fields of an official (designation, authority, note, group label) are published as typed; the Organizer must not type a name there.
- Weak static-wiring tests were replaced by behaviour tests.

Fourteenth round (coordinator audit M, 13 Dec 2026):
- F-2 flat reset: POST /api/events/:id/flats/:flat/unlock (Organizer or Host of that event; audited like every request; nothing is mailed) resets only the guess epoch of that flat; tests: 401 without a token, 403 from another event, 404 for an unknown flat, 400 for a malformed escape, no mail.
- F-3: a capture that carries OUR payment id but another order id is answered "not ours (order differs)", nothing is recorded as paid, and the owner is mailed once per Razorpay payment id (owner pool); a capture that carries no payment id of ours stays a silent "not ours" (it is another site's). Test.
- F-4: the signed-in privacy route now also answers 429 and 410 with the grievance e-mail address (test for the 429).
- F-8: the retention erasure loop of the scheduler has its own try per event like the close loop (tick_erase_failed alert row); the site summary is still pushed. No dedicated test (it needs an erasure that fails).
- F-7: the sentence about TEST_MODE refusing "every route" was not exact; it is corrected above: the four open routes are skipped by that block.
- F-5 and F-6 (documented, no change): the "too many codes asked" alert mail to a person is sent once an hour and not retried when it fails; trip alerts beyond 10 a day per event are dropped (the owner sees the counters). F-9 (accepted): key_hash in docs/payments/0013 is rotated by the owner at go-live.
- B-1 CONSOLE LOCK-OUT RECOVERY (an explicit accept-or-change decision for the owner): after 10 counted wrong guesses in 24 hours the owner's correct console code is refused (typed sign-in is off for the console; there is no e-mailed link for the console). It needs a live console code first, which exists only for 15 minutes after a request that needs the OWNER's e-mail address, so a stranger can only guess in the 15 minutes after the owner's own request. Verifying over the cap would allow about 20 guesses an hour per live code, about 16 percent a year, so the cap is kept. RECOVERY = break-glass, exactly: `POST https://<the site>/api/internal/unlock` with headers `x-internal-secret: <INTERNAL_SECRET>`, `x-device-id: owner-break-glass-0001` and `content-type: application/json`, body `{"kind":"console"}`; answer `{"unlocked":true}`. Example: `curl -X POST https://example.invalid/api/internal/unlock -H "x-internal-secret: PLACEHOLDER" -H "x-device-id: owner-break-glass-0001" -H "content-type: application/json" -d '{"kind":"console"}'`. The same call with `{"eventId":"...","personId":"..."}` (or `{"eventId":"...","flatNo":"..."}`) resets one person or flat completely, including their code-request budget. Test: after the cap the correct code is refused, after the break-glass call it works.

Thirteenth round (coordinator audit N, 13 Dec 2026):
- T-01 member notices (a title or place change mailed to up to 500 holders): they use their OWN mail pool (MAIL_NOTICE_POOL, default 30 of 90, from a daily limit of 40) and never the sign-in pool; they go out after the answer (waitUntil) in production; one notice batch per event per hour and 3 a day (a second edit inside the hour sends nothing more, the notice links to the full record with the old and the new words); each member is mailed once per batch and who was mailed is recorded (hashed) so a retry never mails twice; basics can only be edited before the event goes live (it already froze on live and closed; voting opens only after that). The sign-in pool never falls below a quarter of the day. Pools at the default 90 a day: owner 10, creation 10, alerts 10, member notices 30, everything else (sign-in codes) 30. Tests: notice pool used up leaves sign-in codes and the staff counter untouched; second edit inside the hour sends nothing, an edit two hours later does; the queued answer and one mail per member.
- T-02 refunds: a refund webhook is stored only when the payment belongs to this site (found in ledger C), otherwise ignored ("refund not ours"); the totals sent to ledger B can only contain this site's refunds. Test.
- N-b: a malformed %-escape in a flat number answers 400, not 500. N-c: when the organizer's code mail cannot be sent the event is still created, and the caller gets 201 with the event id, mailSent false and the way back in (no orphan without an answer). N-a (accepted, documented): the 429 after 10 wrong guesses from one client shows that a live code exists for that person; the client only learns it by guessing, and the live code is 15 minutes old at most.
- COMPLETE LIST OF SETTINGS AND BINDINGS (defaults; * = deploy gate): see the message to the coordinator and the table below.
  DEPLOY GATES (must be set, nothing safe without them): PEPPER*, MASTER_SECRET*, SIGNING_KEY*, INTERNAL_SECRET* (503 without), SUPER_EMAIL*, GRIEVANCE_NAME* and GRIEVANCE_EMAIL*, MAIL_FROM* with RESEND_API_KEY* (or a MAILER binding), PUBLIC_ORIGIN*, TURNSTILE_SITE_KEY* and TURNSTILE_SECRET* (off when unset: a documented risk), PAY_SERVICE_KEY*, PAY_SITE*, RAZORPAY_WEBHOOK_SECRET*, OWNER_LEDGER_KEY*, TARGET* (a [vars] entry of apps/cron, the host the scheduler calls), ALERT_URL* (cron monitor, a Worker variable). MUST BE UNSET: TEST_MODE, AUDIT_PUBLIC_READS, PAY_WEBHOOK_SECRET. OPTIONAL: PAY_SERVICE_URL (default the central service), MAILER and MAILER2 (bindings), MAIL_DAILY_LIMIT (90), MAIL_OWNER_RESERVE (10), MAIL_CREATE_POOL (10), MAIL_ALERT_POOL (10), MAIL_NOTICE_POOL (30), CREATE_PER_ADDRESS (3).

Twelfth round (coordinator audit K, 13 Dec 2026):
- Alerts: the "already told" claim is taken atomically and GIVEN BACK when the mail failed, so a failed trip alert is tried again at the next trip (test with the alert pool used up). Tests also show the daily trip alert once per 24 hours, again after a day, and not again inside the day.
- Floods (tests): a console flood from 150 addresses gives one console code mail per 10 minutes and the owner still signs in afterwards; an event-creation flood stops at its own pool (10 at a daily limit of 40) and staff code mail is untouched.
- Payments: a concurrent delivery that hits a busy conflict is retried (the error goes back, nothing is filed held, the owner is not alerted); for a reschedule fee the postponement is applied AFTER the payment is recorded and marked done only after it applied; if it cannot (the event closed in between) the owner is told (postpone_not_applied) and the redelivery tries again; not covered by a dedicated test (it needs the event to close between two statements), the existing reschedule test still passes.
- The scheduler closes each live event in its own try: one failing event is recorded (tick_close_failed, "failed" count in the answer) and the others are still closed (test).
- The public PDF gets the same output masking as the HTML route before it is drawn (defence in depth).
- apps/api/package.json says 0.3.9.
- Corrections to earlier text: a vote after close is answered 403 not_live (nothing is appended); the OFFICER's handshake confirm after close is 403 event_closed (staff rules), the VOTER's is 409; TEST_MODE: the host rule and the missing-secret rule both skip /api/health, /api/terms, /api/schema and /api/packs, which answer on any host, and a MAILER binding together with TEST_MODE is NOT refused: bindings are how the tests inject mail, and the host rule is the protection (decision, flagged for the owner).
- AGGREGATE RESIDUAL RISK (accepted, flagged for the owner): a typed-code guess is possible only against a LIVE code. Per subject the daily cap of 20 typed guesses is about 0.73 percent a year (console 10 a day, about 0.37 percent). Across an event with 100 flats the worst case (an attacker who always has a live code for every flat, every day of a year) would give about 1 - (1 - 0.0073)^100, roughly 52 percent that at least one flat is guessed. In practice a live code exists only for 15 minutes after a desk issue (voter codes) or after a request that needs the registered e-mail (staff), and a code is burned after 5 wrong tries, so the real figure is smaller by orders of magnitude; voter codes are issued by the officer at the desk and are short-lived. The owner should accept this knowingly or ask for longer codes.

Eleventh round (coordinator audits I and L, 13 Dec 2026):
- Console request (timing oracle): every request now does the same steps (reads the owner mail pool, writes one counter, compares in constant time); the code is issued and mailed AFTER the answer (waitUntil) for a match, and nothing for a non-match. Test: with a host context the answer is out and no mail call has happened yet. Missing SUPER_EMAIL, an owner pool that is used up, and a console code that could not be mailed are each written once a day to super_admin_actions (super_email_missing, owner_mail_pool_exhausted, console_code_not_mailed) and logged as PLATFORM ALERT lines; they are never silent. SUPER_EMAIL is a DEPLOY-GATE setting.
- Public PDF label: implemented since round 2 (pdf.ts PdfOptions.publicView prints "This PDF is the public view of the report, with names masked. It is not the sealed file ..." and the digest is left out); now asserted by a test on the PDF text.
- TEST_MODE: the host rule uses the exact host (localhost, 127.0.0.1, ::1, *.localhost); tests: http example.com with no PUBLIC_ORIGIN, localhost.example, and /api/pay/test-confirm on both are 503, localhost and app.localhost are fine.
- Security alerts have their OWN mail pool (MAIL_ALERT_POOL, now default 10 of 90, from a daily limit of 40; pools: owner 10, creation 20, alerts 20, everything else 40): they cannot starve sign-in code mail and the other way round (test). At most one alert per subject per 24 hours (a burned code also counts once a day per subject) and at most 10 a day per event. The staff unlock mails the person at most once an hour per person.
- Turnstile is also asked for on /api/auth/verify and /api/super/verify when the keys are set (never fails open when configured); the desk and the owner page send the token.
- Privacy forms: a request that cannot be filed is NEVER answered "received": over the daily cap the answer is 429 with the grievance e-mail address, and after the private details were erased (410) the answer also names the grievance e-mail. GRIEVANCE_EMAIL is a deploy-gate setting.
- Second capture of a paid payment: already caught (ourPayment finds the original "created" row, the payment table is append-only), recorded as held_second_payment with an owner alert; the test uses a real second capture with a different Razorpay payment id.
- ID documents: the last digits of an ID document are NOT stored or published: docLast4 is always null in the entry and in the attendance table (the field is kept only for old reports); only the kind of document and who checked it appear. A test asserts doc_last4 is null. For the owner: nothing to approve, nothing was changed.
- A mail that a provider refuses is reported as mail_provider_failed (503), not as a quota problem.
- Web-hook test signature uses the exact raw bytes; the owner e-mail and the person e-mail are compared after the same Unicode (NFC) normalisation as e-mails are stored.
- Not changed, for the owner: maskEmail (public masked rows show up to half of the local part and the whole domain) is the owner's rule A6 and is left as it is; the terms-box-first answer on /api/auth/verify still shows whether a person id exists to someone who already knows the public event and person ids (accepted, the code is still needed); receipts (?check=) are random codes the voter holds and are not linked to flats by the ballot design (not re-verified in this round).

Tenth round (coordinator audit J, 13 Dec 2026):
- ROOT FIX for the anonymous lock-outs: a guess is charged ONLY when it is made against a LIVE code (unused, unexpired, not locked). A guess when no live code exists cannot succeed, so it gets the same neutral 401, changes no counter and no state. Consequence: a stranger who knows only public ids (event id, person id, flat number) can NOT lock the owner console, a named staff member, the Organizer or a flat out of anything unless a live code exists, and then only for that code's life (15 minutes): the per-code lock of 5 tries stays, so a stranger can burn a live code, and the person then asks for a new one, which needs the registered e-mail address. When a code is burned by wrong guesses the person gets ONE alert mail (not one per attempt; the owner for the console, the Organizer for a flat). The hourly and daily tiers and the strict per-subject-and-client tier count only guesses against a live code; the brute-force bound is therefore at most 5 guesses per code that the person asked for, and the daily cap of 20 stays as a second bound. Tests: 100 wrong guesses with no live code leave typed sign-in working (people and console); a stranger's guesses do not use the real client's tries; a burned code gives one alert and a new code works; parallel guesses; the daily cap with live codes; the midnight slide.
- Alerts at verify time: at most one per subject per 24 hours (it was one per 10 minutes), plus one per burned code; they are sent after the answer (waitUntil) when the host allows it.
- Event creation (POST /api/events) has its OWN mail pool (MAIL_CREATE_POOL, now default 10 of the 90 a day, only when the daily limit is 40 or more; below that every pool shares the whole limit, which also holds for the owner reserve of the sixth round, whose threshold was 20 before this round), so it cannot starve sign-in mail, and sign-in mail cannot starve it; at most 3 events a day per organizer address and 10 a day per IP. The event is unusable until the Organizer types the code from the e-mail (already so), which is the proof of mailbox; no separate "pending" state was added. Pools: owner 10, creation 20, everything else 60.
- TEST_MODE confirmed: with TEST_MODE on, any request whose host is not localhost (and any with a non-local PUBLIC_ORIGIN or a mail key) answers 503 on every route EXCEPT /api/health, /api/terms, /api/schema and /api/packs (the missing-secret block that holds the host rule skips those four, which answer in any case), including /api/pay/test-confirm and the sign-in routes (test). The test outbox is only filled through mail sent by the same process, and it has no read route.
- CREATE_PER_ADDRESS (default 3) is the number of events a day for one organizer address; the test harness sets it high.
- Minors: an intent (stop, cancel, complete) is marked done only after the close worked, so a failed close does not use it up. The owner suspend of an event that has started or closed is already refused (409), so it never reaches the chain.

Ninth round (coordinator audit H, 13 Dec 2026):
- Already done in round 8 and re-checked: voter paths after publication (session_resumed, passcode_locked, terms_accepted, attendance_marked, device_bound), and the second factor on code requests (B2 and B3). New: closing the event now also VOIDS every handshake still open (tested).
- M1 guess budget lowered: 20 typed wrong guesses per person or flat per sliding 24 hours, 10 for the console. Accepted residual risk: 20 a day is 7,300 a year against 1,000,000, about 0.73 percent a year for an attacker who never stops and is never noticed (an alert mail goes out when the cap trips); console 10 a day is about 0.37 percent. The e-mailed link needs its token and adds no guesses.
- M2 staff unlock: resets ONLY the guess counters (never the code-request budget), refuses to unlock the Organizer (403: only the owner's break-glass unlocks the Organizer, so a Host cannot reset the Organizer for ever), keeps the access_audit row of the request and mails the unlocked person. The owner break-glass still resets everything.
- M4 TEST_MODE: every route answers 503 when TEST_MODE is on and the request arrives on a host that is not localhost (127.0.0.1, ::1, *.localhost), or PUBLIC_ORIGIN is not local, or a mail key is set. NOT included: "PAY_SITE set", because the payment tests use TEST_MODE with a payment site; a production deploy has a public host name, which the Host rule catches. The deploy plan still says TEST_MODE must be UNSET.
- Owner alerts: the "already told" mark is set only AFTER a successful send, so a failed alert (owner pool used up, provider down) is tried again on the next delivery; each failure is recorded as alert_mail_failed. Owner alerts use the reserved owner pool that anonymous traffic cannot touch. Tested.
- Anonymous POST /api/events/:id/privacy/contact: at most 30 filed per event per day and 500 for the whole service per day; over the cap the answer is the same and nothing is filed, so the public log cannot grow without limit. A request that cannot be filed (over the cap, or after the private details were erased, which answers 410) should be sent to the grievance e-mail shown by GET /api/privacy/officer.
- GET /api/privacy/officer no longer defaults to a named person: with GRIEVANCE_NAME unset it says the name is not set up and configured:false. GRIEVANCE_NAME and GRIEVANCE_EMAIL are DEPLOY-GATE settings.
- The daily-cap refund is exact: a request with a right link token gives its slot back once (it used to be given back twice).
- Cron: apps/cron/worker.mjs reports a failed tick to ALERT_URL (a Worker variable, a monitor or webhook the owner sets). With no ALERT_URL it is only in the Worker log: the owner must watch it (deploy plan section 9, monitoring).

Eighth round (coordinator audit G, 13 Dec 2026):
- G1/G2 handshake after close: a completed voter link reopened after the report is published resumes (no 500) and appends nothing; confirming an attendance handshake from the VOTER side after the event is closed answers 409 `event_closed`; the OFFICER side (staff route) answers 403 `event_closed`; starting one is refused by the staff rules. Tests in offline.test.ts.
- SYSTEMATIC TABLE of every chain append (grep of every `.add(` in apps/api/src/handler.ts) against the allow-list of migrations 0004 and 0009 (clone_linked, anchor, platform_action, contacts_read, key_destroyed, report_emailed, vote_rejected, person_erased, privacy_request, privacy_resolved, subject_access):
  - ON THE ALLOW-LIST: clone_linked, anchor, platform_action (reconcile, suspend, audit read), contacts_read, key_destroyed, report_emailed, vote_rejected, person_erased, privacy_request, privacy_resolved, subject_access.
  - GATED BY THE STAFF RULES (canDo refuses every action once the event is closed, except read_contacts and erase_data): options_set, rule_changed, rule_change_rejected, roll_set, holder_added, evidence_filed, option_overridden, custom_rule_set, official_set, official_removed, official_attendance, point_added, point_amended, basics_set, point_withdrawn, point_removed, name_change_requested, role_appointed, role_removed, label_set, checkin_takeover, agenda_published, event_started, schedule_set, attendance_marked (staff route), passcode_issued (voter code), point_opened, point_extended, handshake_started, mobile_confirmed, paper_issued, paper_reissued, paper_voided, payment_state (createPayment).
  - ONLY BEFORE THE EVENT EXISTS: event_created, rules_initialized, role_appointed, terms_accepted, roll_set, point_added, official_set, custom_rule_set, option_overridden, holder_added, clone_linked (event creation and clone).
  - GATED BY THE CLOSED CHECK (new or earlier in 0.3.9): passcode_issued (login), passcode_locked, terms_accepted, email_verified (not appended after publication), session_resumed (not appended after publication), passcode_locked and terms_accepted on the handshake and voter paths, attendance_marked and device_bound in hsComplete (409 after close), payment_state in markPaid (refused after close or publication, held instead), event_postponed (reached from a staff intent or from markPaid).
  - ONLY WHILE THE EVENT RUNS: point_closed, ballot_box_sealed, result_computed, event_closed (the close itself, by staff close_event or the scheduler for live events), vote_recorded and vote_cast_open (a vote after close is answered 403 not_live and nothing is appended), event_suspended (only before the start).
- G3/G4/G5, ROOT CAUSE: asking for a sign-in code needed only PUBLIC data (event id and person id). Now POST /api/auth/request needs the person's REGISTERED E-MAIL as well, and POST /api/super/request needs the OWNER'S E-MAIL. Only on a match is a code issued and mailed; every other request gets the same {sent:true} and costs no mail, no quota and no code; the comparison is constant time and the same work is done for every request. The pools, caps and Turnstile stay as defence in depth. UI CHANGE FOR OWNER APPROVAL: the desk page "Send me a new code" and the owner console now ask the person to type their e-mail address (new field and two new sentences: "Your e-mail address", "Type your e-mail address first. It is the address the code is sent to."). The e-mailed one-tap link and /api/auth/lookup (event id and e-mail) are unchanged. The console's recovery from a lock-out stays the owner break-glass (POST /api/internal/unlock).
- Minors: the payment alert is keyed by payment AND reason (a second different reason is mailed); a code mail that fails to send restores the earlier code (login and console) instead of leaving none; the buyer's checkout reply on a closed event is recorded as held (200 held_for_review), no 409; the prune deletes only expired keys (alerted:* and ltok:* older than 2 days); TEST_MODE together with a public https PUBLIC_ORIGIN is refused (503), as is TEST_MODE with RESEND_API_KEY; guess counters are now a true sliding window (six parts of the hour), while the plain request caps (rateLimit, fixed windows) can still pass up to twice their figure at a window edge, which is accepted because they only slow things down; the "terms box first" answer on /api/auth/verify still shows whether a person id exists to someone who knows the public event and person ids (accepted: the code itself is still needed); a very short official name can remain inside running text on a public page (accepted, documented); release.json now points to CHANGELOG 0.3.9.

Seventh round (coordinator audit E, 13 Dec 2026):
- The one-tap link is no longer a client flag. Every login code e-mail carries a link token (hex, in the link only, stored hashed and bound to THAT code). After the daily cap trips, typed sign-in is off and only a request with the right link token is accepted; a right token costs no shared budget, and made-up tokens or link:true get a refusal that touches nothing. The console has no emailed link in this build: a locked console is freed by the owner break-glass (POST /api/internal/unlock, x-internal-secret) or by waiting out the window.
- The daily cap is a SLIDING 24 hours (hourly buckets summed, no midnight doubling): 60 typed wrong guesses per person or flat, 20 for the console. Accepted residual risk, worked out: 60 a day is 21,900 guesses a year against 1,000,000 codes, about 2.2 percent a year for an attacker who never stops and is never noticed (an alert mail goes out when the cap trips); console 20 a day is about 0.7 percent. The emailed link needs the token, so it adds no guesses. A person's own device, the Organizer and the owner can always recover.
- STAFF RESET (new): POST /api/events/:id/people/:pid/unlock (Organizer or Host of that event, audited like every request) starts the guess and request counters of a person of that event from zero. If the Organizer is the one locked out, another Host or the owner's break-glass does it.
- Console code request: the owner mail pool is checked BEFORE a code is issued, so a live code is never voided unless a new one can really be mailed; one console code mail per 10 minutes whoever asks.
- Per client: 3 code requests an hour per person and client (429, never silent); in total at most 4 code mails per person an hour (30 from a device that signed in before), then one alert mail to the person.
- A voter (flat) trip now alerts the Organizer by mail. The owner is mailed once per held or wrong-amount payment (also on the checkout reply path), a failed alert mail is recorded in super_admin_actions (alert_mail_failed) instead of being lost.
- handler.ts is CRLF again on every line. KNOWLEDGE-MAP.md says 0.3.9.
- Tests: link token, strangers cannot spend the link, the sliding window across midnight, the staff reset (own event only), the voter alert, the console never voiding a live code, a flood costing at most 4 mails, once-only payment alerts, migration 0011 re-applied changes nothing.

Sixth round (coordinator audit F, 13 Dec 2026):
- F1 sign-in after publication: the chain accepts only a few entry types once a report is published (migrations 0004 and 0009), so the sign-in bookkeeping entries (passcode_issued, passcode_locked, terms_accepted, email_verified) caused a 500 for every known person, and a difference from the unknown ones. NO migration: after publication these entries are simply not appended (the request audit already records every sign-in); before publication nothing changes. Edge: a person who never signed in before publication gets no email_verified entry afterwards, so the rules still see them as unverified (the Organizer, who always signed in, is unaffected). Tests: staff, an appointed-but-never-signed-in host, wrong codes for staff and voters, the console, same answer for known and unknown.
- F2 owner mail pool: 10 of the 90 daily mails (MAIL_OWNER_RESERVE) are reserved for the owner (console code, console alerts, payment alerts); everybody else shares the rest. The owner is mailed at most one console code per 10 minutes whoever asks (later asks are accepted silently); a mail failure for the owner is logged as a PLATFORM ALERT and the answer stays neutral.
- F3 code mails: at most 4 code mails per person per hour from outside (30 for a device that has signed in before); when the budget is used up the person gets ONE alert mail an hour. TRADE-OFF for the owner: an attacker can still use the 4 mails an hour, and a person on a new device waits for the next hour or asks the Organizer or the owner for a reset, in exchange for the inbox and the quota being safe. Turnstile is now also asked for on /api/super/request (the owner page sends the token). With no Turnstile keys the check is OFF (DEC-P06-010): that is a DEPLOY-GATE item for the owner checklist and a documented risk; with the keys set it never fails open.
- Sign-in mails are sent after the answer in production (waitUntil), so a known and an unknown person are answered at the same speed and a provider refusal cannot show.
- A second capture on an already paid payment is held (held_second_payment) and the owner is mailed; a wrong-amount capture is filed as held (held_amount_mismatch) and shows as "held" in the owner ledger; alerts use the owner pool.
- TEST_MODE=1 together with RESEND_API_KEY: every route answers 503 (refuses to run). A TEST_MODE with PAY_SITE is NOT refused (the tests use it): the deploy plan must state that TEST_MODE is UNSET in production.
- A login code is single use even under parallel correct guesses (conditional update).
- The scheduler tick prunes old guess counters and trip markers.
- migrations/0011 header now says it is applied by the normal migration run (indexes only).
- Not changed: the console typed-code lock (30 wrong guesses a day) lasts until the end of the day, up to 24 to 48 hours with the window overlap; the break-glass restores it. A hard-limit refusal stays counted (documented). Voter sign-in asks for the terms box before checking the code, so it shows whether a public flat number has accepted the terms (no private data).

Fifth round (coordinator audit D, 13 Dec 2026):
- D1 daily cap: besides the hourly tiers, wrong guesses are capped per subject per day (150 for a person or flat, 30 for the console; fixed day windows, so a boundary can allow up to twice the figure). When it trips: one alert e-mail; typed-code sign-in for that subject is OFF for the rest of the day; only the e-mailed one-tap link (the desk sends link:true) may try, under a budget of 30 wrong tries a day shared by everybody (a client can spoof the flag, so that budget is what bounds it); the owner break-glass or a staff reset also frees the subject. Roughly 150 guesses a day is about 5 percent a year of the 10^6 space for an attacker who never stops; this is the accepted residual risk, so keep the 6-digit codes only with the alerts watched.
- D2 held payments: the owner ledger shows status "held" with held_reason (held_event_closed or held_mark_failed) and the owner is mailed (SUPER_EMAIL) for every held capture and every wrong-amount capture. MANUAL REFUND PATH: open the payment in the Razorpay dashboard (payment id and txn id are in the ledger row) and refund it, or decide to accept it by hand; then the refund arrives as a refund webhook and is filed in ledger C.
- D3: the event-wide limits on sign-in (60 per 10 minutes) and voter sign-in (600 per 10 minutes) no longer refuse anyone; they are per address and event now, and the event-wide figure is only a log alert.
- D4: the console has no global refusal; per-client caps refuse, the global figure (60 an hour) is a log alert, and the owner has the break-glass route.
- D5: markPaid itself refuses (event_closed) a payment on a closed, cancelled or suspended event or after the report is published, so the webhook and the checkout reply hold it exactly like the checkout link does; the held reason is the real cause.
- D6: in production a mail key without MAIL_FROM is not a configured mail sender: the neutral 503 mail_unavailable is answered and nothing is stored.
- Minor: the per-code try count in passcode.ts is load-then-save and is not the real limit (stated in a comment); forged webhook signatures are logged at most 20 per 10 minutes per client; the receipts ?check= route is a membership test by design (the receipt is a random code the voter holds; it exposes only whether that code is on the public list). ENV LIST for the deploy plan, besides the ones already named: GRIEVANCE_NAME, GRIEVANCE_EMAIL, MAILER and MAILER2 (bindings, optional), MAIL_DAILY_LIMIT (default 90), MAIL_FROM (required with RESEND_API_KEY), PAY_SERVICE_URL (default is the central service), PAY_SERVICE_KEY, PAY_SITE, PAY_WEBHOOK_SECRET (test only), RAZORPAY_WEBHOOK_SECRET, OWNER_LEDGER_KEY, PUBLIC_ORIGIN, SUPER_EMAIL, AUDIT_PUBLIC_READS (optional); TEST_MODE must be UNSET in production.

Fourth round (coordinator audit C, 13 Dec 2026), replaces the single per-subject lock of round 3:
- Two tiers on every login, voter and console code check. Tier 1: wrong guesses per subject AND client (hashed IP), 10 an hour (console 6): only the client that keeps guessing is blocked. Tier 2: wrong guesses per subject over everybody, 100 an hour (console 60): when it trips, the person (the owner for the console) gets an alert e-mail ("someone is trying to sign in ... no action needed unless it was you"), and from then on only a code issued AFTER the trip can be tried, so a NEW code (the e-mail link) works and an old or guessed one does not. Nobody is locked out by another client's guesses.
- Code requests: per client (5 per 10 minutes, 8 per hour per person and client; console 6 per 10 minutes and 12 per hour per client); /api/auth/lookup is under the same per-client cap; a loose overall cap of 30 per person per hour (console 60) only slows a flood down and says nothing about who exists.
- BREAK-GLASS (owner): POST /api/internal/unlock with header x-internal-secret and body {"kind":"console"} or {"eventId":"...","personId":"..."} or {"eventId":"...","flatNo":"..."} starts every guess and request counter of that subject from zero. Documented SQL alternative: none needed; the counters live in rate_limits and kv_state `epoch:*` and expire by themselves within two hours.
- Mail quota: checked before any write, for known and unknown people and e-mails alike (503 mail_quota_reached for everyone); only real sends use quota.
- /check also verifies the link of every entry added after publication and reports how many there are.
- A captured payment is also deduplicated by payment id when the delivery has no event id.
- Notes: POST /api/events/:id/pay already refuses a closed or suspended event (canDo); the webhook signature is computed over the exact raw body the server received (the forwarder must send Razorpay's bytes unchanged); rotating MASTER_SECRET makes handshake names and tokens unreadable (they expire within minutes, so rotate between meetings); tests added for each point.

Third round (coordinator audit A and B on c95a3c1 and 05f910f, 13 Dec 2026):
- B1/B2/B3 (guessing codes by re-requesting): every login, voter and console code check now goes through a per-subject failure counter that a new code does NOT reset (10 wrong guesses per hour per person or flat, 6 for the platform console; counted over the current and the previous hour), plus a cap on re-issues (8 per person per hour, 6 per hour for the console). An attempt is reserved with one atomic upsert before the code is checked and given back only when the code was right, so parallel guesses cannot read a stale count. Test: 40 parallel guesses, at most 10 get through. Note: after the cap even the right code is refused until the window passes (a person must wait; the console owner must wait).
- B4 (payments after publication): no checkout on a closed, cancelled or suspended event (409 `event_closed`). A payment captured after the report is published can no longer be appended (the freeze refuses payment_state); it is now filed in ledger C as NOT paid (status created, error_code held_event_closed) and answered 200 `held_for_review` instead of a 500 that Razorpay retries forever. OWNER DECISION: should payment_state be allowed after publication (a one-line change in migration 0004/0009 triggers), or are such payments refunded by hand from the held list?
- M1 (check): the server check also compares the stored chain with the sealed log (hash, signature and content of every sealed entry); entries added after publication stay legitimate.
- M5: the Razorpay webhook (signed, no browser) no longer needs an x-device-id from the forwarder.
- Minor: the voter token on /api/h/:token/status is handed over once even under parallel requests (conditional update).
- Not done, for the coordinator or owner: M6 (the officer's mobile in the SMS link must stay, the voter's phone needs it to send the SMS; masking it breaks the number check; owner decision), M3 mail text (the PDF mailed to the Returning Officer keeps the sealed digest on purpose: it is the signed copy), M4 (APP-DEPLOY-PLAN.md is in the ops-register repo, not touched here), M8 (documented, DEC-P06-010), free-text official fields (designation, authority, note) published as typed (owner decision), unknown-person timing on /api/auth/request, per-call replay cost of /check, and /api/guide/organizer?event= returning progress without sign-in.

Audit A and B items fixed:
- Scanner bypass: packages/engine/src/masking.ts skipped any e-mail preceded by one star ("Contact *a@b.com" passed). Only the exact masked form (eight stars) is skipped now.
- Fail closed: PEPPER, MASTER_SECRET, SIGNING_KEY and INTERNAL_SECRET. If any is missing or empty, every route except /api/health, /api/terms, /api/schema and /api/packs answers 503 `not_configured` (names are logged, never values); pepperHash and publicKey also refuse to run without theirs (a missing pepper no longer becomes the text "undefined").
- No plaintext mail outbox in production: with no mail provider and TEST_MODE off, sendMail answers 503 `mail_unavailable` and stores nothing; event creation is refused (`mail_quota_reached` message) before anything is created; the super console code request no longer answers "sent" when mail is unavailable. The outbox mailer works only with TEST_MODE on.
- Plaintext personal data: the handshake attendee name and the hand-over token are stored encrypted ("enc1:" + AES-GCM under a key derived from MASTER_SECRET, bound to the handshake id), not in plain text; old plain rows are still read. The token must be handed back to the voter's phone once, so it is encrypted rather than hashed. OWNER: confirm this choice.
- Payments order: the checkout reply and the webhook now compare the amount BEFORE an attempt is filed as paid; a wrong amount is filed as "created" and is not marked paid; the checkout reply with no amount is not enough (the signed webhook settles it). NOTE for the owner: if the central service's verify reply does not carry amount_minor, checkout confirmation waits for the webhook; confirm the reply contract with the central service before deploy.
- Super console lock (final form, see the fourth to seventh rounds): per-client limits for code requests (6 per 10 minutes, 12 an hour) and for guesses (6 an hour), an hourly figure over everybody that alerts the owner, a sliding 24 hour cap of 20 wrong guesses, at most one console code mail per 10 minutes, and the owner break-glass route. (The first version, a lock of 3 requests and 12 tries for everybody, was removed because it let anyone lock the owner out.)
- Reconcile: now writes a platform_action log entry (accepted after publication) and keeps the payment's own mode instead of "test".
- Constant-time compares: the pay-link MAC and the test webhook signature use the constant-time compare (INTERNAL_SECRET already did).
- Migration 0011 (migrations/0011_indexes.sql): indexes on payment_refund(rzp_payment_id), payments(at_ms), privacy_requests(event_id, subject_ref). Written, NOT applied; it needs the owner's go.
- Accepted, no change: M2 (the DROP TRIGGER in 0009, recreated with a superset; fails loudly without 0004), M3 (key_hash in docs/payments/0013, not in the migration run), M4 (Turnstile off until keys exist).

The four tests that failed on 3c73535, and how each was resolved (none by exposing names):
- apps/api/test/lifecycle.test.ts "sealed report that verifies" (classes 1 and 2): the sealed file is now verified from the Organizer's original; the public page is checked for the masked view and the server-side result (`/api/r/:id/check`).
- apps/api/test/e2e.test.ts "a whole meeting, end to end" (class 2): the chain check on the masked public log was replaced by the server-side result (intact, with masked names shown); the sealed original verifies from the Organizer download.
- apps/api/test/security.test.ts "TAMPER with the downloaded report" (classes 1 and 2): the untouched ORIGINAL (authenticated) verifies, the tamper checks run on the original, the live page is checked on the server, and the public download is asserted to be the masked view.
- apps/api/test/ui.test.ts "verify page checks a closed event by code" (class 2): the test itself is unchanged; the verify page now shows "The record is intact" from the server-side result.
- Tests added: verify-039.test.ts, hardening-039.test.ts; ledger.test.ts (amount order, constant-time), offline.test.ts (encrypted handshake fields), public-log-mask.test.ts (existing, still passing).

## 0.3.8 - in-app product (apps/api) - release date: 2026-12-13 (not deployed)

Owner delegation DEC-P06-017 (13 Dec 2026, recommended option). Branch `fix/townhall-app-038-mask-public-2`, on top of `fix/townhall-083-followups` (80bc6e1).

- **Masking was already in place on the base, so this release adds the pinning test and no code change.** Public event JSON `GET /api/events/:id`: officials' names masked in `packages/engine/src/model.ts`. Public template: masked in `apps/api/src/handler.ts`. Chronology "Listed ...": masked in `packages/engine/src/lifecycle.ts` (`describeAction`). Public report officials table: masked in `packages/engine/src/render.ts`.
- **Staff full read:** `GET /api/events/:id/officials/full` (organizer only) keeps the full names (DEC-P06-002).
- **Still raw, by earlier decisions (DEC-P06-001, DEC-P06-003):** the signed log `GET /api/events/:id/log` (`apps/api/src/handler.ts`), the log array of `GET /api/r/:id/data` (`handler.ts`), and the embedded signed data of `GET /api/r/:id` (`packages/engine/src/render.ts`, `aoa-data`). Signed log and `replay.ts` are not changed.
- **Test:** new `apps/api/test/public-official-mask.test.ts`: seven representative names; public JSON, public template and the public report officials table never show a full name; the chronology line is masked; the staff full read shows every name.

Change id: CHG-TOWNHALL-20261213-004 (proposed). Audits: pending (two audits before any deploy).

## 0.3.7 - in-app product (apps/api) - release date: 2026-12-11 (not deployed)

Owner ruling (a) of 11 Dec 2026, extended to the public event page. Branch `fix/townhall-owner-rulings-2026-12-11`, on top of 0.3.6 (5ea1d9b).

- **Public event page masks officials (`apps/api/public/assets/event.js`, the Team & officials tab, the Committee, officers and observers table, about line 329).** The name column now shows `maskOfficialName(o.name)`, the same rule as `maskName` in `packages/engine/src/masking.ts` used by the report and PDF. A viewer sees for example `Ana****** Kum****** Ver******` for "Anand Kumar Verma", never the full name. The page cannot import the engine file, so the rule is a copy, with a plain-English comment above it; the test checks the copy against the engine.
  - Test: `apps/api/test/event-official-mask.test.ts` (parity of the page rule with `maskName` for seven names; a full official name is not on the public page and the masked form is). Written, not run: the machine had under 1.5 GB free RAM, so tests were not run.
  - **Still raw, needs an owner decision:** the public JSON `GET /api/events/:id` (used by the public page, the hall and voter pages) still carries the full `officials[].name`, and the signed log (`packages/engine/src/replay.ts` around line 142, embedded as `aoa-data` in the report) carries the full name in `official_set` entries. Both are unchanged here because the log is signed and the API is shared by other pages.

Version files: `apps/api/public/version.json`, `apps/api/public/release.json`, `KNOWLEDGE-MAP.md`. Change id: CHG-TOWNHALL-20261211-003 (proposed, not yet checked against the register).

## 0.3.6 - in-app product (apps/api) - release date: 2026-12-11 (not deployed)

Owner rulings of 11 Dec 2026, relayed by the coordinator, on release S-B2. Branch `fix/townhall-owner-rulings-2026-12-11`, cut from `fix/townhall-terms-139-2026-12-11` (7600c15).

- **Ruling (a): officials' names masked on the public report.** `packages/engine/src/render.ts` (the Committee, officers and observers table) and `packages/engine/src/pdf.ts` (section 7A and the signature lines) now show `maskName(o.name)` from `packages/engine/src/masking.ts`, the same helper used for people. Test: `packages/engine/test/official-mask.test.ts` (a full official name must not appear in the visible page or the PDF; the masked form must appear).
  - **Known gap, needs an owner decision:** the sealed page still embeds the full signed log and model as JSON (`aoa-data`), and the `official_set` log entries carry the raw name. The log is signed and cannot be edited without breaking the chain, so the name stays in that embedded data. The visible page and the PDF are masked; the embedded data is not.
- **Ruling (b): price.** `packages/engine/src/pricing.ts`, world prices. Before: meeting USD 5 (`amountMinor: 500`), election USD 15 (`amountMinor: 1500`). After: meeting USD 19 (`amountMinor: 1900`), election USD 19 (`amountMinor: 1900`). India is unchanged (Rs 499 and Rs 1499). The public site already says "from $19", so no site copy changed. Interpretation: both per-event prices were set to 19 to match "from $19"; if the owner meant the meeting price only, the election price needs a separate decision. No payment switch, key, secret or live data was changed. Tests updated: `packages/engine/test/pdf.test.ts` and `apps/api/test/features.test.ts`.
- **Ruling (c): plain-text mail under rule 7.** Accepted for this release. Townhall mail stays plain text; HTML mail comes later. No mail format was changed.

Version files: `apps/api/public/version.json`, `apps/api/public/release.json`, `KNOWLEDGE-MAP.md`. Change id: CHG-TOWNHALL-20261211-002 (proposed, not yet checked against the register).
Tests: written, not run (the test lock could not be confirmed free). Tests written: `packages/engine/test/official-mask.test.ts`; price expectations updated in `packages/engine/test/pdf.test.ts` and `apps/api/test/features.test.ts`.

## 0.3.5 - in-app product (apps/api) - release date: 2026-12-11 (not deployed)

Audit fixes for the 139 mark on top of 0.3.4 (same day, same unreleased batch). No page or mail format change: the mail stays plain text.

- **Dictionary test (finding 1).** `apps/api/test/dictionary-mark.test.ts` scans the dictionary files (`packages/engine/src/i18n.ts` and the `apps/api/public/assets/ui-*.json` files) and fails if the digits 139 are written with ordinary Latin digits. The dictionaries hold UI words, not page or mail text, so the test does not require the mark to appear in them; presence on every page and every mail is checked by `mark139.test.ts` and `mail-mark.test.ts`. Confirmed once with a throwaway planted Latin 139 in `i18n.ts` (the test failed; the edit was reverted).
- **Sign-in code mail (finding 2).** `requestCode` in `packages/signin/src/codes.ts` sent the code mail with no mark. It now starts with the same mark the app's `sendMail` uses. The shared sign-in package is not wired into the live app; see `packages/signin/CHANGELOG.md` 0.1.3. Test: `packages/signin/test/mail-mark.test.ts`.

Version files: `apps/api/public/version.json`, `apps/api/public/release.json`, `KNOWLEDGE-MAP.md`. Change id: CHG-TOWNHALL-20261211-001 (proposed, not yet checked against the register).

## 0.3.4 - in-app product (apps/api) - release date: 2026-12-11 (not deployed)

Owner steps 65 and 71 (11 Dec 2026, release S-B2).

- **Terms link on every app page (step 65).** The pages that run the shared footer already get a Terms link from `core.js`. Two pages had no link at all, so each now carries the same `<a href="/terms/">Terms</a>` link: `offline/index.html` (added to its footer) and `hall/index.html` (a new one-line footer). Test: `apps/api/test/terms-link.test.ts` checks every page under `apps/api/public`.
- **139 mark on outgoing mail (step 71).** `sendMail` in `apps/api/src/core.ts` puts the mark `१३९` (U+0967 U+0969 U+096F) on the first line of every mail body, through one helper `markedMailBody`. Mail is plain text, so the `translate="no"` and `notranslate` attributes do not apply and are not used. Test: `apps/api/test/mail-mark.test.ts`.
- Not yet run: both tests were written on the branch `fix/townhall-terms-139-2026-12-11` and have not been run.

Version files: `apps/api/public/version.json`, `apps/api/public/release.json`, `KNOWLEDGE-MAP.md`. Change id: CHG-TOWNHALL-20261211-001 (proposed, not yet checked against the register).

## 0.3.3 - in-app product (apps/api) - release date: 2026-12-10 (not deployed)

Hide the I agree tick box on the team desk first sign-in and on the end-of-event recreate screen (owner order 10 Dec 2026). The box is pre-ticked and hidden; pressing the button is the acceptance and the server keeps the same terms record. Removed the dead please-tick messages. Test: apps/api/test/hide-agree-box.test.ts.

Change id: CHG-TOWNHALL-20261210-002. Audit: PR 26 re-audit (ops-register audit-reports/2026-12-10/P5-P6-P7/AUDIT-TOWNHALL-PR26-f532c75-2026-12-10.md, then the re-audit record).

## 0.8.3 - release date: 2026-12-12 (site release; not deployed until the gate passes and the owner-delegated OK is given)

Site release 0.8.3 (P06 Townhall): the follow-ups from the 0.8.2 audits (A25 and B25, both on head 1dbb358). No new prices. The approved packs are unchanged (DEC-P06-011, DEC-P06-012).

What changes on the site:
- Product pages and HOA state pages: "It will be able to start on its own" is removed. Attendance is added to the Voter List for $9 more; Meetings and Elections are sold only with the Voter List. Generators: `scripts/make-site.ts`, `scripts/make-hoa-states.ts`. The four HOA product pages (`site/hoa/voter-list.html`, `attendance.html`, `meetings.html`, `elections.html`) and `site/hoa/pricing.html` are hand copies. Their lede sentences were corrected in this release to match the home page (audit A on 48b0073: "An association will be sold with the Voter List: Meetings..." read as if Meetings could be bought first).
- Pricing: the card for Voter List + Attendance shows $28 with no crossed-out price (the list price equals the pack price, so the strike-through showed no saving). The note reads "Meetings ($39) and Elections ($69) are sold only with the Voter List" (the word "alone" is removed).
- Footer on every page: Website version 0.8.3.
- Audit A on 3840a66 (FAIL, Major): the California lede example named the Voter List as an add-on right after saying to start with it; now it says Elections before a director election.
- Audit A on 48b0073 (FAIL) fixed in this head: the HOA product ledes (Critical); the rwa and strata softIntro lines "each on its own" and "take up the others later" (Major) in scripts/make-rwa.ts and scripts/make-strata.ts, and the the lead sentences of the affected rwa, strata and state pages ("sold with the Voter List" added), and the regenerated pages.
- Generators no longer carry the retired per-product price fields (p1, p2) in `scripts/make-site.ts`.
- The four HOA product pages keep their 0.5.0 headings (the test freezes headings to the 0.5.0 file), so they still read "Start here. Add the others later." Owner to decide whether that heading changes.

Corrections to the 0.8.2 entry (disclosed; the owner should confirm the first):
- Card heading: the page reads "Add to the Voter List". The owner's words were "Add to your Voter list". This wording is not confirmed by the owner. (Audit A25 B3.)
- Strata pages: they show no price. The 0.8.2 entry said they show the packs; that was wrong. No AUD or SGD figure has been approved, so `site/strata/` keeps "No price has been set". (Audit A25 B4.)
- HOA freeze (K11): the freeze test pins only the footer and the absence of the old prices. It does not pin the new text. The 0.8.2 entry said it pins the new text; that was wrong.
- The retired-price test in `apps/api/test/site-hoa.test.ts` (it checked hard-coded old prices and could not fail) is removed. (Audit B25 M1.)
- The India llms.txt rupee lines (Rs 1,710, Rs 2,520, Rs 6,120) are now pinned in `apps/api/test/site-rwa.test.ts`, section (8).

Open, not changed in 0.8.3 (listed for the next release):
- The single-product list prices $39 (Meetings) and $69 (Elections) are questioned by audit B25 (M2) as not being packs. DEC-P06-011 and the test comment treat them as approved list prices. Owner to confirm.
- The HOA pricing page is a hand copy and its lead and "Good to know" lines differ from the home page (audit B25 m8).
- Substring price checks are loose (`$19` also matches `$190`) (m3); the "sold with the Voter List" check passes on the Voter List page (m4); the India rupee test pins two figures, not the whole set (m2); the rwa rule matches any file name containing "rwa" (m1).

Files: `scripts/make-site.ts`, `scripts/make-hoa-states.ts`, `scripts/make-rwa.ts`, `scripts/make-strata.ts`, `site/**` (generated and hand-copied pages), `site/version.json`, `site/health.json`, `KNOWLEDGE-MAP.md`, `docs/DEPLOY-NOTES.md`, `apps/api/test/site-*.test.ts`.

## 0.8.2 - release date: 2026-12-12 (site release; not deployed until the gate passes and the owner-delegated OK is given)

Site release 0.8.2 (P06 Townhall). One price scheme on every site page, and the rupee figures on the India pages. Decisions: DEC-P06-011 (site pricing: the approved packs only, Voter List marked "Most popular"; home-count tiers and the bundle row dropped) and DEC-P06-012 (India rupee figures at 1 US dollar = 90 INR), under the owner's quoted words "PRICING IS APPROVED" and "1 USD = 90 INR" (12 Dec 2026) and the coordinator's delegated answers.

What changes on the site:
- Pricing page: five packs, per event, the list price crossed out: Voter List $19; with Attendance $28 (Attendance adds $9); with Attendance and Meetings $33.50 (one by one $67); with Attendance and Elections $48.50 (one by one $97); all four $68 (one by one $136). Meetings and Elections are sold only together with the Voter List. Upgrades pay only the difference.
- Home, product, HOA, RWA and strata pages: the same packs; the old per-product prices ($38, $39, $59, $78, $99, $118, $198 and the 301 to 1,000 homes tiers) are removed.
- India (rwa) pages: the rupee figures of DEC-P06-009 at 1 US dollar = 90 rupees, replacing "No rupee price has been set yet". Rate: one named constant in scripts/make-rwa.ts (INR_PER_USD).
- HOA pages: no longer byte-frozen (K11). They keep their 0.5.0 headings and take the same packs and the 0.8.2 footer. The freeze test pins the new text and footer.
- llms.txt: the same packs.

What does NOT change: payment is not switched on; nothing can be bought; the products are not live ("Not open to the public yet"); the payee and payment wording; no legal or policy text. The app code in apps/api is unchanged and not deployed.

Tests: the pinned site tests now assert the approved packs (exact table amounts in order), the India rupee figures only on the rwa pages and only the DEC-P06-012 figures, and the HOA structure. CI and two audits on the exact head are the gate.

## 0.8.1 - release date: 2026-12-12 (site release; in-app products keep their own version numbers)

WHAT IS RELEASED, STATED FIRST (12 Dec 2026, checked against Cloudflare and git):
- Released: the site output only. Pages project `townhall-site`, built from `site/` in this repository (22 page footers, `version.json`, `health.json`). Live base before this release: commit `f9ca19a`.
- NOT released: the app code in this repository (`apps/api`, `packages/*`). It is deployed nowhere: the planned Pages project `aoa-rwa` does not exist, and `apps/api/wrangler.toml` says "local use only until the owner orders a deploy". So the officials masking, the Turnstile rule, the app price (USD 19), the consent box and the app/signin version bumps are unreleased code. They do NOT change live sign-in or the live console.
- The live console (`console.townhall-records.com`) is the Pages project `voter-list`, built from the separate repository `FChecklist/voter-list` (live commit `2614edc`). Its Turnstile rule was used as the reference for DEC-P06-010.
- Other Pages projects: `attendance` (repository `FChecklist/attendance`, live commit `d469417`) is not changed by this release.
- Gate for this release: the site output only. The app items below are described for the record and will be released only when the app has a deploy target and its own gate.

Site release 0.8.1 (P06 Townhall). Branch `ci/townhall-suite-e0522e8`, audited commit = the branch head at the release gate, recorded in the audit notes (range f9ca19a to that head). Not deployed until the release gate passes and the deploy is recorded below.

What changes in the app code (UNRELEASED, not live; for the record):
- Officials' names (committee, officers, observers) are shown masked on public event pages, in the public report and PDF, and in the public template. The signed log keeps the original record unchanged; the report page and PDF say so.
- Recreating a meeting from an old one copies no officials for anyone other than the verified Organizer of the old meeting.
- The price in the app abroad for a meeting and for an election is USD 19 (was USD 5 and USD 15), NOT matching the site: the public pricing page (`site/pricing.html`) lists Voter List $19, Attendance and Quorum $19, Meetings $39 and Elections $59 (pay per use, Moneypenny Credits). The owner must decide which prices are right before release. The postponement fee abroad is half of that: USD 9.50. India prices are unchanged. The price was set by the owner's decision DEC-OWN-005 (11 Dec 2026). Townhall payments are switched off, so no one is charged by this release; the payment rows in `docs/payments/0013_townhall_site.sql` are not applied (owner only).

App changes listed here are UNRELEASED (not live, not in the site release). Honest list, from the unreleased branch work:
- A link to the terms on every page.
- The 139 mark on e-mails.
- The "I agree to these terms" tick box is hidden and pre-ticked on the first sign-in screen and on the Recreate screen (owner order of 10 Dec 2026). On Recreate, pressing the button is the only acceptance. The owner chose to keep it hidden (DEC-P06-006, 12 Dec 2026).

Corrections to earlier notes in this file (12 Dec 2026, from audit A8). The 0.3.6 notes above say the public event API `GET /api/events/:id` still carries full official names. That is no longer true: it returns the masked model. Only the signed log keeps full names. The page script `event.js` does not call `maskOfficialName`; the server masks names, and the page shows the server's name once. Recreate copies officials only when the source Organizer or a verified Host asks (the code checks both roles).

Also in the unreleased app work (listed for completeness, not live): the new CI workflow `.github/workflows/test.yml` (runs the full suite and the typecheck on every push); the staff-only route `GET /api/events/:id/officials/full`; the edit guard that keeps a real name when the masked form is sent back; the template route masks names; the notice text on the report and PDF; the changed wording of the terms-required message (`apps/api/public/assets/core.js`).

Consent (app code, UNRELEASED), stated plainly: the "I agree to these terms" tick box is hidden and pre-ticked on the first sign-in screen and on the Recreate screen (owner order of 10 Dec 2026, `f532c75`). On Recreate, pressing the button is the only acceptance. The owner chose to keep the box hidden on Recreate (decision DEC-P06-006, 12 Dec 2026, "Keep hidden"; the owner accepts audit A8's blocker in writing). The tick box is not shown again in this release.

Version tracks, named for the record (DEC-P06-007). Only the site track is released. The app and signin tracks below are UNRELEASED app code (not deployed, not live). Each track has its own version and its own deploy and rollback ids in the registry:
- Site release **0.8.1** (townhall-site Pages project): the home, state and country pages, footer version only. Nothing else in this section is part of the site release; the app items above are unreleased.
- App **voter-list 0.3.7** (apps/api, `apps/api/public/version.json`, `release.json`). Bumped from 0.3.2 across earlier branch commits: 6a15830 (0.3.4: Terms link on every app page; 139 mark on outgoing mail), f299fe3 (0.3.3: comment fixes, dead tick messages removed), 7600c15 (0.3.5, audit fixes), e0522e8 and later (0.3.6 and 0.3.7: officials masked on public pages; the price in the app USD 19).
- Signin **0.1.3** (`packages/signin`): bumped from 0.1.2 in 7600c15 (audit fixes).
These commits were not announced before. They are NOT released: apps/api is not deployed anywhere (see WHAT IS RELEASED above). They stay unreleased until the app has a deploy target and its own gate. The history is kept as it was; nothing was rewritten.

Pricing: the public pricing page (`site/pricing.html`) is UNCHANGED in this release and still lists Voter List $19, Attendance and Quorum $19, Meetings $39 and Elections $59. The app charges USD 19 per meeting and per election (DEC-OWN-005). This mismatch is known (K8) and open for the owner. Payments for Townhall are switched off, so no one is charged by this release.

Test record for this release: the GitHub Actions runs for branch ci/townhall-suite-e0522e8 (`.github/workflows/test.yml`, which fails on any test or typecheck failure). The release head for the site track is 2d76156: its CI run is GitHub Actions run 48971752734 (conclusion: success). Earlier heads reviewed: da786d3 (run 48967961570, success). Earlier CI for the app work: run 48966941688 on 085fecb. Later commits that change only this changelog are recorded in the audit notes. Earlier notes in this file say "written, not run": those were true at the time and are kept as history.

Turnstile (DEC-P06-010; app code, UNRELEASED): the server keeps the live rule of the voter-list app. The check is on only when both TURNSTILE_SITE_KEY and TURNSTILE_SECRET are set. Production has neither today, so no check runs and sign-in is unchanged. Turnstile not configured in production (owner item: add the site key and secret before public go-live).

Public config (app code, UNRELEASED; `apps/api/public/config.json`): `testMode` is false and `turnstileSiteKey` is empty, as on the live site, which does not serve a config file today. The release does not send the test token to production.

Known, not in 0.8.1:
- Free-text fields (designation, authority, note, group label) still show on public pages. Planned for 0.8.2 (DEC-P06-002 phase 2).
- The team-tab masking notice on the public event page (planned, 0.8.2 or later).
- The payment SQL `docs/payments/0013_townhall_site.sql` still has the old labels; it is applied only by the owner.
- K10, sealed reports (app code, UNRELEASED): once the app is released, the verification of a report sealed BEFORE this release can fail, because the rebuilt model now carries masked names and the stored one does not. Evidence: read-only counts on the live voter-list database (12 Dec 2026) show zero rows in the seven tables that hold sealed reports or official names. So no live report is affected today. Any future report sealed under this version is consistent.

Tests: `apps/api/test/officials-release.test.ts` (staff route, edit guard, public template, attendance-officer refusal); version pins updated across the site tests.

## 0.8.0 - release date: 2026-12-03 (deployed: live on home.townhall-records.com, checked 12 Dec 2026)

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
