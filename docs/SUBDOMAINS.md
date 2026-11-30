# Product subdomains: plan (TR-1)

Status: plan only. No DNS record, Cloudflare setting or deploy has been changed.

## Idea

The home page stays at `townhall-records.com`. Each of the four products gets its own address, so each can be built, released and switched off on its own:

| Product | Proposed address |
|---|---|
| Voter List Management | `voters.townhall-records.com` |
| Attendance Management | `attendance.townhall-records.com` |
| Meeting Management | `meetings.townhall-records.com` |
| Election Management | `elections.townhall-records.com` |

Names are proposals; the owner decides. None is live. `/health` on the home page says "not live yet" for all four, and must be edited in the same change that makes a product live.

## What the owner must do (nothing is done here)

1. Confirm the four names above, or choose others.
2. Decide the hosting for each product (one Cloudflare Pages project each, or the existing API app serving all four). This decides the DNS target.
3. In the Cloudflare dashboard for the domain, add one DNS record per subdomain only when that product is ready, pointing to the chosen target. Until then, add nothing: an unknown subdomain stays unreachable rather than showing a wrong page.
4. Decide whether sign-in (see `docs/SIGNIN.md`) is shared across subdomains; that sets the cookie domain and needs a decision before any product is wired in.
5. Order of release: one product at a time, each with its own version file, health entry and test.

## Rules for when a product goes live

- Its `/health` entry changes from "not live yet" only when a check really exists and is run.
- Each subdomain serves its own 404 page, not the home page.
- The home page links to a product only after that product is live.
