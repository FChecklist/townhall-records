// Host routing for the one Cloudflare Pages project (functions/_middleware.js, website 0.5.0).
// townhall-records.com and www -> 301 to home. (same path and query); hoa. keeps serving its own 0.4.0 pages; strata. serves site/strata/ (0.7.0); rwa. serves site/rwa/ (0.8.0, see site-rwa.test.ts); the rest is the home site.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore: plain JavaScript (Pages Functions are .js)
import { HOA_OWN, NOT_LIVE_HOSTS, SECURITY_HEADERS, onRequest } from "../../../functions/_middleware.js";

const root = join(import.meta.dir, "..", "..", "..");
const site = join(root, "site");

type Seen = { assets: string[]; next: number };
/** Run the middleware as Pages would: ASSETS.fetch(req) serves a stand-in asset; next() serves the shared/home file. */
async function run(url: string, opts: { method?: string; assetStatus?: number; nextStatus?: number; assetHeaders?: Record<string, string> } = {}) {
  const seen: Seen = { assets: [], next: 0 };
  const env = {
    ASSETS: { fetch: async (req: Request) => { seen.assets.push(new URL(req.url).pathname); return new Response("ASSET " + new URL(req.url).pathname, { status: opts.assetStatus ?? 200, headers: opts.assetHeaders ?? {} }); } },
  };
  const request = new Request(url, { method: opts.method ?? "GET" });
  const res: Response = await onRequest({ request, env, next: async () => { seen.next++; return new Response("NEXT", { status: opts.nextStatus ?? 200 }); } });
  return { res, seen };
}

describe("townhall-records.com and www: permanent 301 to home., same path and query", () => {
  for (const host of ["townhall-records.com", "www.townhall-records.com"]) {
    test(`${host}: / goes to https://home.townhall-records.com/`, async () => {
      const { res, seen } = await run(`https://${host}/`);
      expect(res.status).toBe(301);
      expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/");
      expect(seen.next).toBe(0); expect(seen.assets).toEqual([]);
    });
    test(`${host}: path and query are kept`, async () => {
      const { res } = await run(`https://${host}/pricing?utm=a&x=1`);
      expect(res.status).toBe(301);
      expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/pricing?utm=a&x=1");
    });
    test(`${host}: plain http and an upper-case host also go to https home.`, async () => {
      for (const u of [`http://${host}/voter-list`, `https://${host.toUpperCase()}/voter-list`]) {
        const { res } = await run(u);
        expect(res.status).toBe(301);
        expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/voter-list");
      }
    });
  }
  test("a POST or any file under these hosts is redirected too (no exceptions)", async () => {
    const { res } = await run("https://www.townhall-records.com/health", { method: "POST" });
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/health");
  });
});

describe("hoa.townhall-records.com is left alone: its own pages, no redirect", () => {
  const hoa = (p: string) => `https://hoa.townhall-records.com${p}`;
  test("the home page and clean page addresses come from site/hoa/ with status 200 and no redirect", async () => {
    for (const [p, asset] of [["/", "/hoa/"], ["/pricing", "/hoa/pricing"], ["/voter-list", "/hoa/voter-list"], ["/for-hoa-boards", "/hoa/for-hoa-boards"], ["/robots.txt", "/hoa/robots.txt"], ["/sitemap.xml", "/hoa/sitemap.xml"], ["/llms.txt", "/hoa/llms.txt"], ["/pricing/", "/hoa/pricing"]] as const) {
      const { res, seen } = await run(hoa(p));
      expect(res.status, p).toBe(200);
      expect(res.headers.get("Location"), p).toBeNull();
      expect(seen.assets, p).toEqual([asset]);
      expect(seen.next, p).toBe(0);
    }
  });
  test("shared files (css, js, logos, /health, /version.json) are passed straight through", async () => {
    for (const p of ["/site.css", "/theme.js", "/logo-mark.svg", "/health", "/version.json"]) {
      const { res, seen } = await run(hoa(p));
      expect(res.status, p).toBe(200);
      expect(seen.next, p).toBe(1); expect(seen.assets, p).toEqual([]);
    }
  });
  test("an address ending .html goes to the clean address with 308 (as on the home site), never a 301 to home.", async () => {
    const { res } = await run(hoa("/pricing.html?x=1"));
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe("https://hoa.townhall-records.com/pricing?x=1");
  });
  test("the /hoa folder name is never shown: a redirect from the asset layer is rewritten", async () => {
    const { res } = await run(hoa("/pricing"), { assetStatus: 308, assetHeaders: { Location: "/hoa/privacy" } });
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe("/privacy");
  });
  test("an unknown address gets the HOA 404 page with status 404 and noindex", async () => {
    const { res, seen } = await run(hoa("/nothing-here"), { nextStatus: 404 });
    expect(res.status).toBe(404);
    expect(seen.assets).toEqual(["/hoa/404"]);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });
  test("the security headers are on every page served from site/hoa/, and llms.txt is text/plain", async () => {
    const { res } = await run(hoa("/"));
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(k)).toBe(v as string);
    const l = await run(hoa("/llms.txt"));
    expect(l.res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  });
  test("a POST is not rewritten (passed on)", async () => {
    const { seen } = await run(hoa("/pricing"), { method: "POST" });
    expect(seen.next).toBe(1); expect(seen.assets).toEqual([]);
  });
});

describe("home. and every other host get the home site (strata. and rwa. are served from their own folders, see site-strata.test.ts and site-rwa.test.ts; no host answers 'not live yet' any more)", () => {
  for (const h of ["home.townhall-records.com", "townhall-site.pages.dev", "abc123.townhall-site.pages.dev"]) {
    test(`${h}: passed straight to the static site, no redirect`, async () => {
      const { res, seen } = await run(`https://${h}/pricing`);
      expect(res.status).toBe(200); expect(res.headers.get("Location")).toBeNull();
      expect(seen.next).toBe(1); expect(seen.assets).toEqual([]);
    });
  }
  test("rwa.: served from site/rwa/ since 0.8.0 (200, the rwa asset, no 'not live yet'); no host answers 'not live yet' any more", async () => {
    const { res, seen } = await run("https://rwa.townhall-records.com/");
    expect(res.status).toBe(200); expect(res.headers.get("Location")).toBeNull();
    expect(seen.next).toBe(0); expect(seen.assets).toEqual(["/rwa/"]);
    expect(await res.text()).not.toContain("not live yet");
    expect(NOT_LIVE_HOSTS as string[]).toEqual([]);
  });
});

describe("the middleware agrees with the files", () => {
  test("every address the hoa host serves from site/hoa/ exists there", () => {
    for (const k of HOA_OWN as string[]) {
      const f = k === "" ? "index.html" : k.includes(".") ? k : k + ".html";
      expect(existsSync(join(site, "hoa", f)), f).toBe(true);
    }
    expect(existsSync(join(site, "hoa", "404.html"))).toBe(true); // used for the hoa 404
  });
  test("every page in site/hoa/ except 404 is reachable on the hoa host", () => {
    for (const f of ["index", "voter-list", "attendance", "meetings", "elections", "how-it-works", "for-hoa-boards", "pricing", "contact", "privacy", "terms", "california", "florida", "texas", "arizona", "colorado"]) expect(HOA_OWN as string[]).toContain(f === "index" ? "" : f);
  });
  test("the fallback security headers equal the global block of site/_headers", () => {
    const block = readFileSync(join(site, "_headers"), "utf8").split(/\n\s*\n/)[0]!;
    const parsed = Object.fromEntries(block.split("\n").slice(1).map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
    expect(parsed).toEqual(SECURITY_HEADERS);
  });
  test("the function file sits in functions/ at the repository root, next to site/ (deploy from the root)", () => {
    expect(existsSync(join(root, "functions", "_middleware.js"))).toBe(true);
    expect(existsSync(join(site, "functions"))).toBe(false); // would be published as static files
  });
});
