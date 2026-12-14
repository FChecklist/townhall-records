// Project TOWN v0.3.9, change TOWN-20261214-RETENTION. The automatic retention sweep is OFF unless the deployment sets RETENTION_SWEEP to "1".
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const src = (f: string) => readFileSync(join(import.meta.dir, "..", f), "utf8");
test("the sweep runs only when RETENTION_SWEEP is \"1\", the setting is declared and documented", () => {
  expect(src("src/handler.ts")).toContain('c.env.RETENTION_SWEEP !== "1" ? []');
  expect(src("src/core.ts")).toContain("RETENTION_SWEEP?: string");
  expect(src("wrangler.toml")).toContain("RETENTION_SWEEP");
});
test("no visible text promises a retention period or says data is erased after a time", () => {
  for (const f of ["public/assets/privacy.js"]) expect(src(f)).not.toMatch(/365 days|retention period/);
});
