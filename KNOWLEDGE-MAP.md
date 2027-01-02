# Knowledge map (updated 14 Nov 2026)

Written by BOSS for every repository, so any session knows what is done and what the other repositories are for. Status is as of 14 Nov 2026; for the live state always check the site's /version.json and this repository's own docs. This file holds no secrets and no business figures.

## This repository

**Townhall Records** (townhall-records). Meetings, elections and the voter list for AOA, RWA and HOA societies (the minutes-of-meetings and voter-list apps belong to this family).

- Runs at: townhall-records.com (the home page); from 0.5.0 the website's main address is home.townhall-records.com (not deployed yet), townhall-records.com and www forward to it with a 301 (Pages Function), and hoa.townhall-records.com keeps the 0.4.0 HOA pages

- Status: Engine and screens built; the voter-list preview is tested; nothing new is live yet.
- Shared building blocks in `packages/` (none wired into the live app yet): `signoff` (TR-5, 0.6.1), the rule-pack registry (TR-4, `packs/`), and `signin` (TR-2 first slice, 0.1.2: one e-mail-ID sign-in for the five products; design and open decisions in `docs/SIGNIN.md`; the way the token reaches each product, a D1 store and the HTTP routes are still open).

## Version

- What this repository is: the **Meetings and Elections product** (Townhall Records) for AOA, RWA and HOA societies. It is neither a Corporate Game nor a shared tool.
- Current version: **0.8.0** (website, release date 2026-12-03, not deployed): makes rwa.townhall-records.com live: an India home page and three pages, /maharashtra, /karnataka and /delhi, each naming its state's laws, written by `scripts/make-rwa.ts` into `site/rwa/` and served by `functions/_middleware.js`; no host answers "not live yet" any more. Before it: **0.7.0** (website, release date 2026-12-03, not deployed): makes strata.townhall-records.com live: a strata home page (Australia, Singapore, British Columbia coming later) and four pages, /new-south-wales, /victoria, /queensland and /singapore, each naming its place's law, written by `scripts/make-strata.ts` into `site/strata/` and served by `functions/_middleware.js`. Before it: **0.6.0** (website, release date 2026-12-03, not deployed): adds five state pages on hoa.townhall-records.com (California, Florida, Texas, Arizona, Colorado), each naming its state's law, written by `scripts/make-hoa-states.ts`; the hoa home page has a Your state list. Before it: **0.5.1** (website, release date 2026-12-03, not deployed): adds a Log in button to every page (home and hoa), linking to https://console.townhall-records.com/, and the Moneypenny Credits payment sentence in the terms. Before it: **0.5.0** (website, release date 2026-12-03, not deployed): home.townhall-records.com is the main site, one product for every country, with links to the hoa. (USA, Canada), strata. (Australia, Singapore, British Columbia) and rwa. (India) country sites; `functions/_middleware.js` 301s townhall-records.com and www to home. and serves the unchanged 0.4.0 HOA pages (`site/hoa/`) at hoa.; every login goes to console.townhall-records.com; payments in Moneypenny Credits. Before it: 0.4.0 (website, 2026-12-01, not deployed): a twelve-page website for American HOAs only, prices in US dollars only, four product logos, main address hoa.townhall-records.com. Before that: 0.3.4 (home page, not deployed; 0.3.3 filled the release date; 0.3.1 and 0.3.2 went live on 30 Nov 2026) added a real 404 page, /health, llms.txt and honest availability wording. History: 0.3.1 added the 404 page and /health; 0.3.0 (28 Nov 2026) was the new hero with the four products, offline/online and paper/paperless chips and three promises; 0.2.2 (25 Nov 2026) rewrote the content from the association's point of view; 0.2.1 added the small mark १३९. Work done on 29 Oct, 2 Nov and 14 Nov 2026 is not yet versioned or deployed; see "Not yet versioned" in CHANGELOG.md. Give it a number in the pull request that deploys it.
- In-app product (`apps/api`) version: **0.4.4** (2 Jan 2027): app price table to the owner's prices of 29 Dec 2026. Before that, 0.4.3: officials' typed text hidden. Before that, 0.4.2: Not open notice on the Start screen; code tries counted in one step. Branch that is live for the home site: see docs/DEPLOY-NOTES.md.
- Earlier in-app version **0.4.0** (23 Dec 2026, not deployed): owner UX decisions OD-8 and OD-9: the four Team Desk reason boxes are a dropdown of usual reasons plus "Other (write it)" (the chosen words are stored as the reason), and the Start screen has a "Not yet registered" tick box that fills the registration field (not an agree box); OD-7 (four products at step 1) waits for an owner decision on prices (test `apps/api/test/ux-od-townhall.test.ts`). Before it: **0.3.4** (18 Dec 2026, not deployed): payment test mode is refused on townhall-records.com and its subdomains, and on aoa-rwa.pages.dev and its subdomains, even if TEST_MODE is set (trailing dots and empty hosts included); the committed config no longer sets TEST_MODE (PAY-FIX-2, audit finding C3; test `apps/api/test/test-mode-guard.test.ts`). The test routes also refuse any payment that holds a central-service order, including older payments stored as test. Before it: **0.3.3** (10 Dec 2026, not deployed): the I agree tick box is hidden on the team desk: the Start screen asks for the Time zone before the four times (0.3.1); the in-app footer says only "India"; the Start screen and footer have no we/our/us; a test (`apps/api/test/no-address.test.ts`) guards that no address words appear in the app or the website (0.3.2). The website above stays at 0.4.0. Notes in CHANGELOG.md under "App 0.3.2" and "App 0.3.1".
- Where the version lives: `apps/api/public/version.json` (served at /version.json once deployed), with notes in `CHANGELOG.md` at the repo root. The older in-app file `apps/api/public/release.json` (read by the What's new page) is still kept in step.
- The shared `signin` package keeps its own version file, `packages/signin/version.json` (0.1.2, commit `f0e3e93`, not deployed), with notes in `packages/signin/CHANGELOG.md`.
- How to bump: for every deployed change, raise MAJOR.MINOR.PATCH, add the entry to CHANGELOG.md, update version.json (and release.json) and this section, all in the same pull request.

## All products and repositories

| Repository | Product | What it is for | Status 14 Nov 2026 |
|---|---|---|---|
| corporate-tambola | Corporate Tambola | Housie/Tambola for company events: organizer makes a game, shares one link, players join on phones. | Live. The exact live commit is in /version.json on the site. |
| corporate-bingo | Corporate Bingo | 75-ball Bingo for company events. A separate product copied from another game's source, then rebuilt. | Live. See /version.json. |
| corporate-snakes-and-ladders | Corporate Snakes and Ladders | Snakes and ladders for company events; non-cash gifts only, players never pay. | Live. See /version.json. |
| corporate-luck-by-chance | Corporate Luck by Chance | Pure-luck dice game for company events. | Live. See /version.json. |
| corporate-luckydraw | Corporate Lucky Draw | Lucky draw game for company events. | Live. See /version.json. |
| corporate-tic-tac-toe | Corporate Tic Tac Toe | Knockout tic-tac-toe tournaments for teams, up to 10,000 players. | Live. See /version.json. |
| corporate-game-core | Corporate Game Core | The common engine for the six Corporate Games, extracted by copy from Corporate Tambola 1.9.0 (frozen). | Spec and rules modules; games stay separate products. |
| corporate-home | Corporate Games home | home.corporatetambola.com: the one page that shows all Corporate Games products. | Live (marketing pages). AI access for home is not live yet (see the AI gateway). |
| corporate-console | Corporate Games master console | One sign-in, six games, billing; plus test tools shared by every game repo. | Built; see its README for what is deployed. |
| Corporate-Games | Corporate Games index | The list of Corporate Games products, repositories and websites. Also holds the open change for the Tambola AI gateway. | Index. The AI gateway change here is marked do-not-merge-or-deploy until audited. |
| corporate-games-site | Corporate Games site (older) | Earlier site for the Corporate Games family. | Older; the home site above is the current front page. |
| games-testing | Games testing programme | Notes, plans and runner scripts for the 99.99% confidence programme across all games, home and console. | Programme notes and scripts; start with notes/TARGET-9999-SAMPLING-PLAN-2026-11-08.md. |
| scheduler | Scheduler | Runs scheduled work (housekeeping ticks, reports) for the products from one repository. | Running; touches no product code. |
| ledger-reports | Ledger reports | Daily reports of the payment ledgers (Razorpay, central ledger, each site's ledger). | Daily reports; owner only. |
| itservices-site | IT Services site and central ledger | The website registered with the payment provider and the central payment ledger; products pay through it. | Live. Payments for all products go only through this one payee and gateway. |
| compliance-tracker | VERIDIAN AI OS core | Multi-tenant Next.js app on Supabase: the backend behind the VERIDIAN brand and its thin-client products; holds the governance files (ai-os/). | Active. Read ai-os/boss/ACTIVE-CLAIMS.yaml and CONSTITUTION.yaml first. |
| projexa | PROJEXA | Construction, architecture and interior-design project-management frontend; its data is proxied from compliance-tracker. | Live. A separate repository from compliance-tracker. |
| veridian-dpdp | Veridian DPDP | The DPDP-compliance product: website app, payment and e-mail functions, inbound-mail worker. | Live. Started as a copy of compliance-tracker code on 3 Nov 2026; read its README for which repo a deploy comes from. |
| townhall-records | Townhall Records | Meetings, elections and the voter list for AOA, RWA and HOA societies (the minutes-of-meetings and voter-list apps belong to this family). | Engine and screens built; the voter-list preview is tested; nothing new is live yet. |
| proof-forge | Proof Forge (Startup Coach levels) | A 12-step, tap-only founder programme that runs in the founder's browser. | Prototype and trust-and-vendor work; see its README. |
| startup-coach-site | Startup Coach site | Single-page site for the Startup Coach programme with booking and payment. | Live on pages.dev; a merged one-page rajatsir.com version exists and DNS has not been switched. |
| lucifer-site | LUCIFER site | Website of the LUCIFER brand. | Private; ask BOSS. |
| marketing-ledger | Marketing ledger | One private memory for all digital marketing: e-mail, LinkedIn, YouTube, Facebook, Instagram, daily video ads, partner-circle design, API Hub plan, BOSS state. | Updated daily. Read first for marketing and for the newest product state. |

## Folders on the BOSS laptop that are not on GitHub yet

| Folder | Product | What it is for | Status |
|---|---|---|---|
| games-ai-gateway | Corporate Games AI gateway | One public, key-based API through which an AI can organize or host a Corporate Game (Tambola first). | Built; test and second-pass audit pending; planned as the first card of the API Hub. |
| partner-circle | Partner Circle | Growth-partner and Refer-and-Earn portal for all products, with an integration API. | Design v3 approved 14 Nov; preview only. |
| voter-list | Voter List | Single-page voter list for societies (part of Townhall Records). | Preview tested; review pending; not live. |
| mom-app | MOM (Minutes of Meeting) | Meeting notes with numbered action points (part of the Townhall family). | v2 app built; v3 UI preview exists. |
| rajatsir-site | rajatsir.com one-page site | Startup Coach plus student workshop, one installable page. | DNS not switched. |
| drdigital-site | Dr. Digital site | One-page marketing site for a digital-image agency for doctors. | Not deployed. |
| taxicab-site | Taxi ad agency site | Rebuilt installable site for a taxi and cab ad agency. | Not deployed. |
| shobha-site | Company site | Company website. | See BOSS notes. |

## API Hub (planned, 14 Nov 2026)
One portal where every product shows its AI-facing API on one page, built step by step. Today the Tambola AI links, the PROJEXA AI link, the DPDP AI link and the compliance-tracker API with MCP exist in separate forms; the Corporate Games AI gateway is built but not deployed. Nothing about the Hub is live yet. The plan and inventory are in the marketing-ledger repository under api-hub/.

## Rules that apply in every repository
- Payments for all products go only through the one payee and one gateway on the IT Services site. No product takes money any other way.
- Deploy only when the owner says so. Writing code or docs is never a reason to deploy.
- Never store keys, tokens, passwords, e-mail lists or phone numbers in a repository.
- Fairness wording is per product and must be true in code (for example: no one knows the next number).
- Check this map before building anything, so you do not rebuild what another repository already does.

Other older repositories (jyotish-*, veridian-brain, veridian-ai-os, veridian-bridge and similar) are outside this map unless their own README says otherwise. Ask BOSS.
