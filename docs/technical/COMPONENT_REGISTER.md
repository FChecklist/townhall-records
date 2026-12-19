# COMPONENT_REGISTER

Project: P06 Townhall (townhall-records). Built from the repository tree at ad2cc81 (website 0.8.5, released to Pages as d7944ec6 per coordinator). Generated 13 Dec 2026 from the file list and the named sources; not a code review. Items marked TO CONFIRM need a builder check.

| component | path | role | status |
|---|---|---|---|
| Request handler | apps/api/src/handler.ts | app request routing (public and API paths) | in CI tests; TO CONFIRM route list |
| Core logic | apps/api/src/core.ts | application core (events, rules, records) | in CI tests; TO CONFIRM |
| Payments | apps/api/src/payments.ts | payment path (test payments only with TEST_MODE on and not on a known production host; live through the IT Services central service only when PAY_SERVICE_KEY and PAY_SITE are set; production config UNVERIFIED) | payment OFF; DEC-P06-010 and owner rules |
| Pages Function (API) | apps/api/functions/api/[[path]].ts | Cloudflare Pages Function for /api/* | TO CONFIRM |
| Host router | functions/_middleware.js | host routing for the Pages project: home, hoa, strata, rwa, redirects, 404 | live (0.8.x) |
| Dev server | apps/api/dev.mjs | local development server | not deployed |
| Static app assets | apps/api/public/assets/ (31 files) | app CSS, JS, i18n, logo | shared stylesheet checked by mark139 test |
| Site generators | scripts/make-site.ts, make-rwa.ts, make-strata.ts, make-hoa-states.ts | write site/ pages from text and constants | live; checked by site tests |
| Verifier build | scripts/build-verifier.ts | builds the verifier bundle | TO CONFIRM use |
| Rules document build | scripts/make-rules-doc.ts | builds the rules document | TO CONFIRM use |
| CI | .github/workflows/test.yml | runs the test suite on push | green on 0.8.5 head (run 49021840731) |
| Site pages | site/ (64 files) | the public home, hoa, rwa, strata sites | live |
