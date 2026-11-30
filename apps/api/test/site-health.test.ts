// TR-1: the home page (site/) has a real 404, a /health JSON, and no broken local links.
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
    expect(v.releasedAt).toBe("");
  });
  test("lists the four products, each not live yet, no check claimed", () => {
    expect(h.products.map((p: { name: string }) => p.name)).toEqual([
      "Voter List Management", "Attendance Management", "Meeting Management", "Election Management"]);
    for (const p of h.products) expect(p.state).toBe("not live yet");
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

describe("every local link and asset in site/ resolves", () => {
  const pages = readdirSync(site).filter((f) => f.endsWith(".html"));
  const extra = new Set(["health", "version.json", "sitemap.xml", "robots.txt"]);
  for (const f of pages) {
    test(f, () => {
      const t = read(f);
      for (const m of t.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const u = (m[1] ?? "").split("#")[0]!.split("?")[0]!;
        if (!u || /^(https?:|tel:|mailto:|data:)/.test(u)) continue;
        expect(u.startsWith("/")).toBe(true);
        const name = u.slice(1);
        const ok = name === "" || extra.has(name) || existsSync(join(site, name)) || existsSync(join(site, name + ".html"));
        expect(ok ? u : `MISSING ${u}`).toBe(u);
      }
    });
  }
});
