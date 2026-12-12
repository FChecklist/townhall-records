// Project: TOWNHALL (P06). Release 0.8.1. Date: 2026-12-12.
// Purpose: DEC-P06-010. The Turnstile check follows the LIVE rule of the voter-list app
// (FChecklist/voter-list, commit 2614edc, src/auth.ts): "not set up = no check".
// The check is on only when BOTH TURNSTILE_SITE_KEY and TURNSTILE_SECRET are set.
// Production has neither today, so sign-in must not be refused.
// Run: bun test --isolate --timeout 60000 apps/api/test/turnstile-live-rule.test.ts
import { afterEach, describe, expect, test } from "bun:test";
import { checkTurnstile } from "../src/core";

// A minimal context: only the fields checkTurnstile reads.
const ctx = (env: Record<string, string | undefined>) => ({ env }) as any;

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

describe("Turnstile follows the live rule (DEC-P06-010)", () => {
  test("neither key nor secret set: no check, any token passes (live behaviour)", async () => {
    await expect(checkTurnstile(ctx({}), "")).resolves.toBeUndefined();
    await expect(checkTurnstile(ctx({}), "anything")).resolves.toBeUndefined();
  });

  test("only the site key set: no check (live: both must be set)", async () => {
    await expect(checkTurnstile(ctx({ TURNSTILE_SITE_KEY: "0x-site" }), "")).resolves.toBeUndefined();
  });

  test("only the secret set: no check (live: both must be set)", async () => {
    await expect(checkTurnstile(ctx({ TURNSTILE_SECRET: "0x-secret" }), "")).resolves.toBeUndefined();
  });

  test("both set and no token: refused (the check is on)", async () => {
    globalThis.fetch = (async () => ({ json: async () => ({ success: false }) })) as any;
    await expect(checkTurnstile(ctx({ TURNSTILE_SITE_KEY: "0x-site", TURNSTILE_SECRET: "0x-secret" }), "")).rejects.toThrow();
  });

  test("both set and a token the provider rejects: refused", async () => {
    globalThis.fetch = (async () => ({ json: async () => ({ success: false }) })) as any;
    await expect(checkTurnstile(ctx({ TURNSTILE_SITE_KEY: "0x-site", TURNSTILE_SECRET: "0x-secret" }), "bad-token")).rejects.toThrow();
  });

  test("both set and a token the provider accepts: passes", async () => {
    globalThis.fetch = (async () => ({ json: async () => ({ success: true }) })) as any;
    await expect(checkTurnstile(ctx({ TURNSTILE_SITE_KEY: "0x-site", TURNSTILE_SECRET: "0x-secret" }), "good-token")).resolves.toBeUndefined();
  });
});
