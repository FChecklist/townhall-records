# One e-mail-ID sign-in (TR-2, first slice)

Status: a new shared package, `packages/signin`, version 0.1.3. It is **not wired into the live app** and not deployed. The sign-in that exists today in `apps/api/src/handler.ts` is unchanged.

This is not a legal or compliance claim of any kind. It is a design and a tested building block.

## What the package does

1. **Code by e-mail.** `requestCode` makes a 6-digit code, keeps only a salted scrypt hash, and hands the text to a mail sender that the caller passes in (the package sends nothing and has no real sender). `verifyCode` checks it.
   - Works for 10 minutes (the package refuses more than 15) and only once.
   - The attempt is counted atomically BEFORE the code is compared, so N parallel guesses can test at most 5 codes.
   - Rate limits (fixed windows, all configurable): code requests per e-mail ID and per address; code checks per e-mail ID and per address.
   - Same answer for known and unknown e-mail IDs. A challenge is stored either way; mail goes out only when the caller's `isKnown` says yes. Wrong, expired, used, locked and never-asked all give one answer.
2. **Session token.** ES256 (ECDSA P-256 with SHA-256) through WebCrypto only. Claims: issuer, ONE audience (a product: voter-list, attendance, meeting, election, records), society, person, unique ID, issued and expiry times (milliseconds, named `iat_ms` and `exp_ms` so a generic library cannot misread them), role snapshot. The key ID is in the header. Default life 30 minutes; the verifier refuses anything longer than 2 hours even if correctly signed.
   - The private key is passed in by the caller and never stored by the package. `generateSigningKey` exists for tests and set-up tools.
   - `publishKeySet` returns public keys only. `verifySession` / `checkToken` need only that set.
   - The algorithm is pinned in code. The header must be exactly `{alg, kid, typ}` with `alg` equal to `ES256`; nothing in a token picks an algorithm or key type. `none`, HMAC with the public key as secret, other curves and other spellings are refused. Key-set entries with private material or another key type are refused.
3. **Roles per society.** organizer, host, voter, official, signer. One Organizer, up to 10 hosts, enforced atomically in the store. Only the live Organizer can give or take roles. The token carries a snapshot, but `verifySession` REQUIRES two live callbacks (current roles, revoked or not); without them it refuses. Roles allowed = live roles that the token also carried: a removed role stops at once, a role added later needs a new sign-in.
4. **Sign-out and revoke.** By session (`signOut`, `revokeById`) and by person (`revokePerson`: everything issued up to that moment stops; a later sign-in works).
5. **No cookie** is set or read anywhere in the package (a test checks the source).

The in-memory store (`MemoryStore`) is for tests. Its atomicity contract is written in `src/types.ts` and at the top of `src/memory-store.ts`: every operation is one step with nothing awaited in the middle.

## OPEN decision: how the token travels between the five products

Nothing here is decided. The package gives a signed token and a check function; how a browser gets that token to each product is the open part. No cross-subdomain cookie is set by this slice.

| Option | How it works | Main risks |
|---|---|---|
| A. Shared parent-domain cookie | One cookie for the parent domain, read by every product subdomain | Any sub-site or script on any subdomain can read, overwrite or fixate it; a takeover of one forgotten subdomain reaches all products; one product's flaw becomes everyone's; the one-audience rule is weakened because every product sees the same cookie; hard to sign out cleanly |
| B. Separate sign-in page, short hand-off code | The sign-in site sends the browser back to a product with a one-time code; the product swaps it (server to server) for its own session | Needs a place to keep one-time codes (atomic, short life); redirects must be an allow-list or the hand-off can be sent to a hostile address; one more round trip |
| C. Token in the URL fragment or form post | The sign-in site passes a token for one product | Tokens can leak through history, logs, referrer and screenshots; needs very short life and single use; harder on phones and share links |
| D. Each product signs in separately | Same package, each product its own cookie on its own host | Simple and safe, but not one sign-in: a person types a code once per product |
| E. Token kept in page memory, fetched from the sign-in site with a credentialed call | Browser holds the token in memory; refreshed from the sign-in site | Needs CORS rules and a refresh path; lost on reload unless a cookie on the sign-in host is used |

Leaning, for discussion only: B or D, because neither puts a credential where every sub-site can touch it. The owner decides.

Whichever is chosen, each product must:
- fetch the public key set (published at a fixed address) and cache it with a short life, so a key can be retired;
- call `verifySession` with its OWN audience and the society in the request, so a token made for one product is refused by the other four;
- supply the two live callbacks. That means each product can reach the roles and revocation records (a shared database, or a small check endpoint on the sign-in site). Which of the two is an open decision, with a trade-off between speed and how fast a removal takes effect.

## Risks to know about

- Someone can use up an e-mail ID's request allowance (three per 10 minutes by default) to stop a real person from getting a code for a while. The limit is the price of bounding guesses. A new code replaces the old one and resets that code's attempt counter; the separate per-e-mail check limit (10 per window) is what bounds guesses across codes.
- Rate limits trust the address the caller passes in. Behind a proxy, the right header must be chosen by the caller; a wrong choice lets one address look like many, or many look like one.
- E-mail itself is the weak link: whoever can read the mailbox can sign in.
- The unknown-ID answer is the same, but mail sending takes time; a caller should send in the background if timing matters.
- A person with a valid code but no role in the chosen society learns that they have no role. That is the person's own e-mail ID, so it is accepted.
- Revoke by person compares in milliseconds. A session issued in the same millisecond as the revoke counts as revoked.
- No clock-skew allowance: a product whose clock runs ahead by seconds may see a fresh token as not yet valid. The issuer and the products should use one time source.

## What is NOT built (open)

- Wiring into the live app, or any change to its current sign-in.
- A D1 store. It needs an additive migration (challenges, rate counters, roles with a unique Organizer per society and a host count rule, revoked sessions, revoked-person cut-off) and tests of the atomic steps against a real database. Not written here, so no migration exists.
- A real mail sender and its template/translation.
- The HTTP surface: routes, the public key-set address, the check endpoint for products.
- The hand-off itself (options above) and a refresh path. A session lasts 30 minutes and then needs a new code.
- Key storage, rotation routine and a key-ID retirement process (the package supports several keys in the set).
- Hand-over of the Organizer role to another person; an Organizer cannot be removed in this slice.
- Pruning of old rate windows, expired codes and old revocation records.
- Which roles may use which product, and screens for sign-in and role management.
- An audit trail of sign-ins and role changes (the sign-off package has a signed chain that could be reused).
- Hindi wording of the messages.
