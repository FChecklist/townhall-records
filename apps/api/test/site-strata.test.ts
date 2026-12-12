// The strata site, strata.townhall-records.com (website 0.7.0, step T4, wave 1 Australia and Singapore): home page plus /new-south-wales /victoria /queensland /singapore, made by scripts/make-strata.ts.
// Pins: (a) each page answers on the strata host (through the real middleware), names its own law and place and no other; (b) the not-legal-advice line, FAQPage JSON-LD equal to the
// visible FAQ, Organization and SoftwareApplication JSON-LD, correct language tag, one header Log in link to the console, payment sentence, no prices, only the legal facts that were checked;
// (c) the pages are not near-copies of each other (same measure and threshold as the five hoa state pages); (d) host routing: strata. served as before, rwa. served from site/rwa/ since 0.8.0 (see site-rwa.test.ts), apex/www/hoa/home unchanged;
// (e) sitemap, robots, llms.txt and the home site's country card. The general owner rules (not open yet, no address, 139 mark) are also pinned here for these pages, because
// mark139.test.ts and site-home.test.ts scan only site/*.html and site/hoa/*.html.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore: plain JavaScript (Pages Functions are .js)
import { HOA_OWN, STRATA_OWN, onRequest } from "../../../functions/_middleware.js";

const site = join(import.meta.dir, "..", "..", "..", "site");
const dir = join(site, "strata");
const strata = (f: string) => readFileSync(join(dir, f), "utf8");
const HOST = "https://strata.townhall-records.com";
const HOME = "https://home.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const LEGAL = "This page gives general information, not legal advice. Please check your by-laws and the law with your own lawyer.";
const PAY = "All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>';
const visible = (t: string) => t.replace(MARK, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&rarr;/g, "->").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const main = (t: string) => /<main id="main">([\s\S]*?)<\/main>/.exec(t)![1]!;
/** The page without the shared header and footer, whose menu legitimately links all four places. */
const core = (t: string) => t.replace(/<header class="top">[\s\S]*?<\/header>/, "").replace(/<footer[\s\S]*?<\/footer>/, "");

type Spec = { slug: string; name: string; lang: string; h1: string; law: string[]; /** strings that mark this place's law and must not appear on any other place page */ own: string[]; words: string[]; sections: number[] };
const PLACES: Spec[] = [
  { slug: "new-south-wales", name: "New South Wales", lang: "en-AU", h1: "NSW strata software for", law: ["Strata Schemes Management Act 2015"], own: ["Strata Schemes Management Act", "strata committee", "NSW"], words: ["owners corporation", "strata committee"], sections: [] },
  { slug: "victoria", name: "Victoria", lang: "en-AU", h1: "Victoria owners corporation software for", law: ["Owners Corporations Act 2006"], own: ["Owners Corporations Act"], words: ["owners corporation"], sections: [69, 72, 76, 77, 80, 81, 84, 87, 89, 100, 103, 147, 150] },
  { slug: "queensland", name: "Queensland", lang: "en-AU", h1: "Queensland body corporate software for", law: ["Body Corporate and Community Management Act 1997"], own: ["Body Corporate and Community Management", "body corporate", "community titles scheme"], words: ["body corporate", "committee"], sections: [21, 30, 31, 99, 100, 104, 107, 108, 109, 204, 205] },
  { slug: "singapore", name: "Singapore", lang: "en-SG", h1: "Singapore MCST software for", law: ["Building Maintenance and Strata Management Act 2004"], own: ["Building Maintenance and Strata Management", "MCST", "management corporation"], words: ["management corporation", "MCST", "council"], sections: [] },
];
const ALL = ["index", ...PLACES.map((p) => p.slug)];

/** Ask the real middleware for <host>/<path>; the asset layer serves site/<dir>/<key>.html, as Pages does. */
async function ask(host: string, path: string, method = "GET") {
  const seen = { assets: [] as string[], next: 0 };
  const env = { ASSETS: { fetch: async (req: Request) => { const p = new URL(req.url).pathname; seen.assets.push(p); const k = p.replace(/^\/strata\//, "").replace(/\/$/, ""); const f = join(dir, k === "" ? "index.html" : k.includes(".") ? k : k + ".html"); try { return new Response(readFileSync(f), { status: 200 }); } catch { return new Response("nope", { status: 404 }); } } } };
  const request = new Request(`https://${host}${path}`, { method });
  const res = (await onRequest({ request, env, next: async () => { seen.next++; return new Response("NEXT", { status: path.includes("nothing") ? 404 : 200 }); } })) as Response;
  return { res, seen };
}

describe("(a) the five strata pages answer on the strata host; each names its own law and place, and no other", () => {
  test("site/strata/ holds exactly the home page, the four places and the 404 page; no British Columbia page", () => {
    expect(readdirSync(dir).filter((f) => f.endsWith(".html")).sort()).toEqual(["404.html", "index.html", "new-south-wales.html", "queensland.html", "singapore.html", "victoria.html"]);
    expect(existsSync(join(dir, "british-columbia.html"))).toBe(false);
  });
  for (const s of ["", ...PLACES.map((p) => p.slug)]) {
    const slug = s || "index";
    test(`${slug}: 200 from the middleware on the strata host (clean address, with and without a trailing slash); .html goes to the clean address`, async () => {
      for (const p of s ? [`/${s}`, `/${s}/`] : ["/"]) {
        const { res, seen } = await ask("strata.townhall-records.com", p);
        expect(res.status, p).toBe(200);
        expect(seen.assets, p).toEqual([`/strata/${s}`]);
        expect(seen.next, p).toBe(0);
        const body = await res.text();
        expect(body).toContain(`<link rel="canonical" href="${HOST}/${s}">`);
        expect(body).toContain(`<meta property="og:url" content="${HOST}/${s}">`);
      }
      if (s) { const r = await ask("strata.townhall-records.com", `/${s}.html?x=1`); expect(r.res.status).toBe(308); expect(r.res.headers.get("Location")).toBe(`${HOST}/${s}?x=1`); }
    });
  }
  for (const s of PLACES) {
    const t = () => strata(s.slug + ".html");
    test(`${s.slug}: title and H1 use the words people search; the law, the place and the local words are named`, () => {
      const title = /<title>([^<]+)<\/title>/.exec(t())![1]!;
      expect(title.startsWith(s.h1)).toBe(true);
      expect(title.endsWith("| Townhall Records")).toBe(true);
      expect(t().split("<h1").length - 1).toBe(1);
      expect(visible(/<h1>([\s\S]*?)<\/h1>/.exec(t())![1]!).startsWith(s.h1)).toBe(true);
      const v = visible(main(t()));
      for (const w of s.law) expect(v, `${s.slug} names "${w}"`).toContain(w);
      for (const w of s.words) expect(v, `${s.slug} uses the word "${w}"`).toContain(w);
      expect(v).toContain(s.name);
    });
    test(`${s.slug}: no other place's name and none of another place's law words, anywhere in the page (the shared menu and footer, which link all four places, are left out)`, () => {
      const t = () => core(strata(s.slug + ".html"));
      for (const o of PLACES.filter((x) => x.slug !== s.slug)) {
        expect(t(), `${s.slug} names ${o.name}`).not.toContain(o.name);
        for (const w of o.law) expect(t(), `${s.slug} has ${o.slug}'s law "${w}"`).not.toContain(w);
        for (const w of o.own) if (!s.own.includes(w) && !s.words.includes(w)) expect(t(), `${s.slug} has ${o.slug}'s "${w}"`).not.toContain(w);
      }
      expect(t()).not.toContain("British Columbia");
    });
    test(`${s.slug}: sections for the law, software, voting and meetings, records and a FAQ of 3 to 5 questions`, () => {
      for (const id of ["law", "software", "voting", "records", "faq"]) expect(t(), id).toContain(`id="${id}"`);
      const q = [...t().matchAll(/<details class="card"><summary>/g)].length;
      expect(q).toBeGreaterThanOrEqual(3); expect(q).toBeLessThanOrEqual(5);
    });
    test(`${s.slug}: only checked legal facts: section numbers are limited to the ones read on 3 Dec 2026 (NSW and Singapore: none, the official sites could not be read)`, () => {
      const used = [...new Set([...visible(main(t())).matchAll(/\bsections? (\d+)(?:(?:,| and| to) (\d+))*/gi)].flatMap((m) => [...m[0].matchAll(/\d+/g)].map((x) => Number(x[0]))))];
      for (const n of used) expect(s.sections, `${s.slug} cites section ${n}`).toContain(n);
      if (s.sections.length === 0) expect(used).toEqual([]);
    });
  }
  test("the home page names all four places and their four laws, says British Columbia comes later with no page yet, and links the four pages", () => {
    const t = strata("index.html"), v = visible(main(t));
    for (const s of PLACES) { expect(t).toContain(`href="/${s.slug}"`); for (const l of s.law) expect(v).toContain(l.replace(/ \(.*$/, "")); }
    for (const w of ["Australia", "Singapore", "British Columbia", "owners corporation", "body corporate", "management corporation (MCST)"]) expect(v).toContain(w);
    expect(v).toMatch(/British Columbia is next\. It has no page yet/);
    expect(t.split("<h1").length - 1).toBe(1);
    expect(visible(/<h1>([\s\S]*?)<\/h1>/.exec(t)![1]!)).toMatch(/^Strata software for Australia and Singapore/);
  });
});

describe("(b) not-legal-advice line, structured data, language, one header Log in link, payment wording, no prices", () => {
  for (const slug of ALL) {
    const t = strata(slug + ".html"), v = visible(t), place = PLACES.find((p) => p.slug === slug);
    const ld = [...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    test(`${slug}: the gentle line is on the page, word for word (in the first screen, and beside the law on the place pages)`, () => {
      expect(v).toContain(LEGAL);
      expect(visible(/<section class="hero[\s\S]*?<\/section>/.exec(t)![0])).toContain(LEGAL);
      if (place) expect(v.split(LEGAL).length - 1).toBeGreaterThanOrEqual(2);
    });
    test(`${slug}: language tag ${place?.lang ?? "en-AU"}`, () => {
      expect(t).toContain(`<html lang="${place?.lang ?? "en-AU"}">`);
      if (place?.slug === "singapore") expect(t).not.toContain("en-AU"); else expect(t).not.toContain("en-SG");
    });
    test(`${slug}: Organization, SoftwareApplication (with areaServed) and FAQPage, all valid JSON`, () => {
      expect(ld.map((j) => j["@type"]).sort()).toEqual(["FAQPage", "Organization", "SoftwareApplication"]);
      for (const j of ld) expect(j["@context"]).toBe("https://schema.org");
      const app = ld.find((j) => j["@type"] === "SoftwareApplication");
      expect(app.url).toBe(`${HOST}/${slug === "index" ? "" : slug}`);
      expect(ld.find((j) => j["@type"] === "Organization").name).toBe("Townhall Records");
      if (place) expect(app.areaServed).toEqual({ "@type": place.slug === "singapore" ? "Country" : "State", name: place.name });
      else expect(app.areaServed).toEqual([{ "@type": "Country", name: "Australia" }, { "@type": "Country", name: "Singapore" }]);
    });
    test(`${slug}: the FAQPage questions and answers are exactly the visible FAQ`, () => {
      const shown = [...t.matchAll(/<details class="card"><summary>([\s\S]*?)<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)].map((m) => [visible(m[1]!), visible(m[2]!)]);
      const faq = ld.find((j) => j["@type"] === "FAQPage");
      const marked = faq.mainEntity.map((e: any) => { expect(e["@type"]).toBe("Question"); expect(e.acceptedAnswer["@type"]).toBe("Answer"); return [e.name, e.acceptedAnswer.text]; });
      expect(shown.length).toBeGreaterThanOrEqual(3);
      expect(marked).toEqual(shown);
    });
    test(`${slug}: the 139 mark is there once, first in the body, with the shared stylesheet`, () => {
      expect(t.split('class="mark139"').length - 1).toBe(1);
      expect(t.replace(/<body[^>]*>/, "<body>")).toContain("<body>" + MARK);
      expect(t).toContain("/site.css");
    });
    test(`${slug}: exactly one Log in link, in the header, to the console; payment sentence; not open yet; future tense; no "free"; no price; no "your" outside the gentle line`, () => {
      const header = /<header class="top">[\s\S]*?<\/header>/.exec(t)![0];
      expect(header).toContain(`<a class="btn ghost login" href="${CONSOLE}">Log in</a>`);
      expect(t.split(`href="${CONSOLE}"`).length - 1).toBe(1);
      expect(v).toContain(PAY);
      expect(v).toContain("Not open to the public yet.");
      expect(v).toMatch(/\bwill\b/);
      expect(v).not.toMatch(/\bfree\b/i);
      expect(t).not.toMatch(/[$€£¥₹]|\b(AUD|SGD|USD|INR|GST)\b|\bA\$|\bS\$/);
      expect(v.split(LEGAL).join("")).not.toMatch(/\byour\b/i);
      expect(v).not.toMatch(/\b(guarantee[sd]?|compliant with|certified|trusted by|testimonial|sign[- ]?up now|buy now)\b/i);
      expect(v).toContain("Website version 0.8.1");
      expect(v).toContain("Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India.");
    });
    test(`${slug}: static and self-contained; absolute links go only to the strata, home and console addresses; the home site's pages are linked by full address`, () => {
      for (const m of t.matchAll(/<script\b([^>]*)>/g)) expect(m[1]).toMatch(/src="\/(theme|site)\.js\?v=\d+"|type="application\/ld\+json"/);
      expect(t).not.toMatch(/<style\b|\sstyle=|\son[a-z]+=|<(iframe|form|input|textarea|select|object|embed)\b/);
      for (const m of t.matchAll(/\b(?:href|src|action)="([^"]*)"/g)) {
        const u = m[1]!;
        if (/^https?:/.test(u)) expect(u === CONSOLE || new URL(u).host === "strata.townhall-records.com" || new URL(u).host === "home.townhall-records.com", u).toBe(true);
        else expect(u).toMatch(/^(\/(?!\/)|#|tel:|mailto:)/);
      }
      // a relative link must be a file this host serves, or a shared file
      for (const m of t.matchAll(/\bhref="(\/[^"#?]*)"/g)) { const k = m[1]!.replace(/^\/+/, ""); expect(STRATA_OWN.includes(k) || existsSync(join(site, k)), m[1]).toBe(true); }
      expect(t.replace(MARK, "")).not.toMatch(/[ऀ-ॿ]/);
    });
  }
  test("the FAQ checker is not blind: a changed answer in the JSON-LD would differ from the visible text", () => {
    const t = strata("victoria.html");
    const marked = JSON.parse([...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => m[1]!).find((x) => x.includes("FAQPage"))!).mainEntity[1].acceptedAnswer.text as string;
    const shown = visible([...t.matchAll(/<details class="card"><summary>[\s\S]*?<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)][1]![1]!);
    expect(marked).toBe(shown);
    expect(marked.replace("14 days", "28 days")).not.toBe(shown);
  });
  test("the 404 page is noindex, has the mark, one Log in link and the 0.8.0 footer", () => {
    const t = strata("404.html");
    expect(t).toContain('name="robots" content="noindex"'); expect(t).not.toContain("canonical");
    expect(t.split('class="mark139"').length - 1).toBe(1);
    expect(t.split(`href="${CONSOLE}"`).length - 1).toBe(1);
    expect(visible(t)).toContain("Website version 0.8.1");
  });
});

/** Word 4-gram Jaccard similarity of the visible text of <main> (the same measure as the hoa state pages). */
const grams = (html: string, n = 4) => {
  const w = visible(main(html)).toLowerCase().replace(/[^a-z0-9$ ]/g, " ").split(/\s+/).filter(Boolean);
  const o = new Set<string>(); for (let i = 0; i + n <= w.length; i++) o.add(w.slice(i, i + n).join(" ")); return o;
};
const similarity = (a: string, b: string) => { const x = grams(a), y = grams(b); let i = 0; for (const g of x) if (y.has(g)) i++; return i / (x.size + y.size - i); };
// The same threshold as the hoa state pages (site-hoa-states.test.ts): 0.30. A page copied from another with the place name swapped scores far above it (above 0.5).
const THRESHOLD = 0.3;

describe("(c) the pages are not near-copies of each other", () => {
  test("every pair of the five strata pages is below the threshold (word 4-grams, Jaccard)", () => {
    let seen = 0;
    for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < ALL.length; j++) {
      const s = similarity(strata(ALL[i] + ".html"), strata(ALL[j] + ".html")); seen++;
      expect(s, `${ALL[i]} vs ${ALL[j]}`).toBeLessThan(THRESHOLD);
    }
    expect(seen).toBe(10);
  });
  test("the measure is not blind: a copy of the Victoria page with the place name swapped scores far above the threshold against its source", () => {
    const vic = strata("victoria.html"), copy = vic.replace(/Victoria/g, "Queensland");
    expect(similarity(vic, copy)).toBeGreaterThan(0.5);
    expect(similarity(copy, strata("queensland.html"))).toBeLessThan(THRESHOLD);
    expect(similarity(vic, vic)).toBe(1);
  });
});

describe("(d) host routing: strata. is served as before; rwa. is served from site/rwa/ since 0.8.0 (see site-rwa.test.ts); apex, www, hoa. and home. are unchanged", () => {
  test("strata. serves its own files with the security headers; llms.txt is text/plain; robots.txt and sitemap.xml are the strata ones", async () => {
    const { res } = await ask("strata.townhall-records.com", "/");
    for (const [k, v] of Object.entries({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" })) expect(res.headers.get(k)).toBe(v);
    expect((await ask("strata.townhall-records.com", "/llms.txt")).res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    for (const f of ["robots.txt", "sitemap.xml", "llms.txt"]) { const r = await ask("strata.townhall-records.com", "/" + f); expect(r.res.status).toBe(200); expect(r.seen.assets).toEqual(["/strata/" + f]); }
  });
  test("shared files (css, js, logos, /health, /version.json) are passed straight through on strata.; pages of the home site are not served here", async () => {
    for (const p of ["/site.css", "/theme.js", "/logo-mark.svg", "/health", "/version.json"]) { const { res, seen } = await ask("strata.townhall-records.com", p); expect(res.status, p).toBe(200); expect(seen.next, p).toBe(1); expect(seen.assets, p).toEqual([]); }
    for (const p of ["/pricing", "/contact", "/privacy", "/terms"]) expect(STRATA_OWN as string[]).not.toContain(p.slice(1));
  });
  test("an unknown strata address gets the strata 404 page, status 404, noindex; a POST is passed on", async () => {
    const { res, seen } = await ask("strata.townhall-records.com", "/nothing-here");
    expect(res.status).toBe(404); expect(seen.assets).toEqual(["/strata/404"]); expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const p = await ask("strata.townhall-records.com", "/victoria", "POST"); expect(p.seen.next).toBe(1); expect(p.seen.assets).toEqual([]);
  });
  test("a redirect from the asset layer never shows the /strata folder", async () => {
    const env = { ASSETS: { fetch: async () => new Response(null, { status: 308, headers: { Location: "/strata/victoria" } }) } };
    const res = (await onRequest({ request: new Request("https://strata.townhall-records.com/victoria"), env, next: async () => new Response("NEXT") })) as Response;
    expect(res.status).toBe(308); expect(res.headers.get("Location")).toBe("/victoria");
  });
  test("rwa. no longer answers 404 'not live yet' (served from site/rwa/ since 0.8.0), and strata. never serves the rwa pages", async () => {
    const { res, seen } = await ask("rwa.townhall-records.com", "/");
    expect(seen.assets).toEqual(["/rwa/"]); expect(seen.next).toBe(0); expect(await res.text()).not.toContain("not live yet"); // (this stand-in asset layer only knows the strata folder; site-rwa.test.ts serves the real rwa files)
    const s2 = await ask("strata.townhall-records.com", "/maharashtra"); expect(s2.seen.assets).toEqual([]); expect(s2.seen.next).toBe(1);
  });
  test("apex and www still 301 to home. with path and query, also for the strata page names", async () => {
    for (const h of ["townhall-records.com", "www.townhall-records.com"]) {
      const { res } = await ask(h, "/victoria?a=1"); expect(res.status).toBe(301); expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/victoria?a=1");
    }
  });
  test("hoa. still serves site/hoa/ (not site/strata/), and its list does not name the strata pages", async () => {
    const a = await ask("hoa.townhall-records.com", "/pricing"); expect(a.seen.assets).toEqual(["/hoa/pricing"]);
    const b = await ask("hoa.townhall-records.com", "/victoria"); expect(b.seen.assets).toEqual([]); expect(b.seen.next).toBe(1);
    for (const k of STRATA_OWN as string[]) if (!["", "robots.txt", "sitemap.xml", "llms.txt"].includes(k)) expect(HOA_OWN as string[]).not.toContain(k);
  });
  test("home. and a preview host go to the static site untouched", async () => {
    for (const h of ["home.townhall-records.com", "townhall-site.pages.dev"]) { const { res, seen } = await ask(h, "/victoria"); expect(res.status).toBe(200); expect(seen.next).toBe(1); expect(seen.assets).toEqual([]); }
  });
  test("every address the strata host serves exists in site/strata/, and the 404 page exists", () => {
    for (const k of STRATA_OWN as string[]) expect(existsSync(join(dir, k === "" ? "index.html" : k.includes(".") ? k : k + ".html")), k).toBe(true);
    expect(existsSync(join(dir, "404.html"))).toBe(true);
    expect((STRATA_OWN as string[]).length).toBe(8);
  });
  test("_headers has the strata llms.txt content type and the strata 404 noindex entries", () => {
    const h = readFileSync(join(site, "_headers"), "utf8");
    expect(h).toMatch(/\/strata\/llms\.txt\n\s+Content-Type: text\/plain; charset=utf-8/);
    expect(h).toMatch(/\/strata\/404\.html\n\s+X-Robots-Tag: noindex/);
  });
});

describe("(e) sitemap.xml, robots.txt and llms.txt list the pages; the home site's country card", () => {
  test("sitemap.xml has the home page and the four pages, each once, all on the strata host", () => {
    const locs = [...strata("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    expect(locs).toEqual([`${HOST}/`, ...PLACES.map((p) => `${HOST}/${p.slug}`)]);
    for (const l of locs) expect(new URL(l).host).toBe("strata.townhall-records.com");
  });
  test("robots.txt allows crawling and names the strata sitemap", () => {
    const r = strata("robots.txt");
    expect(r).toContain("User-agent: *"); expect(r).toContain("Allow: /"); expect(r).not.toMatch(/Disallow:\s*\//);
    expect(r).toContain(`Sitemap: ${HOST}/sitemap.xml`);
  });
  test("llms.txt links the home page and each place page with the law it names; says not open yet and not legal advice; no prices", () => {
    const l = strata("llms.txt");
    expect(l).toContain(`[Home](${HOST}/)`);
    for (const p of PLACES) { expect(l, p.slug).toContain(`[${p.name}](${HOST}/${p.slug})`); for (const w of p.law) expect(l, p.slug).toContain(w); }
    expect(l).toContain("not open to the public yet"); expect(l).toContain("general information, not legal advice");
    expect(l).toContain(PAY);
    expect(l).not.toMatch(/\byour\b|[$€£₹]|\bfree\b/i);
    expect(l).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
  });
  test("every link in llms.txt resolves: a strata page, or a home-site page that exists", () => {
    for (const u of strata("llms.txt").matchAll(/https:\/\/[^\s)]+/g)) {
      const url = new URL(u[0]); const k = url.pathname.replace(/^\/+/, "");
      if (url.host === "strata.townhall-records.com") expect((STRATA_OWN as string[]).includes(k), u[0]).toBe(true);
      else { expect(url.host, u[0]).toBe("home.townhall-records.com"); expect(k === "" || k === "health" || existsSync(join(site, k)) || existsSync(join(site, k + ".html")), u[0]).toBe(true); }
    }
  });
  test("the home site's country card for strata links to the strata host and has no 'Not open yet' tag; so has the India card since 0.8.0; hoa. keeps it", () => {
    const t = readFileSync(join(site, "index.html"), "utf8");
    const section = /<section class="s alt" id="markets">[\s\S]*?<\/section>/.exec(t)![0];
    const cards = section.split('<article class="card mcard">').slice(1);
    expect(cards.length).toBe(3);
    const c = cards.find((x) => x.includes('href="https://strata.townhall-records.com/"'))!;
    expect(c).toContain("Australia, Singapore and British Columbia"); expect(c).not.toContain("Not open yet");
    expect(cards.find((x) => x.includes('href="https://rwa.townhall-records.com/"'))!).not.toContain("Not open yet");
    expect(cards.filter((x) => x.includes("Not open yet")).length).toBe(1); // only hoa.
  });
  test("the strata pages are in the version notes and the footer of every strata page agrees with version.json", () => {
    const v = JSON.parse(readFileSync(join(site, "version.json"), "utf8"));
    expect(v.version).toBe("0.8.1");
    // The 0.7.0 history moved from the version notes to the changelog; the changelog keeps it.
    expect(readFileSync(join(import.meta.dir, "../../../CHANGELOG.md"), "utf8")).toContain("## 0.7.0 - release date: 2026-12-03 (not deployed)");
    for (const s of [...ALL, "404"]) expect(visible(strata(s + ".html"))).toContain(`Website version ${v.version}`);
  });
});
