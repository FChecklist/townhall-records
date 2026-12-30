// Project TOWNHALL. Date 2026-12-30. Purpose: the optional human check, with its settings absent and present.
// The keys used here are Cloudflare's published test keys; the verify service itself is stubbed, so no network is needed.
import { afterEach, describe, expect, test } from "bun:test";
import { H, ORG } from "./harness";

const SITE = "1x00000000000000000000AA";
const SECRET = "1x0000000000000000000000000000000AA";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const stubVerify = (success: boolean) => { globalThis.fetch = (async () => new Response(JSON.stringify({ success }))) as unknown as typeof fetch; };
const mails = (h: H) => h.count("SELECT COUNT(*) c FROM mail_outbox WHERE to_addr=?", "owner@platform.example");
const newEventBody = (h: H) => ({ kind: "meeting", eventType: "agm", title: "Annual General Meeting 2026", venue: "Clubhouse", scheduledMs: h.now + 864_000_000, packId: "in-up-aoa", country: "IN", useRecommended: true, society: { name: "Green Park Apartments", address: "12 Park Road, Lucknow", registrationNo: "REG/2020/118", kind: "AOA" }, organizer: ORG });

describe("optional human check: no settings", () => {
  test("the server offers no site key", async () => {
    const h = await H.make();
    expect((await h.call("GET", "/api/config")).body).toEqual({ turnstileSiteKey: "" });
  });
  test("the owner console code request works as before", async () => {
    const h = await H.make({ TEST_MODE: undefined });
    expect((await h.call("POST", "/api/super/request", {})).status).toBe(200);
    expect(mails(h)).toBe(1);
  });
  test("a secret without a server site key does not change the owner console", async () => {
    const h = await H.make({ TEST_MODE: undefined, TURNSTILE_SECRET: SECRET });
    expect((await h.call("GET", "/api/config")).body).toEqual({ turnstileSiteKey: "" });
    expect((await h.call("POST", "/api/super/request", {})).status).toBe(200);
  });
});

describe("optional human check: both settings present", () => {
  const on = () => H.make({ TEST_MODE: undefined, TURNSTILE_SECRET: SECRET, TURNSTILE_SITE_KEY: SITE });
  test("the server offers the site key", async () => {
    expect((await (await on()).call("GET", "/api/config")).body).toEqual({ turnstileSiteKey: SITE });
  });
  test("a failed check is refused in plain words and nothing is sent", async () => {
    const h = await on(); stubVerify(false);
    const r = await h.call("POST", "/api/super/request", { turnstile: "bad" });
    expect(r.status).toBe(403);
    expect(r.body.message).toBe("Please complete the check and try again.");
    expect(mails(h)).toBe(0);
  });
  test("a passed check sends the code", async () => {
    const h = await on(); stubVerify(true);
    expect((await h.call("POST", "/api/super/request", { turnstile: "good" })).status).toBe(200);
    expect(mails(h)).toBe(1);
  });
  test("event creation is checked too", async () => {
    const h = await on(); stubVerify(false);
    expect((await h.call("POST", "/api/events", { ...newEventBody(h), turnstile: "bad" })).status).toBe(403);
    expect(h.count("SELECT COUNT(*) c FROM events")).toBe(0);
  });
});
