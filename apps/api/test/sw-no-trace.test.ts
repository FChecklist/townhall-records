// Privacy audit of 31 Dec 2026 (PR 72): the service worker must never save what /cdn-cgi/ answers (it holds the visitor's internet address).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const code = readFileSync(join(import.meta.dir, "../public/sw.js"), "utf8");
function worker() {
  const on: Record<string, (e: any) => void> = {}, deleted: string[] = [];
  const caches = { keys: async () => ["townhall-shell-v1"], delete: async (k: string) => { deleted.push(k); return true; }, open: async () => ({ addAll: async () => {}, put: async () => {} }), match: async () => undefined };
  const self = { addEventListener: (n: string, f: (e: any) => void) => { on[n] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  new Function("self", "caches", "location", "fetch", code)(self, caches, { origin: "https://t.example" }, async () => new Response("ok"));
  return { on, deleted };
}
const taken = (on: any, path: string) => { let hit = false; on.fetch({ request: { method: "GET", url: "https://t.example" + path }, respondWith: () => { hit = true; } }); return hit; };

test("/cdn-cgi/ is left to the network and never saved", () => {
  const { on } = worker();
  expect(taken(on, "/cdn-cgi/trace")).toBe(false);
  expect(taken(on, "/start/")).toBe(true);
});

test("the old saved copy is removed when the new worker takes over", async () => {
  const { on, deleted } = worker();
  let done: Promise<unknown> = Promise.resolve();
  on.activate!({ waitUntil: (p: Promise<unknown>) => { done = p; } });
  await done;
  expect(deleted).toContain("townhall-shell-v1");
});
