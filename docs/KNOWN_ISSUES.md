# Known issues

## Public-text scanner is a best-effort backstop (owner item; expires 2027-03-31, review before the next release after that date)

packages/engine/src/masking.ts (scanPublic) and the log gate in packages/engine/src/log.ts stop the common ways a complete email address or phone number could reach the public record. They are a backstop, not a proof: the real protection is that private values are masked on the server before anything is written. Other ways to write a number or an address so that the scanner misses it (new look-alike characters, spelled-out digits, unusual separators) are not chased one by one; they are recorded here. Do not rely on the scanner for new fields: mask them at the source. Expiry: on 2027-03-31 this note must be re-read and either renewed by the owner or replaced by a stronger control.

## Reports sealed before 0.3.9 fail verification (owner item)

Any report sealed by a build before this head (0.3.9 test or staging builds, and older ones) will fail the verifier because the chronology wording changed ("e-mail" became "email" in lifecycle.ts, for example email_verified and report_emailed): the verifier compares the whole replayed model by exact string. None exist in production (0.3.9 is not deployed). A report sealed and verified with the new code passes: apps/api/test/lifecycle.test.ts (seal, then verifyReportHtml gives ok, seal, chain and model true).

## What an erasure does not remove (exact list)

Exact technical list of what an erasure does NOT remove (owner item; the public text is only the short generic statement). Corrected 14 Dec 2026 (second correction, TOWNHALL-20261214-FIX):
- The signed public record. Officials' names (and the designation, authority and note typed against them) are stored in FULL in the signed log (official_set entries); they are masked only when shown (output masking, DEC-P06-001), so an erasure does not remove them and the log does not hold "masked names" for officials. Flat numbers stay in it too (people.flat_no; flatNo in attendance_marked, holder_added, vote_recorded, roll_set; person_erased refs; privacy_requests.subject_ref); the reason typed for an erasure (publicReason only scans it for contact details, so a name typed there is published); docLast4 is written as null and never stored.
- The people list (append-only): the masked name, the last letters of the email (up to four letters of the local part) and the last four digits of the phone.
- Payment records: this product's payment_attempt (payer_email_masked, payer_phone_masked, vpa_masked, card last four, RRN; a shred does not touch it) and the full payer name, email and mobile number in ledger B (IT Services) and at Razorpay.
- Audit and security records: access_audit.actor_ref holds the raw person id or flat number in plain text (it is NOT a one-way code); the platform-wide blind indexes ip_idx, dev_idx, bsid_idx, bid_idx; the "acc" fingerprint (HMAC with PEPPER of the IP and device) in every public log entry; private_contacts.email_idx; handshakes monitor_hash, voter_hash, link_hash (device_hash, ua_hash, ip_hash, browser_hash and the attendee name are cleared by a shred; a flat erase also clears that flat's handshake name and token); geo_error and flags in attendance_evidence (the place itself is in the encrypted blob and is destroyed).
- Passcodes and sessions (sessions are never deleted).
- Platform-key audit rows (encrypted client record) for requests with no known event to /api/super, /api/internal, /api/owner, /api/pay and /api/auth; with an event id the row uses the event key and a shred destroys it.
- A recreated event: the copy made with includePrivateRoll (privateRoll true) is not reached by an erasure of the source event.
- Mail already sent (Resend); super_admin_actions.reason; roll_documents.file_name.
- A person-only erase destroys the contact key (p:<pid>); the check-in name and photo of that person's flat use the flat key (f:<flat>) and stay readable until that flat or the whole event is erased. Only the Organizer can erase.

## Free text of an official on public output (masked since 0.3.11)

An official's designation, authority and note are masked (stars; empty stays empty) on every public path: GET /api/events/:id, /api/events/:id/log, /api/r/:id/data, the public report page (officials table, chronology lines and the embedded data), and the public PDF. Not masked, by design: the staff full read (GET /api/events/:id/officials/full), the sealed original the Organizer downloads, and the stored signed log. The whole field is hidden (stars) whatever its length, so a short name typed in a designation, authority or note cannot show. The Organizer should still not type a person's name in those fields.

From 0.3.13 (not before): a KNOWN official or person name typed inside a group label, a person label or a typed reason (an erasure reason, a role-removal reason, a name-change or check-in takeover reason) is replaced by its masked form on every public path (GET /api/events/:id, /log, /template, /r/:id, /r/:id/data, the public PDF). Matching: whole name, any letter case, NBSP, zero-width and full-width letters folded; a name of four or more characters anywhere, even inside another word; a shorter name only as a whole word. NOT matched: a part of a name on its own (a surname alone), a nickname, a misspelling, or a name of someone who is neither an official nor a person of the event. A typed reason stays public by the owner's decision; only those names are hidden in it. The stored signed log and the sealed original keep everything as typed.
