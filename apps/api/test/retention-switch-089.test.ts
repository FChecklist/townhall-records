// Project TOWN v0.3.9, change TOWN-20261214-RETENTION. Visible text never promises a retention period or an automatic erasure.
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
