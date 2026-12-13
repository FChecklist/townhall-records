// Owner order (2 Dec 2026, UAT): "Choose a time zone should come before choose time."
// On /start/, step 4 ("When and where"), the Time zone field must sit above the four time pickers, and changing the zone must never lose or shift what was already typed.
// Runs the real start.js in a fake browser (happy-dom) against the real handler, the same way ui.test.ts does.
// Run: bun test --isolate apps/api/test/timezone-first.test.ts
import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { handle } from "../src/handler";
import { H } from "./harness";

const PUB = join(import.meta.dir, "../public");
Bun.plugin({ name: "assets-tz", setup(b) { b.onResolve({ filter: /^\/assets\// }, (a) => ({ path: join(PUB, a.path) })); } });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let counter = 1000, inflight = 0;

async function openStart(h: H, lang = "en") {
  const win = new Window({ url: "http://localhost/start/", width: 1200, height: 800, settings: { disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, disableCSSFileLoading: true } });
  const doc = win.document;
  doc.documentElement.innerHTML = readFileSync(join(PUB, "start", "index.html"), "utf8");
  Object.defineProperty(doc, "hidden", { value: true, configurable: true });
  const g: any = globalThis;
  const set = (k: string, v: unknown) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
  for (const k of ["window", "document", "location", "localStorage", "sessionStorage", "history", "Node", "Element", "HTMLElement", "Event", "DOMParser", "getComputedStyle"]) set(k, (win as any)[k]);
  set("navigator", win.navigator); set("self", win);
  win.localStorage.setItem("tw_device", "tzdevice" + String(++counter).padStart(8, "0")); win.localStorage.setItem("tw_lang", lang);
  const consoleErrors: string[] = [];
  g.console = { ...console, error: (...a: any[]) => { consoleErrors.push(a.map(String).join(" ")); }, warn: () => {} };
  let ipn = counter;
  g.fetch = async (input: any, init: any = {}) => {
    const url = typeof input === "string" ? input : input.url; const p = url.replace(/^https?:\/\/[^/]+/, "");
    if (p.startsWith("/api/")) {
      inflight++;
      try {
        const hd = new Headers(init.headers || {}); hd.set("cf-connecting-ip", "10.2." + (ipn % 250) + "." + (++ipn % 250));
        if (!hd.get("x-device-id")) hd.set("x-device-id", "tzdevice" + String(counter).padStart(8, "0"));
        return await handle(new Request("http://localhost" + p, { method: init.method || "GET", headers: hd, body: init.body }), h.env, h.now);
      } finally { inflight--; }
    }
    let file = join(PUB, p.split("?")[0]!); if (existsSync(file) && !extname(file)) file = join(file, "index.html");
    if (!existsSync(file)) return new Response("not found", { status: 404 });
    return new Response(readFileSync(file));
  };
  const q = (s: string) => doc.querySelector(s) as any, qa = (s: string) => [...doc.querySelectorAll(s)] as any[];
  const settle = async () => { for (let i = 0; i < 150; i++) { await wait(15); if (inflight === 0 && !doc.querySelector(".spin")) { await wait(30); if (inflight === 0 && !doc.querySelector(".spin")) return; } } };
  await import(join(PUB, "assets", "start.js") + "?s=" + (++counter)); await settle();
  const fire = (el: any, type: string) => el.dispatchEvent(new win.Event(type, { bubbles: true }));
  const click = async (sel: string) => { q(sel).click(); await settle(); await wait(30); };
  return { win, q, qa, settle, fire, click, consoleErrors, done: () => { try { win.happyDOM.abort(); win.close(); } catch { /* closed */ } } };
}
type Pg = Awaited<ReturnType<typeof openStart>>;

/** Walks the real wizard to step 4 ("When and where"): kind, society, rules (own values), then the page under test. */
async function toWhenStep(pg: Pg) {
  await pg.click("[data-test=next]"); // 1 -> 2 (the default title is fine)
  pg.q("[data-test=society-name]").value = "Green Park Homeowners Association";
  pg.q("[data-test=society-address]").value = "12 Park Road";
  pg.q("[data-test=society-reg]").value = "not yet registered";
  await pg.click("[data-test=next]"); // 2 -> 3
  const own = pg.q("input[name=rmode][value=own]"); own.click(); pg.fire(own, "change");
  await pg.click("[data-test=next]"); // 3 -> 4
  expect(pg.q("[data-test=venue]")).not.toBeNull();
}

describe("start: the time zone comes before the four times", () => {
  test("DOM order on 'When and where': Venue, then Time zone, then all four time pickers", async () => {
    const pg = await openStart(await H.make()); await toWhenStep(pg);
    const venue = pg.q("[data-test=venue]"), tz = pg.q("[data-test=timezone]");
    const times = pg.qa("input[type=datetime-local]");
    expect(tz).not.toBeNull(); expect(times.length).toBe(4);
    const FOLLOWING = 4; // Node.DOCUMENT_POSITION_FOLLOWING: the argument comes after the node it is compared to
    expect(venue.compareDocumentPosition(tz) & FOLLOWING, "zone is below the venue").toBeTruthy();
    for (const t of times) expect(tz.compareDocumentPosition(t) & FOLLOWING, "every time picker is after the zone").toBeTruthy();
    // and the first time picker is the very first date/time control on the page (nothing time-like hides above the zone)
    expect(pg.qa("input[type=datetime-local], select[data-test=timezone]")[0]).toBe(tz);
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("the note says the times BELOW are in this zone, and 'This is the zone your device uses.' only while the device zone is chosen", async () => {
    const pg = await openStart(await H.make()); await toWhenStep(pg);
    const note = () => pg.q("[data-test=timezone-note]").textContent as string;
    const tz = pg.q("[data-test=timezone]");
    expect(note()).toContain("The times below are in this time zone.");
    expect(note()).not.toContain("Times above");
    expect(note()).toContain("This is the zone your device uses.");
    expect(note()).not.toMatch(/(we|our|us)/i); // owner ruling 2 Dec: no we/our/us in customer text
    const other = [...tz.options].map((o: any) => o.value).find((z: string) => z !== tz.value)!;
    tz.value = other; pg.fire(tz, "change");
    expect(note()).toBe("The times below are in this time zone.");
    pg.done();
  });

  test("changing the zone after times were typed loses nothing and shifts nothing (wall-clock text is kept)", async () => {
    const pg = await openStart(await H.make()); await toWhenStep(pg);
    const keys = ["start", "votingStart", "votingEnd", "end"];
    const typed: Record<string, string> = { start: "2027-02-10T18:30", votingStart: "2027-02-10T18:45", votingEnd: "2027-02-10T20:15", end: "2027-02-10T21:00" };
    pg.q("[data-test=venue]").value = "Clubhouse";
    for (const k of keys) { const el = pg.q("[data-test=time-" + k + "]"); el.value = typed[k]; pg.fire(el, "input"); }
    const tz = pg.q("[data-test=timezone]");
    const zones = [...tz.options].map((o: any) => o.value);
    const target = zones.includes("America/New_York") ? "America/New_York" : zones.find((z: string) => z !== tz.value)!;
    tz.value = target; pg.fire(tz, "change");
    for (const k of keys) expect(pg.q("[data-test=time-" + k + "]").value, "right after the zone change: " + k).toBe(typed[k]);
    // go forward and back: the page is rebuilt from what was kept, so this proves the kept state itself, not just the live inputs
    await pg.click("[data-test=next]"); // 2027 start is inside 3 years of Dec 2026 and in the future, so this passes
    expect(pg.q("[data-test=send]"), "moved on to the last step").not.toBeNull();
    await pg.click("[data-test=back]");
    // happy-dom does not honour the `selected` attribute on build (a real browser does), so read the chosen option from the attribute the page wrote
    expect(pg.q("[data-test=timezone] option[selected]").value).toBe(target);
    expect(pg.q("[data-test=venue]").value).toBe("Clubhouse");
    for (const k of keys) expect(pg.q("[data-test=time-" + k + "]").value, "after Back: " + k).toBe(typed[k]);
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("Hindi: the two new note sentences are translated and the old 'above' sentence is gone", () => {
    const hi = JSON.parse(readFileSync(join(PUB, "assets", "ui-hi.json"), "utf8"));
    expect(hi["The times below are in this time zone. This is the zone your device uses."]).toMatch(/[ऀ-ॿ]/);
    expect(hi["The times below are in this time zone."]).toMatch(/[ऀ-ॿ]/);
    const js = readFileSync(join(PUB, "assets", "start.js"), "utf8");
    expect(js).not.toContain("Times above are in this time zone");
    expect(js).not.toContain("We picked");
    expect(hi["The times below are in this time zone. We picked the one your device uses."]).toBeUndefined();
  });
});

describe("other screens that show a time zone with times: the zone is named before the times", () => {
  const src = (f: string) => readFileSync(join(PUB, "assets", f), "utf8");
  test("Team Desk setup: the 'browser's time zone' line sits before the four time inputs", () => {
    const s = src("desk-setup.js"); const card = s.indexOf('t("The four times")');
    expect(card).toBeGreaterThan(0);
    const zone = s.indexOf("Times are in your browser's time zone", card), rows = s.indexOf("rows.map", card);
    expect(zone).toBeGreaterThan(card); expect(zone).toBeLessThan(rows);
  });
  test("End or move, postpone form: the event's time zone line comes before the time inputs", () => {
    const s = src("desk-end.js"); const zone = s.indexOf("Times are in the event's time zone: ") , use = s.indexOf(", mk,", zone);
    expect(zone).toBeGreaterThan(0); expect(use).toBeGreaterThan(zone);
  });
  test("End or move, recreate form: the zone is written in the label of the date and time box", () => {
    expect(src("desk-end.js")).toContain('field(t("New date and time (event\'s time zone: ") + tz + ")", when)');
  });
});
