// Project: TOWNHALL (Townhall Records app)
// Version: 0.4.0 (change id CHG-TOWNHALL-20261223-OD)
// Date: 23 Dec 2026
// Purpose: owner-accepted UX decisions (option A, 23 Dec 2026), built and guarded here:
//   OD-8: the four "reason" boxes in the Team Desk setup are a dropdown of usual reasons plus "Other (write it)";
//         the chosen words are stored as the reason (the record keeps its shape: one line of text).
//   OD-9: on /start/, one tick box "Not yet registered" fills the registration field (no typing of that phrase).
//         It is not a consent or agree box.
// Runs the real start.js and desk.js in a fake browser (happy-dom) against the real handler, the same way ui.test.ts does.
// Run: bun test --isolate --timeout 120000 apps/api/test/ux-od-townhall.test.ts
import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { handle } from "../src/handler";
import { H, getLog, newEvent } from "./harness";

const PUB = join(import.meta.dir, "../public");
Bun.plugin({ name: "assets-od", setup(b) { b.onResolve({ filter: /^\/assets\// }, (a) => ({ path: join(PUB, a.path) })); } });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let counter = 3000, inflight = 0;

/** Opens one in-app page in happy-dom, wired to the real handler. */
async function openPage(h: H, path: string, module: string, session: Record<string, unknown> = {}) {
  const win = new Window({ url: "http://localhost" + path, width: 375, height: 812, settings: { disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, disableCSSFileLoading: true } });
  const doc = win.document;
  doc.documentElement.innerHTML = readFileSync(join(PUB, path.split("?")[0]!.split("#")[0]!, "index.html"), "utf8");
  Object.defineProperty(doc, "hidden", { value: true, configurable: true });
  const g: any = globalThis;
  const set = (k: string, v: unknown) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true });
  for (const k of ["window", "document", "location", "localStorage", "sessionStorage", "history", "Node", "Element", "HTMLElement", "Event", "DOMParser", "getComputedStyle"]) set(k, (win as any)[k]);
  set("navigator", win.navigator); set("self", win);
  win.localStorage.setItem("tw_device", "oddevice" + String(++counter).padStart(8, "0")); win.localStorage.setItem("tw_lang", "en");
  for (const [k, v] of Object.entries(session)) win.sessionStorage.setItem("tw_" + k, JSON.stringify(v));
  if (doc.documentElement.innerHTML.includes("/assets/phonefield.js")) { (win as any).fetch = async () => ({ ok: false, text: async () => "" }); new Function("window", readFileSync(join(PUB, "assets/phonefield.js"), "utf8"))(win); }
  const consoleErrors: string[] = [];
  g.console = { ...console, error: (...a: any[]) => { consoleErrors.push(a.map(String).join(" ")); }, warn: () => {} };
  let ipn = counter;
  g.fetch = async (input: any, init: any = {}) => {
    const url = typeof input === "string" ? input : input.url; const p = url.replace(/^https?:\/\/[^/]+/, "");
    if (p.startsWith("/api/")) {
      inflight++;
      try {
        const hd = new Headers(init.headers || {}); hd.set("cf-connecting-ip", "10.3." + (ipn % 250) + "." + (++ipn % 250));
        if (!hd.get("x-device-id")) hd.set("x-device-id", "oddevice" + String(counter).padStart(8, "0"));
        return await handle(new Request("http://x" + p, { method: init.method || "GET", headers: hd, body: init.body }), h.env, h.now);
      } finally { inflight--; }
    }
    let file = join(PUB, p.split("?")[0]!); if (existsSync(file) && !extname(file)) file = join(file, "index.html");
    if (!existsSync(file)) return new Response("not found", { status: 404 });
    return new Response(readFileSync(file));
  };
  const q = (s: string) => doc.querySelector(s) as any, qa = (s: string) => [...doc.querySelectorAll(s)] as any[];
  const settle = async () => { for (let i = 0; i < 150; i++) { await wait(15); if (inflight === 0 && !doc.querySelector(".spin")) { await wait(30); if (inflight === 0 && !doc.querySelector(".spin")) return; } } };
  await import(join(PUB, "assets", module) + "?s=" + (++counter)); await settle();
  const fire = (el: any, type: string) => el.dispatchEvent(new win.Event(type, { bubbles: true }));
  const click = async (sel: string | any) => { (typeof sel === "string" ? q(sel) : sel).click(); await settle(); await wait(30); };
  return { win, doc, q, qa, settle, fire, click, consoleErrors, done: () => { try { win.happyDOM.abort(); win.close(); } catch { /* closed */ } } };
}

// ================================================================ OD-9: "Not yet registered" tick box on /start/, step 2
describe("OD-9: a 'Not yet registered' tick box fills the registration field", () => {
  async function toSociety(h: H) {
    const pg = await openPage(h, "/start/", "start.js");
    await pg.click("[data-test=next]"); // 1 -> 2 (the default title is fine)
    expect(pg.q("[data-test=society-reg]")).not.toBeNull();
    pg.q("[data-test=society-name]").value = "Green Park Homeowners Association";
    pg.q("[data-test=society-address]").value = "12 Park Road";
    return pg;
  }

  test("ticking it fills the field with 'Not yet registered', locks it, and Next passes without typing", async () => {
    const pg = await toSociety(await H.make());
    const box = pg.q("[data-test=society-unreg] input[type=checkbox]");
    expect(box, "the tick box is on the society screen").not.toBeNull();
    expect(box.checked, "it starts unticked").toBe(false);
    expect(pg.q("[data-test=society-reg]").value).toBe("");
    box.click(); pg.fire(box, "change");
    expect(pg.q("[data-test=society-reg]").value).toBe("Not yet registered");
    expect(pg.q("[data-test=society-reg]").disabled, "the filled field cannot be typed over while ticked").toBe(true);
    await pg.click("[data-test=next]"); // 2 -> 3
    expect(pg.qa("[data-test=error]").map((x) => x.textContent)).toEqual([]);
    expect(pg.q("input[name=rmode]"), "moved on to the rules step").not.toBeNull();
    // Back: the screen is rebuilt from the kept answer, and the box shows ticked again
    await pg.click("[data-test=back]");
    expect(pg.q("[data-test=society-reg]").value).toBe("Not yet registered");
    expect(pg.q("[data-test=society-unreg] input[type=checkbox]").checked).toBe(true);
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("unticking empties the field and opens it for typing; an empty field still stops Next", async () => {
    const pg = await toSociety(await H.make());
    const box = pg.q("[data-test=society-unreg] input[type=checkbox]");
    box.click(); pg.fire(box, "change"); box.click(); pg.fire(box, "change");
    expect(box.checked).toBe(false);
    expect(pg.q("[data-test=society-reg]").value).toBe("");
    expect(pg.q("[data-test=society-reg]").disabled).toBe(false);
    await pg.click("[data-test=next]");
    const errs = pg.qa("[data-test=error]").map((x) => x.textContent).join(" ");
    expect(errs).toContain("tick \"Not yet registered\"");
    expect(pg.q("[data-test=society-reg]"), "still on the society screen").not.toBeNull();
    pg.done();
  });

  test("a typed registration number still works, and leaves the box unticked", async () => {
    const pg = await toSociety(await H.make());
    pg.q("[data-test=society-reg]").value = "REG/2020/118";
    await pg.click("[data-test=next]");
    expect(pg.q("input[name=rmode]")).not.toBeNull();
    await pg.click("[data-test=back]");
    expect(pg.q("[data-test=society-reg]").value).toBe("REG/2020/118");
    expect(pg.q("[data-test=society-unreg] input[type=checkbox]").checked).toBe(false);
    pg.done();
  });

  test("the hint no longer asks anyone to type the phrase; the box is the only new tick box and it is not an agree box", () => {
    const js = readFileSync(join(PUB, "assets", "start.js"), "utf8");
    expect(js).not.toContain("type: not yet registered");
    expect(js).not.toContain("or: not yet registered");
    expect(js).toContain('checks("unreg"');
    const label = /checks\("unreg", \[\{ value: "yes", label: t\("([^"]+)"\)/.exec(js)?.[1];
    expect(label).toBe("Not yet registered");
    expect(label!).not.toMatch(/agree|accept|consent/i);
  });
});

// ================================================================ OD-8: reasons are a choice in the Team Desk setup
describe("OD-8: the four reason boxes are a dropdown of usual reasons plus 'Other (write it)'", () => {
  async function openSetup() {
    const h = await H.make(); const e = await newEvent(h);
    const pg = await openPage(h, "/desk/", "desk.js", { desk: { eid: e.eid, pid: e.pid, token: e.org, roles: ["organizer"] } });
    const tab = pg.qa("[data-test=tabs] button").find((x) => (x.textContent ?? "").trim() === "Setup");
    expect(tab, "the Setup tab").toBeTruthy();
    await pg.click(tab); await wait(60); await pg.settle();
    return { h, e, pg };
  }
  const goStep = async (pg: Awaited<ReturnType<typeof openPage>>, i: number) => { await pg.click(pg.qa("[data-test=setup-wizard] ol.steps li")[i]); await wait(60); await pg.settle(); };

  test("schedule change: a usual reason is chosen from the list (no typing) and those words are stored as the reason", async () => {
    const { h, e, pg } = await openSetup(); await goStep(pg, 0);
    const pick = pg.q("select[data-test=sched-reason-pick]");
    expect(pick, "the schedule reason is a dropdown").not.toBeNull();
    const opts = [...pick.options].map((o: any) => o.textContent);
    expect(opts[0]).toBe("Choose a reason");
    expect(opts.at(-1)).toBe("Other (write it)");
    expect(opts.length).toBeGreaterThanOrEqual(5);
    expect(pg.q("[data-test=sched-reason]").closest(".hidden"), "the typed box is hidden until Other is chosen").not.toBeNull();
    // change one place, choose nothing: the save is stopped and the dropdown is marked
    const place = pg.q("[data-test=place-start]"); place.value = "Community hall";
    await pg.click("[data-test=step1-save]");
    expect(pg.q(".msg.bad")?.textContent ?? "").toContain("A reason is needed");
    expect(pick.classList.contains("err")).toBe(true);
    // choose a usual reason: saved, and the log holds exactly those words
    const chosen = "The hall is not free at the old time";
    pick.value = chosen; pg.fire(pick, "change");
    await pg.click("[data-test=step1-save]");
    const log = JSON.stringify((await getLog(h, e.eid)).entries);
    expect(log).toContain(chosen);
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("schedule change with 'Other (write it)': the typed box opens and the typed words are stored", async () => {
    const { h, e, pg } = await openSetup(); await goStep(pg, 0);
    const pick = pg.q("select[data-test=sched-reason-pick]");
    pick.value = "__other"; pg.fire(pick, "change");
    const own = pg.q("[data-test=sched-reason]");
    expect(own.closest(".hidden"), "Other shows the typed box").toBeNull();
    pg.q("[data-test=place-start]").value = "Terrace garden";
    own.value = "Lift repair in the clubhouse";
    await pg.click("[data-test=step1-save]");
    expect(JSON.stringify((await getLog(h, e.eid)).entries)).toContain("Lift repair in the clubhouse");
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("flat change by hand: the reason is a dropdown and the chosen words reach the record", async () => {
    const { h, e, pg } = await openSetup(); await goStep(pg, 2);
    pg.q("[data-test=manual-flat]").open = true;
    const pick = pg.q("select[data-test=flat-reason-pick]");
    expect(pick, "the flat reason is a dropdown").not.toBeNull();
    pg.q("[data-test=flat-no]").value = "B-201";
    const chosen = "The flat was missing from the list";
    pick.value = chosen; pg.fire(pick, "change");
    await pg.click("[data-test=flat-go]");
    const written = JSON.stringify((await getLog(h, e.eid)).entries);
    expect(written).not.toContain(chosen); expect(written).toContain("reason kept privately"); // the words are kept encrypted, not published
    expect(pg.consoleErrors).toEqual([]); pg.done();
  });

  test("all four reason boxes are built as choices; no typed-only reason box is left", () => {
    const js = readFileSync(join(PUB, "assets", "desk-setup.js"), "utf8");
    for (const id of ["sched-reason", "rules-reason", "flat-reason", "roll-reason"]) {
      expect(js, id).toContain(`reasonPick("${id}"`);
      expect(js, id).not.toMatch(new RegExp(`h\\("input", \\{[^}]*"data-test": "${id}"`));
    }
    // every usual reason passes the longest old length check (5 letters) and the server's 300-letter limit
    const lists = [...js.matchAll(/^\s+(schedule|rules|flat|roll): \[(.*)\],$/gm)];
    expect(lists.length).toBe(4);
    for (const [, , body] of lists) for (const r of [...body!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!)) { expect(r.length).toBeGreaterThanOrEqual(5); expect(r.length).toBeLessThanOrEqual(300); expect(r).not.toMatch(/\b(I|my|we|our|us)\b/); }
  });
});
