// PAY-FIX-2 (finding C3). Project TOWNHALL, version 0.3.4, change id CHG-TOWNHALL-20261218-PAYFIX2.
// Purpose: unit tests for the host-name rules behind the TEST_MODE production guard (apps/api/src/core.ts).
// The end-to-end checks through the API are in test-mode-guard.test.ts.
import { describe, expect, test } from "bun:test";
import { isProductionHost, normalizeHost, testModeOn } from "../src/core";
import type { Env } from "../src/core";

describe("production host rules (PAY-FIX-2)", () => {
  const production = [
    "townhall-records.com",
    "townhall-records.com.",
    "townhall-records.com..",
    "TOWNHALL-RECORDS.COM",
    "townhall-records.com:443",
    "user@townhall-records.com",
    "console.townhall-records.com",
    "x.townhall-records.com.",
    "aoa-rwa.pages.dev",
    "aoa-rwa.pages.dev.",
    "branch.aoa-rwa.pages.dev",
    "",
    "   ",
  ];
  for (const host of production) {
    test(`"${host}" is production (refused)`, () => expect(isProductionHost(host)).toBe(true));
  }

  const notProduction = [
    "x",
    "localhost",
    "127.0.0.1",
    "[::1]",
    "notTownhall-records.com",
    "mytownhall-records.com",
    "townhall-records.com.evil.test",
    "townhall-records.com.evil.test.",
    "aoa-rwa.pages.dev.evil.test",
    "xtownhall-records.com",
    "evil-townhall-records.com",
    "townhall-site.pages.dev", // the website project: not on the list, and it has no /api Function
  ];
  for (const host of notProduction) {
    test(`"${host}" is not production (test mode allowed)`, () => expect(isProductionHost(host)).toBe(false));
  }

  test("normalizeHost drops the user name, the port and every trailing dot, and lower-cases", () => {
    expect(normalizeHost("User@Console.Townhall-Records.COM.:8443")).toBe("console.townhall-records.com");
    expect(normalizeHost("[::1]:8788")).toBe("[::1]");
    expect(normalizeHost("  x  ")).toBe("x");
  });

  test("testModeOn: flag on, test host -> true; flag off -> false", () => {
    expect(testModeOn({ env: { TEST_MODE: "1" } as Env, url: new URL("http://localhost:8788/api/x") })).toBe(true);
    expect(testModeOn({ env: { TEST_MODE: "0" } as Env, url: new URL("http://localhost:8788/api/x") })).toBe(false);
    expect(testModeOn({ env: {} as Env, url: new URL("http://localhost:8788/api/x") })).toBe(false);
  });

  test("testModeOn: flag on, production with trailing dot -> false (refused)", () => {
    expect(testModeOn({ env: { TEST_MODE: "1" } as Env, url: new URL("https://townhall-records.com./api/x") })).toBe(false);
  });

  test("the production warning is written once per request context, not once per call", () => {
    const originalWarn = console.warn; const warnings: string[] = [];
    console.warn = (...a: unknown[]) => { warnings.push(a.map(String).join(" ")); };
    try {
      const ctx = { env: { TEST_MODE: "1" } as Env, url: new URL("https://townhall-records.com/api/x") };
      expect(testModeOn(ctx)).toBe(false); expect(testModeOn(ctx)).toBe(false); expect(testModeOn(ctx)).toBe(false);
      expect(warnings.length).toBe(1);
      const next = { env: { TEST_MODE: "1" } as Env, url: new URL("https://townhall-records.com/api/y") };
      expect(testModeOn(next)).toBe(false);
      expect(warnings.length).toBe(2);
    } finally { console.warn = originalWarn; }
  });

  test("testModeOn fails closed when the URL cannot be read", () => {
    // An unreadable host is treated as production, so test mode is refused.
    const broken = { get hostname(): string { throw new Error("unreadable"); } } as unknown as URL;
    expect(testModeOn({ env: { TEST_MODE: "1" } as Env, url: broken })).toBe(false);
  });
});
