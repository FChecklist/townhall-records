// Project: TOWNHALL (Townhall Records app)
// Version: 0.3.4 (change id CHG-TOWNHALL-20261211-001)
// Date: 11 Dec 2026
// Purpose: every app page under apps/api/public must link to /terms/ (owner step 65).
// A page gets the link in one of two ways: the link is written in the page's own HTML,
// or the page runs the shared frame() from core.js, which adds the footer with the Terms link.
// This guard fails if a new page is added without either.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const pub = join(import.meta.dir, "..", "public");
// Same page list as mark139.test.ts: the root page, the 404 page and every folder with an index.html.
const pages = [join(pub, "index.html"), join(pub, "404.html"),
  ...readdirSync(pub, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(pub, d.name, "index.html"))).map((d) => join(pub, d.name, "index.html"))];
const TERMS_LINK = 'href="/terms/"';

/** Returns the module script a page loads, or null when the page has none. */
function pageScript(html: string): string | null {
  const m = /<script type="module" src="([^"]+)"/.exec(html);
  return m ? join(pub, m[1]!) : null;
}

describe("every app page links to /terms/", () => {
  test("page list is not empty", () => expect(pages.length).toBeGreaterThanOrEqual(15));

  for (const p of pages) {
    test(`${p.slice(pub.length)} links to /terms/`, () => {
      const html = readFileSync(p, "utf8");
      if (html.includes(TERMS_LINK)) return; // the link is in the page's own markup
      // Otherwise the page must load a script that calls the shared frame(), which renders the Terms link.
      const script = pageScript(html);
      expect(script).not.toBeNull();
      const js = readFileSync(script!, "utf8");
      expect(js).toMatch(/\bframe\(/);
    });
  }

  test("the shared footer in core.js links to /terms/", () => {
    const core = readFileSync(join(pub, "assets", "core.js"), "utf8");
    expect(core).toContain('h("a", { href: "/terms/" }, t("Terms"))');
  });

  test("the two pages with no shared footer carry the link in their own markup", () => {
    for (const name of ["offline", "hall"]) {
      const html = readFileSync(join(pub, name, "index.html"), "utf8");
      expect(html).toContain('<a href="/terms/">Terms</a>');
    }
  });
});
