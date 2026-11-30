# Changelog

## 0.1.0 - release date: (blank, not deployed)

Version file: `packages/signin/version.json` (commit `a8cf1bc`, release date blank until deployed).

First slice of the shared sign-in (TR-2). A new package; the live app's sign-in is unchanged.

- Request and check a 6-digit code for an e-mail ID: salted scrypt hash, 10-minute default expiry, attempts counted atomically BEFORE the check, rate limits per e-mail ID and per address, same answer for known and unknown IDs. Store and mail sender are interfaces; no real sender.
- Session token signed with ES256 (WebCrypto): issuer, one audience (a product), society, person, unique ID, key ID, short expiry, role snapshot. Public key set and a verify function that needs no private key. Algorithm pinned in code.
- Roles per society (organizer, host, voter, official, signer): one Organizer, up to 10 hosts, atomic in the store. Verification requires live role and revocation callbacks. Sign-out by session and by person.
- No cookie set. In-memory store for tests with a documented atomicity contract. No D1 store (listed as open in `docs/SIGNIN.md`).
- 50 tests with fixed clocks, including three falsifiability tests (racy attempt counter, header-trusting verifier, snapshot-only role check).
- No dependencies (built-in `node:crypto` and WebCrypto only).
