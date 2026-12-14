// Project TOWNHALL v0.3.9, change TOWNHALL-20261214-RETENTION. Visible text never promises a retention period or an automatic erasure.
// (The runtime check that the sweep is off by default is in e2e.test.ts: a tick with RETENTION_SWEEP unset erases nothing.)
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TERMS_TEXT } from "../../../packages/engine/src";
const root = join(import.meta.dir, "../../..");
const src = (f: string) => readFileSync(join(root, f), "utf8");
test("the setting is declared and documented", () => {
  expect(src("apps/api/src/core.ts")).toContain("RETENTION_SWEEP?: string");
  expect(src("apps/api/wrangler.toml")).toContain("RETENTION_SWEEP");
});
test("no visible text promises a retention period, an automatic erasure or untraceability", () => {
  for (const f of ["apps/api/public/assets/privacy.js", "scripts/make-rules-doc.ts", "site/privacy.html", "site/hoa/privacy.html", "site/terms.html", "site/hoa/terms.html", "scripts/make-site.ts"]) {
    expect(src(f)).not.toMatch(/365 days|retention period|erased automatically after|cannot be traced back to you|can no longer be traced/);
  }
  expect(TERMS_TEXT).not.toMatch(/365 days|retention period|erased automatically after|cannot be traced back to you|can no longer be traced/);
});
test("the erase confirm texts and the privacy page say what stays, with no 'readable by anyone' or 'including you and us'", () => {
  const end = src("apps/api/public/assets/desk-end.js"), priv = src("apps/api/public/assets/privacy.js");
  for (const f of [end, priv, src("apps/api/src/handler.ts")]) { expect(f).not.toContain("readable by anyone"); expect(f).not.toContain("including you and us"); }
  for (const part of ["the app can no longer decrypt them", "this product's payment records and the central ledger kept by IT Services", "requests that arrive without an event", "can no longer be read by the app", "only when the flat or the whole event is erased"]) { expect(end).toContain(part); }
  expect(priv).toContain("the full card number (the last four digits are kept)"); expect(priv).toContain("automatic erasure is off unless the operator turns it on");
  expect(priv).not.toMatch(/people\.flat_no|subject_ref|\/api\/super|docLast4|last four characters|Organizer or the owner|or the owner/);
  expect(src("packages/engine/src/rules.ts")).toContain("automatic erasure is off unless the operator turns it on");
});
test("'Organizer or the owner' appears in no public text source", () => {
  for (const f of ["apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js", "apps/api/public/assets/desk-rights.js", "apps/api/src/handler.ts", "packages/engine/src/rules.ts", "packages/engine/src/terms.ts", "scripts/make-rules-doc.ts", "scripts/make-site.ts", "site/privacy.html", "site/hoa/privacy.html", "site/terms.html", "site/hoa/terms.html", "apps/api/wrangler.toml"]) expect(src(f)).not.toMatch(/Organizer or (the )?owner/);
});
