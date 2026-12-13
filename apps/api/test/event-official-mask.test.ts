// Project: TOWNHALL (in-app product, apps/api public event page)
// Version: 0.3.7 (change id CHG-TOWNHALL-20261211-003)
// Date: 2026-12-11
// Purpose: owner ruling (a) of 11 Dec 2026, extended to the public event page (apps/api/public/assets/event.js).
//          A viewer of the public page must see the masked form of a committee or officer name, never the full name.
//          Also checks that the page's copy of the masking rule gives the same answer as the engine's maskName helper.
// Run: bun test --isolate --timeout 120000 apps/api/test/event-official-mask.test.ts  (needs about 1 GB free RAM)
import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { handle } from "../src/handler";
import { H } from "./harness";
import { build } from "./states";
import { maskName } from "../../../packages/engine/src/masking";

const PUB = join(import.meta.dir, "../public");
Bun.plugin({ name: "assets-official-mask", setup(b) { b.onResolve({ filter: /^\/assets\// }, (a) => ({ path: join(PUB, a.path) })); } });

const OFFICIAL_NAME = "Anand Kumar Verma";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let counter = 0;

// The page's own copy of the rule, taken from event.js so the test runs the code that ships (no duplicate to drift).
const eventJs = readFileSync(join(PUB, "assets/event.js"), "utf8");
// event.js uses Windows line endings (CRLF), so the end-of-function match allows \r before each \n.
const fnSrc = /function maskOfficialName\([\s\S]*?\r?\n}\r?\n/.exec(eventJs)?.[0] ?? "";
const pageMask = new Function(fnSrc + "; return maskOfficialName;")() as (n: string) => string;

describe("the page's masking rule matches the engine's maskName", () => {
  test("the function is found in event.js", () => {
    expect(fnSrc.length).toBeGreaterThan(0);
  });
  for (const name of [OFFICIAL_NAME, "Rajat Agarwal", "Anil", "Om Rao", "Rajat Kumar Agarwal", "Ruth Jo Lee", "  "]) {
    test(`"${name}" gives the same masked form on the page and in the engine`, () => {
      expect(pageMask(name)).toBe(maskName(name));
    });
  }
  test("the masked form of the official is the one the report shows", () => {
    expect(pageMask(OFFICIAL_NAME)).toBe("Ana****** Kum****** Ver******");
  });
});

describe("a full official name does not appear on the public event page", () => {
  test("the team tab shows the masked form and never the full name", async () => {
    // A meeting in the published state, with one committee member added by the Organizer.
    const w = await build(await H.make(), "published", "meeting", false);
    const eid = w.ctx.eid;
    const added = await w.h.call("POST", `/api/events/${eid}/officials`, { group: "committee", groupLabel: "Election Conduct Committee", name: OFFICIAL_NAME, designation: "Chairperson", authority: "Presides over the vote", note: "" }, w.tokens.organizer);
    expect(added.status).toBeLessThan(300);

    // A fake browser that runs the real event.js against the real handler (the same approach as ui.test.ts).
    const win = new Window({ url: "http://localhost/e/" + eid + "#team", width: 1200, height: 800, settings: { disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, disableCSSFileLoading: true } });
    const doc = win.document;
    doc.documentElement.innerHTML = readFileSync(join(PUB, "e/index.html"), "utf8");
    const g: any = globalThis;
    const set = (k: string, v: unknown) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
    for (const k of ["window", "document", "location", "localStorage", "sessionStorage", "history", "Node", "Element", "HTMLElement", "Event", "DOMParser", "getComputedStyle"]) set(k, (win as any)[k]);
    set("navigator", win.navigator); set("self", win);
    win.localStorage.setItem("tw_device", "officialmask" + String(++counter).padStart(8, "0")); win.localStorage.setItem("tw_lang", "en");
    let inflight = 0;
    g.fetch = async (input: any, init: any = {}) => {
      const url = typeof input === "string" ? input : input.url; const p = url.replace(/^https?:\/\/[^/]+/, "");
      if (p.startsWith("/api/")) {
        inflight++;
        try {
          const hd = new Headers(init.headers || {}); hd.set("cf-connecting-ip", "10.2.0.1"); hd.set("x-device-id", "officialmask00000001");
          return await handle(new Request("http://localhost" + p, { method: init.method || "GET", headers: hd, body: init.body }), w.h.env, w.h.now);
        } finally { inflight--; }
      }
      let f = p.split("?")[0]!; if (/^\/e\//.test(f)) f = "/e/index.html";
      let file = join(PUB, f); if (existsSync(file) && !extname(file)) file = join(file, "index.html");
      if (!existsSync(file)) return new Response("not found", { status: 404 });
      return new Response(readFileSync(file));
    };
    try {
      await import(join(PUB, "assets/event.js") + "?official=" + (++counter));
      for (let i = 0; i < 150; i++) { await wait(15); if (inflight === 0 && !doc.querySelector(".spin")) { await wait(30); if (inflight === 0) break; } }
      const visible = (doc.body.textContent ?? "");
      // The masked form is on the page, and the full name is not.
      expect(visible).toContain(pageMask(OFFICIAL_NAME));
      expect(visible).toContain("Ana****** Kum****** Ver******");
      expect(visible).not.toContain(OFFICIAL_NAME);
    } finally {
      try { win.happyDOM.abort(); win.close(); } catch { /* already closed */ }
    }
  });
});
