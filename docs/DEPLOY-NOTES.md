# DEPLOY NOTES (written, NOT executed; the deployment session acts only on the owner's order)

1. Create the D1 database; apply `migrations/0001_records.sql` then `0002_operational.sql` (`wrangler d1 migrations apply`). Never edit an applied migration; add 0003 and later.
2. Pages project `aoa-rwa`; set Pages **secrets**: `SIGNING_KEY` (Ed25519 PKCS8 base64url, from `generateSigningKey()`), `PEPPER`, `MASTER_SECRET`, `INTERNAL_SECRET`, `SUPER_EMAIL`, `RESEND_API_KEY`, `MAIL_FROM`, `TURNSTILE_SECRET`; later `PAY_SERVICE_KEY`, `PAY_SERVICE_URL`, `PAY_SITE`. **Do not set `TEST_MODE` in production** (it enables the Turnstile test token and the test payment).
   * Other names the code reads: `RAZORPAY_WEBHOOK_SECRET`, `OWNER_LEDGER_KEY` (payments); `PAY_WEBHOOK_SECRET` (test mode only); optional `GRIEVANCE_NAME`, `GRIEVANCE_EMAIL`, `PUBLIC_ORIGIN`, `MAIL_DAILY_LIMIT`, `AUDIT_PUBLIC_READS`.
   * The Turnstile **site key** goes in `turnstileSiteKey` in `apps/api/public/config.json` (committed empty). While it is empty, forms protected by Turnstile are answered with 403 on a deployment.
3. Back up the signing key off-machine before the first event; losing it makes new entries impossible to sign consistently; leaking it lets history be re-signed.
4. Publish the public key (`/api/pubkey`) and plan the anchor repo; schedule `POST /api/internal/anchor` (header `x-internal-secret`) daily from the owner-only scheduler.
5. Smoke test after deploy: health, pubkey, create event with Turnstile, check the code mail arrives (Resend), run a tiny meeting, verify the sealed report offline.
6. Rollback: the log is append-only; roll back code, never data. Re-measure CPU time per request on the real runtime (free plan limit) before opening to customers.

7. **Scheduler**: call `POST /api/internal/tick` (header `x-internal-secret`, and an `x-device-id`) at least once a MINUTE from the owner-only scheduler: it closes live events at their scheduled end and publishes the report (the 120-second promise depends on it). Call `POST /api/internal/anchor` once a day.
8. Migrations in order: 0001 records, 0002 operational, 0003 access audit, 0004 freeze after publication, 0005 handshake + paper, 0006 resume evidence, 0007 roll documents, 0008 attendance evidence, 0009 subject keys and privacy, 0010 ledger C.
9. Before any customer: complete the gates in `docs/CONFIDENCE.md` section 6.

---

## Which branch the live home site comes from (27 Dec 2026)

* The live home site (0.8.5, released 13 Dec 2026) is deployed from branch `fix/townhall-085`, **not** from the default branch `townhall-items-2026-11-02`.
* The `site/` folder and `functions/_middleware.js` on the default branch are older. **Do not deploy the home site from the default branch**: it would roll the live pages back.
* Deploy the home site from `fix/townhall-085` (or a branch cut from it). Check `https://home.townhall-records.com/version.json` first and compare it with `site/version.json` on the branch you are about to deploy.
* The app (`apps/api`) is on the default branch and is not deployed.

## The home page (`site/`): how it is deployed (written, NOT executed here; deploy only on the owner's order)

What the repo supports:

- `site/` is plain static files (HTML, CSS, `_headers`, `_redirects`, `health.json`, `version.json`, `llms.txt`). There is no build step.
- It is its own Cloudflare Pages project, `townhall-site`. It is **not** deployed by `scripts/deploy-pages.ps1`: that script deploys the app (`apps/api/public`, default project `aoa-rwa`) and must not be used for the home page.
- The command, from the repo root, as recorded in `CHANGELOG.md` (0.3.3) and the owner's register:
  `wrangler pages deploy site --project-name townhall-site --branch main`
- There is no Git integration: pushing or merging does not deploy. Only this command publishes. (The "no Git integration" setting lives in the Cloudflare dashboard; the repo cannot show it, so this is from the register.)
- `CHANGELOG.md` records, for each deployed home page version, the deployment id and the rollback id (for example 0.3.2: deployment `7ec81b81`, rollback `8276ca6b`). Keep doing that.

Steps:

1. **Before anything: record the current production deployment id** (the one that is live now), for example with `wrangler pages deployment list --project-name townhall-site`, and write it down. This is the rollback target. Do not deploy until it is written down.
2. Run the gates from the repo root: `bun install`, typecheck, and the whole test suite. All must pass. Check that `site/version.json` and `site/health.json` carry the new version and that `CHANGELOG.md` and `KNOWLEDGE-MAP.md` agree (the test `apps/api/test/site-health.test.ts` checks this).
3. **Preview first.** Deploy with a branch that is not `main` (for example `--branch preview-check`), so that Cloudflare gives a preview address and production does not change. On that address check:
   - `/health` returns JSON, `Content-Type: application/json`, `Cache-Control: no-store`, and says each of the four products is "not live yet".
   - `/privacy` (and `/terms`) open and read correctly.
   - An unknown path (for example `/no-such-page`) shows the 404 page, with status 404 and `X-Robots-Tag: noindex`.
   - Headers on `/`: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Content-Security-Policy` as in `site/_headers`. Also `/llms.txt` is `text/plain; charset=utf-8`, and `/version.json` shows the new version.
4. Only after the preview is right, deploy to production with the command above.
5. Repeat the same checks on `https://hoa.townhall-records.com` (the main address from 0.4.0; before 0.4.0 it was `https://townhall-records.com`). Add the new deployment id (and the rollback id from step 1) to the `CHANGELOG.md` entry.
6. **Rollback:** in the Cloudflare dashboard (Workers & Pages, `townhall-site`, Deployments), use "Rollback to this deployment" on the id recorded in step 1. The home page is static and holds no data, so rolling back loses nothing.

### Main address and forwarding (from website 0.4.0; written, NOT executed here)

- The website's main address is **`https://hoa.townhall-records.com`**. It must be added as a custom domain on the `townhall-site` Pages project (dashboard work; this repo cannot show whether it is done).
- `townhall-records.com` and `www.townhall-records.com` forward to it. The forwarding is **two Cloudflare Page Rules, 302** (one per old host). They live in the Cloudflare dashboard, not in the repo, and are **not to be changed** by a deploy. Do not add a `_redirects` rule for them.
- Every canonical tag, `og:url`, JSON-LD, `sitemap.xml`, `robots.txt` and `llms.txt` link in `site/` uses `https://hoa.townhall-records.com`; the tests `site-health.test.ts` and `site-hoa.test.ts` pin that. The e-mail address stays `grievance@townhall-records.com`.
- Preview checks (step 3) now also cover: the twelve pages open (`/`, `/voter-list`, `/attendance`, `/meetings`, `/elections`, `/how-it-works`, `/for-hoa-boards`, `/pricing`, `/contact`, `/privacy`, `/terms`); the Dark button works and is remembered; no request leaves the site (browser network panel shows only the site's own files); `/health` still lists the four products as "not live yet".
- After the production deploy, check that `https://townhall-records.com/` and `https://www.townhall-records.com/` answer with a 302 to `https://hoa.townhall-records.com/`, and that `/health` on the new host returns the JSON.

### Host routing and the home site (from website 0.5.0, current 0.8.0; written, NOT executed here)

Supersedes the "Main address and forwarding" section above where they differ. One Pages project (`townhall-site`) serves every address; `functions/_middleware.js` decides by host.

- **Deploy from the repository root**, not from inside `site/`, so Wrangler finds `functions/` next to `site/`: `wrangler pages deploy site --project-name townhall-site --branch main`. (Deploying a bare folder without `functions/` publishes the static files only and the host routing would be missing.)
- Custom domains needed on `townhall-site` (dashboard work): `home.townhall-records.com`, `hoa.townhall-records.com`, `townhall-records.com`, `www.townhall-records.com`, and from 0.7.0 `strata.townhall-records.com` (DNS: a proxied CNAME record `strata` pointing to `townhall-site.pages.dev`, added with the custom domain in the Pages project). From 0.8.0 `rwa.townhall-records.com` is attached the same way (a proxied CNAME record `rwa` pointing to `townhall-site.pages.dev`, added with the custom domain in the Pages project).
- **Remove the two 0.4.0 Page Rules (302)** for `townhall-records.com` and `www`, otherwise they answer before the function does and the permanent 301 to `https://home.townhall-records.com` + same path + query never happens. DNS for both names must point at the Pages project (proxied).
- From 0.7.0: `strata.` -> the pages in `site/strata/` (`/`, `/new-south-wales`, `/victoria`, `/queensland`, `/singapore`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`; any other address gets the strata 404 page); From 0.8.0: `rwa.` -> the pages in `site/rwa/` (`/`, `/maharashtra`, `/karnataka`, `/delhi`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`; any other address gets the rwa 404 page). No host answers "not live yet" any more.
- Hosts: `townhall-records.com` and `www` -> 301 to home.; `hoa.` -> the frozen 0.4.0 pages in `site/hoa/` at the same addresses (`/`, `/voter-list`, ..., `/robots.txt`, `/sitemap.xml`, `/llms.txt`); every other host (home., `*.pages.dev`, previews) -> the home site in `site/`.
- Preview checks (step 3): open the preview address and a `hoa.` request (for example with `curl -H "Host: hoa.townhall-records.com"` against the deployment's production custom domain after the deploy) and confirm the hoa. home page has the title "Townhall Records | Voter list, quorum, meetings and board elections for HOAs" and canonical `https://hoa.townhall-records.com/`; `curl -I https://www.townhall-records.com/pricing?x=1` shows `301` and `location: https://home.townhall-records.com/pricing?x=1`; `/health` on both hosts returns the JSON with version 0.6.0.
- Rollback: as step 6 above (Cloudflare dashboard, Deployments, roll back to the id recorded before deploying), and re-create the two Page Rules if they were removed.
