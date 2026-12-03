// The five state pages on hoa.townhall-records.com (website 0.6.0, step T3; version line follows the current release, wave 1 USA): /california /florida /texas /arizona /colorado.
// Pins: (a) each page answers on the hoa host (through the real middleware) and names its own law and state, and no other state's law or name;
// (b) the not-legal-advice line, FAQPage JSON-LD equal to the visible FAQ, Organization and SoftwareApplication JSON-LD, one header Log in link to the console, the payment sentence;
// (c) the pages are not near-copies of each other (word 4-gram similarity, threshold justified below); (d) the sitemap, llms.txt and the hoa home page list all five.
// The general owner rules (US dollars only, not open yet, no address, 139 mark, no inline script, and so on) are pinned for these pages in site-hoa.test.ts, mark139.test.ts and no-address.test.ts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore: plain JavaScript (Pages Functions are .js)
import { onRequest } from "../../../functions/_middleware.js";

const site = join(import.meta.dir, "..", "..", "..", "site");
const hoa = (f: string) => readFileSync(join(site, "hoa", f), "utf8");
const HOST = "https://hoa.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const LEGAL = "This page gives general information, not legal advice. Please check your governing documents and the law with your own lawyer.";
const PAY = "All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>';
const visible = (t: string) => t.replace(MARK, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&rarr;/g, "->").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

type Spec = { slug: string; name: string; law: string[]; /** strings that mark this state's law and must not appear on any other state page */ own: string[] };
const STATES: Spec[] = [
  { slug: "california", name: "California", law: ["Davis-Stirling Common Interest Development Act", "Civil Code", "section 4000"], own: ["Davis-Stirling", "Civil Code"] },
  { slug: "florida", name: "Florida", law: ["Chapter 720", "Florida Statutes"], own: ["Chapter 720", "Florida Statutes", "Homeowners' Association Act"] },
  { slug: "texas", name: "Texas", law: ["Property Code", "Chapter 209", "Texas Residential Property Owners Protection Act"], own: ["Property Code", "Chapter 209", "Residential Property Owners Protection Act", "dedicatory instrument"] },
  { slug: "arizona", name: "Arizona", law: ["A.R.S.", "Title 33", "Chapter 16", "Planned Communities"], own: ["A.R.S.", "Arizona Revised Statutes", "Title 33", "Planned Communities"] },
  { slug: "colorado", name: "Colorado", law: ["Colorado Common Interest Ownership Act", "38-33.3"], own: ["Common Interest Ownership Act", "38-33.3", "C.R.S.", "Colorado Revised Statutes"] },
];
const main = (t: string) => /<main id="main">([\s\S]*?)<\/main>/.exec(t)![1]!;

/** Ask the real middleware for https://hoa.townhall-records.com/<path>; the asset layer serves site/hoa/<key>.html, as Pages does. */
async function ask(path: string) {
  const env = { ASSETS: { fetch: async (req: Request) => { const k = new URL(req.url).pathname.replace(/^\/hoa\//, ""); try { return new Response(hoa((k === "" ? "index" : k) + ".html"), { status: 200 }); } catch { return new Response("nope", { status: 404 }); } } } };
  const request = new Request(HOST + path);
  return (await onRequest({ request, env, next: async () => new Response("NEXT", { status: 404 }) })) as Response;
}

describe("(a) each state page answers on the hoa host, names its own law and state, and no other state's law", () => {
  for (const s of STATES) {
    test(`${s.slug}: 200 from the middleware on /${s.slug} and /${s.slug}/ ; .html goes to the clean address`, async () => {
      for (const p of [`/${s.slug}`, `/${s.slug}/`]) {
        const res = await ask(p);
        expect(res.status, p).toBe(200);
        const body = await res.text();
        expect(body).toContain(`<link rel="canonical" href="${HOST}/${s.slug}">`);
        expect(body).toContain(`<meta property="og:url" content="${HOST}/${s.slug}">`);
      }
      const r = await ask(`/${s.slug}.html`);
      expect(r.status).toBe(308);
      expect(r.headers.get("Location")).toBe(`${HOST}/${s.slug}`);
    });
    test(`${s.slug}: title and H1 carry the state and "HOA software"; the law and the state are named`, () => {
      const t = hoa(s.slug + ".html"), v = visible(main(t));
      const title = /<title>([^<]+)<\/title>/.exec(t)![1]!;
      expect(title.startsWith(`${s.name} HOA software for `)).toBe(true);
      expect(t.split("<h1").length - 1).toBe(1);
      expect(visible(/<h1>([\s\S]*?)<\/h1>/.exec(t)![1]!)).toMatch(new RegExp(`^${s.name} HOA software for .+`));
      for (const w of s.law) expect(v, `${s.slug} names "${w}"`).toContain(w);
      expect(v).toContain(s.name);
    });
    test(`${s.slug}: no other state's name and none of another state's law words, anywhere in the file`, () => {
      const t = hoa(s.slug + ".html");
      for (const other of STATES.filter((o) => o.slug !== s.slug)) {
        expect(t, `${s.slug} names ${other.name}`).not.toContain(other.name);
        for (const w of other.own) expect(t, `${s.slug} has ${other.slug}'s "${w}"`).not.toContain(w);
      }
    });
    test(`${s.slug}: sections for software, voting and elections, records, meetings and a FAQ of 3 to 5 questions`, () => {
      const t = hoa(s.slug + ".html");
      for (const id of ["law", "software", "voting", "records", "meetings", "faq"]) expect(t, id).toContain(`id="${id}"`);
      const q = [...t.matchAll(/<details class="card"><summary>/g)].length;
      expect(q).toBeGreaterThanOrEqual(3); expect(q).toBeLessThanOrEqual(5);
    });
  }
});

describe("(b) not-legal-advice line, structured data, one header Log in link, payment wording", () => {
  for (const s of STATES) {
    const t = hoa(s.slug + ".html"), v = visible(t);
    const ld = [...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    test(`${s.slug}: the gentle line is on the page (in the first screen and beside the law)`, () => {
      expect(v).toContain(LEGAL);
      expect(v.split(LEGAL).length - 1).toBeGreaterThanOrEqual(2);
      expect(visible(/<section class="hero[\s\S]*?<\/section>/.exec(t)![0])).toContain(LEGAL);
    });
    test(`${s.slug}: Organization, SoftwareApplication (areaServed the state) and FAQPage, all valid JSON`, () => {
      expect(ld.map((j) => j["@type"]).sort()).toEqual(["FAQPage", "Organization", "SoftwareApplication"]);
      for (const j of ld) expect(j["@context"]).toBe("https://schema.org");
      const app = ld.find((j) => j["@type"] === "SoftwareApplication");
      expect(app.areaServed).toEqual({ "@type": "State", name: s.name });
      expect(app.url).toBe(`${HOST}/${s.slug}`);
      expect(ld.find((j) => j["@type"] === "Organization").name).toBe("Townhall Records");
    });
    test(`${s.slug}: the FAQPage questions and answers are exactly the visible FAQ`, () => {
      const shown = [...t.matchAll(/<details class="card"><summary>([\s\S]*?)<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)].map((m) => [visible(m[1]!), visible(m[2]!)]);
      const faq = ld.find((j) => j["@type"] === "FAQPage");
      const marked = faq.mainEntity.map((e: any) => { expect(e["@type"]).toBe("Question"); expect(e.acceptedAnswer["@type"]).toBe("Answer"); return [e.name, e.acceptedAnswer.text]; });
      expect(shown.length).toBeGreaterThanOrEqual(3);
      expect(marked).toEqual(shown);
    });
    test(`${s.slug}: the 139 mark is there once, first in the body, with the shared stylesheet (mark139.test.ts scans only site/*.html, so it is pinned here for the hoa folder)`, () => {
      expect(t.split('class="mark139"').length - 1).toBe(1);
      expect(t.replace(/<body[^>]*>/, "<body>")).toContain("<body>" + MARK);
      expect(t).toContain("/site.css");
    });
    test(`${s.slug}: exactly one Log in link, in the header, to the console; payment sentence; not open yet; no "free"`, () => {
      const header = /<header class="top">[\s\S]*?<\/header>/.exec(t)![0];
      expect(header).toContain(`<a class="btn ghost login" href="${CONSOLE}">Log in</a>`);
      expect(t.split(`href="${CONSOLE}"`).length - 1).toBe(1);
      expect(v).toContain(PAY);
      expect(v).toContain("Not open to the public yet.");
      expect(v).toMatch(/\bwill\b/);
      expect(v).not.toMatch(/\bfree\b/i);
      expect(v).toContain("Website version 0.8.0");
    });
  }
  test("the checker for the FAQ pairing is not blind: a changed answer in the JSON-LD would differ from the visible text", () => {
    const t = hoa("texas.html");
    const marked = JSON.parse([...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => m[1]!).find((x) => x.includes("FAQPage"))!).mainEntity[1].acceptedAnswer.text as string;
    const shown = visible([...t.matchAll(/<details class="card"><summary>[\s\S]*?<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)][1]![1]!);
    expect(marked).toBe(shown);
    expect(marked.replace("signed", "unsigned")).not.toBe(shown);
  });
});

/** Word 4-gram Jaccard similarity of the visible text of <main>: shared sentences score high, shared vocabulary alone scores low. */
const grams = (html: string, n = 4) => {
  const w = visible(main(html)).toLowerCase().replace(/[^a-z0-9$ ]/g, " ").split(/\s+/).filter(Boolean);
  const o = new Set<string>(); for (let i = 0; i + n <= w.length; i++) o.add(w.slice(i, i + n).join(" ")); return o;
};
const similarity = (a: string, b: string) => { const x = grams(a), y = grams(b); let i = 0; for (const g of x) if (y.has(g)) i++; return i / (x.size + y.size - i); };
// Why 0.30: on 3 Dec 2026 the ten pairs scored 0.10 to 0.13 (they share only the not-open line, the gentle line, the payment sentence and the section frame).
// A page copied from another with the state name swapped scores about 0.87 against its source. 0.30 leaves room for honest edits to grow the shared lines
// (more than twice today's highest score) and is far below anything that could be called a copy (above 0.5).
const THRESHOLD = 0.3;

describe("(c) the five pages are not near-copies of each other", () => {
  test("every pair of state pages is below the threshold (word 4-grams, Jaccard)", () => {
    let seen = 0;
    for (let i = 0; i < STATES.length; i++) for (let j = i + 1; j < STATES.length; j++) {
      const s = similarity(hoa(STATES[i]!.slug + ".html"), hoa(STATES[j]!.slug + ".html")); seen++;
      expect(s, `${STATES[i]!.slug} vs ${STATES[j]!.slug}`).toBeLessThan(THRESHOLD);
    }
    expect(seen).toBe(10);
  });
  test("the measure is not blind: a copy of the California page with the state name swapped scores far above the threshold against its source", () => {
    const ca = hoa("california.html"), copy = ca.replace(/California/g, "Florida");
    expect(similarity(ca, copy)).toBeGreaterThan(0.5);
    expect(similarity(copy, hoa("florida.html"))).toBeLessThan(THRESHOLD); // the real Florida page is not that copy
    expect(similarity(ca, ca)).toBe(1);
  });
});

describe("(d) the sitemap, llms.txt and the hoa home page list all five", () => {
  test("sitemap.xml has the five addresses, each once", () => {
    const locs = [...hoa("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const s of STATES) expect(locs.filter((l) => l === `${HOST}/${s.slug}`).length, s.slug).toBe(1);
  });
  test("llms.txt links each state page", () => {
    const l = hoa("llms.txt");
    for (const s of STATES) expect(l, s.slug).toContain(`[${s.name}](${HOST}/${s.slug})`);
  });
  test("the hoa home page has a Your state list with a link to each page", () => {
    const t = hoa("index.html");
    const sec = /<section class="s" id="your-state">[\s\S]*?<\/section>/.exec(t)?.[0] ?? "";
    expect(sec).toContain("Your state");
    for (const s of STATES) expect(sec, s.slug).toContain(`href="/${s.slug}"`);
  });
  test("the middleware serves all five (they are in its list)", async () => {
    for (const s of STATES) expect((await ask("/" + s.slug)).status).toBe(200);
    expect((await ask("/new-york")).status).toBe(404);
  });
});
