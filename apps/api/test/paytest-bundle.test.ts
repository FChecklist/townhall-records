// @ts-nocheck (runs plain JavaScript through the bundler)
// Project TOWNHALL, CHG-TOWNHALL-20261228-PAYTEST, 28 Dec 2026.
// Why: Cloudflare's bundler adds a helper called __name inside functions. /paytest/app.js is made from a function's own text,
// so the browser needs that helper too. The other tests call the source and cannot see this; this one bundles first.
import { expect, test } from "bun:test";
import { build } from "esbuild";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

test("the bundled /paytest/app.js runs in a page and its buttons work", async () => {
  const out = await build({ entryPoints: [fileURLToPath(new URL("../../../functions/paytest/[[path]].js", import.meta.url))], bundle: true, format: "esm", keepNames: true, write: false });
  const dir = mkdtempSync(join(tmpdir(), "paytest-"));
  let script;
  try {
    const file = join(dir, "bundle.mjs");
    writeFileSync(file, out.outputFiles[0].text);
    const { onRequest } = await import(pathToFileURL(file).href);
    script = await (await onRequest({ request: new Request("https://site.test/paytest/app.js"), env: { PAYTEST_ENABLED: "1" } })).text();
  } finally { rmSync(dir, { recursive: true, force: true }); }
  expect(script).toContain("__name("); // proves the bundler did to this script what it does at deploy time

  const els = {}, lines = [];
  const el = () => ({ value: "x", textContent: "", handlers: {}, addEventListener(t, f) { this.handlers[t] = f; }, append(x) { lines.push(x); } });
  const document = { getElementById: (id) => (els[id] ??= el()), createElement: el };
  const asked = [];
  const fetch = async (url) => { asked.push(url); return Response.json({ ok: true, ref: "r", steps: [{ n: 1, result: "FAIL", detail: "stand-in" }] }); };
  new Function("document", "fetch", "window", script)(document, fetch, {});
  for (const id of ["inr", "usd", "again"]) expect(typeof els[id].handlers.click).toBe("function");
  els.inr.handlers.click();
  await new Promise((r) => setTimeout(r, 20));
  expect(asked).toEqual(["/paytest/quote"]);
  expect(lines[0].textContent).toStartWith("FAIL ");
});
