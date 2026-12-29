# REQUIREMENT_TRACEABILITY_MATRIX

Project: P06 Townhall (townhall-records). Built from the repository tree at ad2cc81 (website 0.8.5, released to Pages as d7944ec6 per coordinator). Generated 13 Dec 2026 from the file list and the named sources; not a code review. Items marked TO CONFIRM need a builder check.

Requirement sources: owner decisions in the registry (DEC-P06-001 to 017) and the owner rules in docs/ and CHANGELOG. Test file names are from apps/api/test at ad2cc81. "CI" means the test file ran in run 49021840731 (1425 pass, 0 fail).

| requirement | source | test file | status |
|---|---|---|---|
| No address words anywhere a customer can read (X8) | owner rule X8, 2 Dec 2026 | apps/api/test/no-address.test.ts | CI pass; live check 13 Dec (0 hits on 38 pages) |
| The mark 139 (Devanagari) on every page, once, first in body | CL-TOWNHALL-11 | apps/api/test/mark139.test.ts; dictionary-mark.test.ts | CI pass; live: site 35/35 and 3 app hosts; attendance repo FAIL (separate repo) |
| Pricing: owner price list of 29 Dec 2026, USD: Voter List $49, Meetings $59, Elections $69, upgrade or further meeting $10, further election $20 (Attendance is included in Meetings and Elections) | owner list 29 Dec 2026 (replaces DEC-P06-008, DEC-P06-011) | apps/api/test/site-home.test.ts, site-hoa.test.ts, site-health.test.ts | CI on the PR; not deployed (the live pages still show the older figures until release) |
| Rupee figures at 1 USD = 90 INR on India pages | DEC-P06-009, DEC-P06-012 | apps/api/test/site-rwa.test.ts | CI pass; live rwa pages show Rs 1,710 to Rs 12,240 |
| Meetings and Elections sold only with the Voter List; prices $59 (Meetings) and $69 (Elections), each including the Voter List and Attendance | DEC-P06-011, DEC-P06-015; owner list 29 Dec 2026 | apps/api/test/site-home.test.ts, site-hoa.test.ts | CI on the PR; not deployed |
| HOA pages keep frozen H2 headings | DEC-P06-016 | apps/api/test/site-home.test.ts (0.5.1 (b) block) | CI pass |
| Consent box hidden, pre-ticked | DEC-P06-006 | apps/api/test/hide-agree-box.test.ts | CI pass (app) |
| Time zone before the time pickers | P06 checklist step 29 | apps/api/test/timezone-first.test.ts | CI pass |
| Product pages link to the HOA site | P06 checklist step 90 | apps/api/test/site-home.test.ts (9) | CI pass on 0.8.5; live after deploy (not yet) |
| Site version and footer on every page | KNOWLEDGE-MAP rule | apps/api/test/site-home.test.ts, site-rwa.test.ts, site-strata.test.ts, site-hoa-states.test.ts | CI pass; live footers 0.8.4 checked 13 Dec |
| India llms.txt rupee lines | P06 checklist step 27 area | apps/api/test/site-rwa.test.ts (8) | CI pass |
| Payment OFF on app hosts | DEC-P06-010 | not a test; live text "Test mode ... no payment is real" | live check only |
| 404 page on each host | P06 checklist step 36 | not a test; live check 13 Dec (404 on 4 hosts) | live check only; 500 not testable read-only |
