# signoff (TR-5, version 0.6.0)

## What

A small, dependency-free package that lets an organizer ask named people to sign off a result document, collects their answers, checks them and reports.
Each person gets a personal link and a 6-digit code (by e-mail, sent by the caller). They can sign or decline.

## Why

To keep a simple, tamper-evident record of who agreed to which exact version of a document, and when, without a heavy signing service.

**This is not a legal e-signature product and makes no claim that a signature is legally valid. Please verify with a local lawyer** whether this is enough for your purpose and place.

## How

```ts
import { MemoryStore, createRequest, sign, decline, report, verifyRequest, fingerprintDocument } from "./src/index";

const store = new MemoryStore();                       // or your own SignoffStore
const fp = fingerprintDocument(documentBytesOrText);
const { request, messages } = await createRequest({
  store, title: "Town hall result", docFingerprint: fp,
  signers: ["ann@example.org", "bob@example.org", "cy@example.org"],
  threshold: 2, baseUrl: "https://example.org/sign", now: Date.now(),
});
// messages[i] = { to, subject, body, link, code }  -> YOU send them. The module sends nothing.

// when a person opens the link (token = the `t` query value) and types the code:
const result = await sign({ store, token, code, person: email, currentFingerprint: fingerprintDocument(currentDoc), now: Date.now() });
// or: await decline({ store, token, code, person: email, now: Date.now() });

const rep = await report(store, request.id, Date.now());   // rep.text is plain words
const check = await verifyRequest(store, request.id);      // { ok, problems[] }
```

Tip: the message holds link and code together because that is the requested flow. If you can, send the code over a second channel for more safety.

## Logic

- **Row** (one per answer): person (e-mail ID), time, document fingerprint (SHA-256), code proof, previous row hash, row hash. Also the action (`sign` or `decline`) and a row number.
- **Code proof** = SHA-256 of `salt:code`. The salt is random per request. The code and the link token are never stored: only hashes.
- **Chain**: each row hash covers the row's content and the previous row hash. The first row follows a hash made from the request id. The request record keeps the newest hash and the row count (the "head").
- **Checks on sign/decline**, in this order: link known, not already used, not locked, not expired, request not already FINAL, e-mail matches the one the link was made for, code right (wrong codes are counted; at the limit the link locks), and for signing, the document fingerprint is still the requested one (else refused, link stays usable).
- **One use only**: the store moves the link from `pending` to `used`/`declined` atomically; a second try is refused.
- **Threshold**: when the number of `sign` rows reaches N, the request becomes `FINAL`. Declines do not count. After FINAL, the other links are politely refused.
- **Verification** finds a changed row, a removed row, a swapped order, a cut-off last row (via the head), a row for another document version, a person not asked, the same person twice, a code proof that does not match, and a FINAL flag that does not fit the rows.
  Limit: someone who can rewrite the whole store, head included, can rebuild a consistent chain. To guard against that, copy the head hash somewhere you trust (for example into the final minutes).

## Input

- `createRequest`: `store, title, docFingerprint (64 hex), signers[], threshold (1..M), baseUrl, now (ms), organizer?, ttlMs? (default 3 days), maxAttempts? (default 5)`.
- `sign`: `store, token, code, person, currentFingerprint, now`. `decline`: same without `currentFingerprint`.
- Storage: implement `SignoffStore` (see `src/types.ts`). `claimInvitation`, `addWrongAttempt` and `appendRow` must be atomic in a real database. `MemoryStore` is for tests.

## Output

- `createRequest` returns `{ request, messages }`.
- `sign` / `decline` return `{ ok: true, row, status }` or `{ ok: false, reason, message, attemptsLeft? }`. Reasons: `invalid-link, already-used, locked, expired, request-final, wrong-person, wrong-code, stale-document`. `message` is gentle plain text, safe to show.
- `report` returns counts, lists (signed, declined, waiting, locked, expired), `canStillReach`, the verification and a `text` summary.

## Copying into another product

`HASHES.sha256` lists SHA-256 hashes of the source and test files. After copying, run `sha256sum -c HASHES.sha256` from this folder (paths are relative to it) to confirm the copy is identical.

## Tests

`bun test` (42 tests). Which rule each test covers is in the test names; the break-on-purpose check is in `CHANGELOG.md`.
