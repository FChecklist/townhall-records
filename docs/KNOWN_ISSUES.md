# Known issues

## Public-text scanner is a best-effort backstop (owner item; expires 2027-03-31, review before the next release after that date)

packages/engine/src/masking.ts (scanPublic) and the log gate in packages/engine/src/log.ts stop the common ways a complete email address or phone number could reach the public record. They are a backstop, not a proof: the real protection is that private values are masked on the server before anything is written. Other ways to write a number or an address so that the scanner misses it (new look-alike characters, spelled-out digits, unusual separators) are not chased one by one; they are recorded here. Do not rely on the scanner for new fields: mask them at the source. Expiry: on 2027-03-31 this note must be re-read and either renewed by the owner or replaced by a stronger control.
