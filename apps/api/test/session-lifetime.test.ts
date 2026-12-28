// Team and voter sign-ins last until "Sign out" (400 days from the last visit); the platform owner's stays at 2 hours.
import { describe, expect, test } from "bun:test";
import { requireSession } from "../src/core";
import { H, newEvent } from "./harness";

const DAY = 24 * 3600_000;

describe("sign-in lifetime", () => {
  test("a team sign-in is moved on by each visit and ends on Sign out", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const get = () => h.call("GET", `/api/events/${e.eid}/private`, undefined, e.org);
    h.now += 399 * DAY; expect((await get()).status).toBe(200);
    h.now += 399 * DAY; expect((await get()).status).toBe(200);
    expect((await h.call("POST", "/api/auth/logout", {}, e.org)).status).toBe(200);
    expect((await get()).status).toBe(401);
  });
  test("a sign-out that lands between the read and the renewal is not undone", async () => {
    const h = await H.make(); const e = await newEvent(h);
    const readAt = h.now + 2 * DAY; const endedAt = readAt + 1000; // the sign-out's clock is later than the renewing request's
    const real = h.env.DB; let ended = 0;
    const db = { ...real, batch: real.batch.bind(real), prepare: (sql: string) => {
      const stmt = real.prepare(sql);
      if (!sql.startsWith("SELECT * FROM sessions")) return stmt;
      return { bind: (...a: any[]) => { const bound = stmt.bind(...a); return { first: async () => { const row = await bound.first(); h.raw.query("UPDATE sessions SET expires_ms=?").run(endedAt); ended++; return row; } }; } };
    } } as any;
    const req = new Request("http://t.local/", { headers: { authorization: `Bearer ${e.org}` } });
    await requireSession({ req, env: h.env, db, now: readAt } as any, "staff");
    expect(ended).toBe(1);
    expect((h.raw.query("SELECT expires_ms AS x FROM sessions WHERE kind='staff'").get() as { x: number }).x).toBe(endedAt);
  });
  test("with no visit for more than 400 days it has ended", async () => {
    const h = await H.make(); const e = await newEvent(h);
    h.now += 401 * DAY; expect((await h.call("GET", `/api/events/${e.eid}/private`, undefined, e.org)).status).toBe(401);
  });
  test("the platform owner's sign-in is not moved on", async () => {
    const h = await H.make(); await h.call("POST", "/api/super/request", {});
    const sup = (await h.call("POST", "/api/super/verify", { code: h.codeFor("owner@platform.example") })).body.token;
    const row = () => h.raw.query("SELECT expires_ms - created_ms AS ttl FROM sessions WHERE kind='super'").get() as { ttl: number };
    expect(row().ttl).toBe(2 * 3600_000);
    h.now += 3600_000; expect((await h.call("GET", "/api/super/overview", undefined, sup)).status).toBe(200);
    expect(row().ttl).toBe(2 * 3600_000);
  });
});
