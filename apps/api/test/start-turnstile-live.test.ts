// Project: TOWNHALL (P06). Release 0.8.1 (unreleased app code; not deployed). Date: 2026-12-12.
// Purpose: DEC-P06-010. The public Start form must not demand a Turnstile token when no site key is set,
// the same rule as the server (checkTurnstile returns with no check unless both keys are set).
// This guards the rule in the code, so the app is ready when it is deployed.
// Run: bun test --isolate --timeout 60000 apps/api/test/start-turnstile-live.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const start = readFileSync(join(import.meta.dir, "../public/assets/start.js"), "utf8");
const config = JSON.parse(readFileSync(join(import.meta.dir, "../public/config.json"), "utf8"));

describe("Start form Turnstile rule follows the live rule (DEC-P06-010)", () => {
  test("the form blocks only when the site key is set and the token is empty", () => {
    expect(start).toContain("const siteKeySet = !!(await config()).turnstileSiteKey;");
    expect(start).toContain("if (!ts && siteKeySet)");
    expect(start).not.toMatch(/if \(!ts\) \{ errBox/);
  });
  test("the public config is the no-check state (no site key, test mode off)", () => {
    expect(config.turnstileSiteKey).toBe("");
    expect(config.testMode).toBe(false);
  });
});
