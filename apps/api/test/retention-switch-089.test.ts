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
const STATEMENT = ["Erasing destroys the key to the private details held for", "It does not remove: the signed public record", "payment records (also held by IT Services and Razorpay)", "audit and security records that carry one-way lookup codes", "sign-in sessions, or mail already sent", "becomes part of the public record"];
test("the short generic erase statement is in the privacy page, the confirms and the answers; the old claims are gone", () => {
  for (const f of ["apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js", "apps/api/src/handler.ts"]) { const t = src(f); for (const part of STATEMENT) expect(t).toContain(part); }
  const end = src("apps/api/public/assets/desk-end.js"); expect(end).toContain("The reason you type is published in the public record");
  expect(end).toContain("held for this person"); expect(end).toContain("held for this flat"); expect(end).toContain("held for this event");
  for (const f of ["apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js", "apps/api/src/handler.ts", "packages/engine/src/terms.ts", "site/terms.html", "site/hoa/terms.html", "scripts/make-site.ts", "scripts/make-rules-doc.ts"]) {
    const t = src(f); expect(t).not.toContain("including you and us"); expect(t).not.toContain("readable by anyone"); expect(t).not.toContain("cannot be edited or deleted by anyone, including the platform owner"); expect(t).not.toMatch(/Organizer or (the )?owner/);
  }
  expect(src("apps/api/public/assets/privacy.js")).toContain("automatic erasure is off unless the operator turns it on");
  expect(src("apps/api/public/assets/privacy.js")).not.toMatch(/Nothing is erased automatically|nothing is erased on a timer/);
  expect(src("packages/engine/src/rules.ts")).not.toContain("nothing is erased on a timer");
  expect(TERMS_TEXT).toContain("any change to the record can be detected"); expect(TERMS_TEXT).not.toContain("cannot be edited or deleted by anyone");
});
test("'Organizer or the owner' appears in no public text source", () => {
  for (const f of ["apps/api/public/assets/privacy.js", "apps/api/public/assets/desk-end.js", "apps/api/public/assets/desk-rights.js", "apps/api/src/handler.ts", "packages/engine/src/rules.ts", "packages/engine/src/terms.ts", "scripts/make-rules-doc.ts", "scripts/make-site.ts", "site/privacy.html", "site/hoa/privacy.html", "site/terms.html", "site/hoa/terms.html", "apps/api/wrangler.toml"]) expect(src(f)).not.toMatch(/Organizer or (the )?owner/);
});
