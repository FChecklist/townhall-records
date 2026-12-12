// TR-1: the home site (site/) and the frozen HOA site (site/hoa/) have a real 404, a /health JSON, and no broken local links.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const site = join(import.meta.dir, "..", "..", "..", "site");
const read = (f: string) => readFileSync(join(site, f), "utf8");
const root = join(site, "..");

describe("health.json", () => {
  const h = JSON.parse(read("health.json"));
  test("agrees with version.json and the changelog", () => {
    const v = JSON.parse(read("version.json"));
    expect(h.homePageVersion).toBe(v.version);
    expect(readFileSync(join(root, "CHANGELOG.md"), "utf8")).toContain(`## ${v.version}`);
    expect(readFileSync(join(root, "KNOWLEDGE-MAP.md"), "utf8")).toContain(`**${v.version}**`);
    expect(v.releasedAt).toMatch(/^(|\d{4}-\d{2}-\d{2})$/);
  });
  test("lists the four products, each not live yet, no check claimed", () => {
    expect(h.products.map((p: { name: string }) => p.name)).toEqual([
      "Voter List Management", "Attendance Management", "Meeting Management", "Election Management"]);
    // The two products whose hosts answer live (checked 12 Dec 2026) say so; the other two are not live yet.
    expect(h.products.map((p: { state: string }) => p.state)).toEqual([
      "host answers (console.townhall-records.com, a separate app); not open to the public yet",
      "host answers (attendance.townhall-records.com, a separate app); not open to the public yet",
      "not live yet",
      "not live yet",
    ]);
    expect(JSON.stringify(h)).not.toMatch(/\b(ok|healthy|up|passing|checked at)\b/i);
  });
});

describe("headers and redirects", () => {
  const headers = read("_headers");
  const block = (path: string) => headers.split(/\n\s*\n/).find((b) => b.startsWith(path + "\n")) ?? "";
  test("/health is rewritten to health.json with 200", () => {
    expect(read("_redirects").split("\n")).toContain("/health /health.json 200");
  });
  for (const path of ["/health", "/health.json"]) {
    test(`${path} is JSON and no-store`, () => {
      expect(block(path)).toContain("Content-Type: application/json");
      expect(block(path)).toContain("Cache-Control: no-store");
    });
  }
  test("404 page is noindex", () => expect(block("/404.html")).toContain("X-Robots-Tag: noindex"));
  test("no catch-all rewrite that would hide the 404", () => expect(read("_redirects")).not.toMatch(/^\/\*/m));
});

describe("404 page", () => {
  const t = read("404.html");
  test("links home, noindex, absolute assets", () => {
    expect(t).toContain('href="/"');
    expect(t).toContain('name="robots" content="noindex"');
    expect(t).not.toMatch(/(href|src)="(?!\/|#|https?:|tel:|mailto:)/);
  });
  test("no 'your' and no checkbox", () => {
    expect(t).not.toMatch(/\byour\b/i);
    expect(t).not.toContain('type="checkbox"');
  });
});

describe("every local link and asset in site/ and site/hoa/ resolves", () => {
  const pages = [...readdirSync(site).filter((f) => f.endsWith(".html")), ...readdirSync(join(site, "hoa")).filter((f) => f.endsWith(".html")).map((f) => "hoa/" + f)];
  const extra = new Set(["health", "version.json", "sitemap.xml", "robots.txt"]);
  for (const f of pages) {
    test(f, () => {
      const t = read(f);
      const dir = f.startsWith("hoa/") ? "hoa/" : "";
      for (const m of t.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const u = (m[1] ?? "").split("#")[0]!.split("?")[0]!;
        if (!u || /^(https?:|tel:|mailto:|data:)/.test(u)) continue;
        expect(u.startsWith("/")).toBe(true);
        const name = u.slice(1);
        const ok = name === "" || extra.has(name) || existsSync(join(site, name)) || existsSync(join(site, name + ".html")) || existsSync(join(site, dir + name)) || existsSync(join(site, dir + name + ".html"));
        expect(ok ? u : `MISSING ${u}`).toBe(u);
      }
    });
  }
});

for (const [dir, HOSTNAME] of [["", "home.townhall-records.com"], ["hoa/", "hoa.townhall-records.com"]] as const) describe(`${dir}llms.txt`, () => {
  const t = read(dir + "llms.txt");
  test("served as text/plain utf-8", () => {
    const b = read("_headers").split(/\n\s*\n/).find((x) => x.startsWith("/llms.txt\n")) ?? "";
    expect(b).toContain("Content-Type: text/plain; charset=utf-8");
  });
  test("every link is absolute on the real domain and resolves", () => {
    const urls = [...t.matchAll(/https:\/\/[^\s)]+/g)].map((m) => m[0]);
    expect(urls.length).toBeGreaterThan(0);
    const routes = new Set(["/health"]);
    const COUNTRY_SITES = ["https://hoa.townhall-records.com/", "https://strata.townhall-records.com/", "https://rwa.townhall-records.com/"]; // the home site links to each country site
    for (const u of urls) {
      if (dir === "" && COUNTRY_SITES.includes(u)) continue;
      const p = new URL(u).pathname;
      expect(new URL(u).host).toBe(HOSTNAME);
      const name = p.slice(1);
      const ok = p === "/" || routes.has(p) || existsSync(join(site, name)) || existsSync(join(site, dir + name)) || existsSync(join(site, dir + name + ".html"));
      expect(ok ? u : `MISSING ${u}`).toBe(u);
    }
  });
  test("says the products are not open yet, matches /health, no 'your', no checkbox", () => {
    expect(t).toContain("not open to the public yet");
    expect(read(dir + "index.html")).not.toContain("It works. <em>");
    expect(t).not.toMatch(/\byour\b/i);
    expect(t).not.toMatch(/\[[ x]\]/);
  });
  test("prices are the approved packs on llms.txt, the home page and the pricing page (DEC-P06-011, owner 'PRICING IS APPROVED')", () => {
    const home = read(dir + "index.html"), pricing = read(dir + "pricing.html");
    for (const s of ["$19", "$28", "$33.50", "$48.50", "$68"]) { expect(t).toContain(s); expect(pricing).toContain(s); }
    for (const s of ["$19", "$33.50", "$48.50", "$68"]) expect(home).toContain(s); // the home page shows the Voter List, the Meetings and Elections packs, and all four
    for (const s of ["$38", "$78", "$118", "$198", "$59", "$99"]) { expect(t).not.toContain(s); expect(home).not.toContain(s); expect(pricing).not.toContain(s); }
    expect(t.replace(/CC&Rs/g, "")).not.toContain("Rs "); // "CC&Rs" is the HOA word, not a rupee prefix
    for (const bad of ["₹", "INR", "rupee", "USD 5", "USD 15", "Outside India", "GST"]) expect(t).not.toContain(bad);
  });
  test("no link to the old host, and the sitemap and robots.txt use the new host", () => {
    expect(t).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
    for (const u of read(dir + "sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)) expect(new URL(u[1]!).host).toBe(HOSTNAME);
    expect(read(dir + "robots.txt")).toContain(`Sitemap: https://${HOSTNAME}/sitemap.xml`);
  });
});
