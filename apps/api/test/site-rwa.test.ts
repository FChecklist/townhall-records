// The India site, rwa.townhall-records.com (website 0.8.0, step T5, wave 1 India): home page plus /maharashtra /karnataka /delhi, made by scripts/make-rwa.ts.
// Pins: (a) each page answers on the rwa host (through the real middleware), names its own law(s) and place and no other state's; (b) the not-legal-advice line, FAQPage JSON-LD equal to the
// visible FAQ, Organization and SoftwareApplication JSON-LD, lang en-IN, one header Log in link to the console, the words RWA, AOA and society, payment sentence, no prices, only the legal facts that were checked;
// (c) the pages are not near-copies of each other (same measure and threshold as the hoa and strata pages); (d) host routing: rwa. served from site/rwa/, no host answers "not live yet",
// apex/www/hoa/strata/home unchanged; (e) sitemap, robots, llms.txt and the home site's India card. The general owner rules (not open yet, no address, 139 mark) are also pinned here for these pages,
// because mark139.test.ts and site-home.test.ts scan only site/*.html and site/hoa/*.html.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-ignore: plain JavaScript (Pages Functions are .js)
import { HOA_OWN, NOT_LIVE_HOSTS, RWA_OWN, STRATA_OWN, onRequest } from "../../../functions/_middleware.js";

const site = join(import.meta.dir, "..", "..", "..", "site");
const dir = join(site, "rwa");
const rwa = (f: string) => readFileSync(join(dir, f), "utf8");
const HOST = "https://rwa.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const LEGAL = "This page gives general information, not legal advice. Please check your bye-laws and the law with your own lawyer.";
const PAY = "All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>';
const visible = (t: string) => t.replace(MARK, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&rarr;/g, "->").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const main = (t: string) => /<main id="main">([\s\S]*?)<\/main>/.exec(t)![1]!;
/** The page without the shared header and footer, whose menu legitimately links all three states. */
const core = (t: string) => t.replace(/<header class="top">[\s\S]*?<\/header>/, "").replace(/<footer[\s\S]*?<\/footer>/, "");

type Spec = { slug: string; name: string; h1: string; law: string[]; /** strings that mark this state's law and must not appear on any other state page */ own: string[]; sections: number[] };
const PLACES: Spec[] = [
  { slug: "maharashtra", name: "Maharashtra", h1: "RWA and society software in Maharashtra for", law: ["Maharashtra Co-operative Societies Act, 1960", "Maharashtra Apartment Ownership Act, 1970"], own: ["Maharashtra Co-operative Societies Act", "Maharashtra Apartment Ownership Act", "managing committee"], sections: [1, 2, 3, 16, 27, 32, 73, 75] },
  { slug: "karnataka", name: "Karnataka", h1: "AOA and society software in Karnataka for", law: ["Karnataka Apartment (Ownership and Management) Act, 2026", "Karnataka Apartment Ownership Act, 1972", "Karnataka Societies Registration Act, 1960"], own: ["Karnataka Apartment", "Karnataka Societies Registration Act", "Karnataka Act 45"], sections: [1, 3, 11, 13, 16, 66] },
  { slug: "delhi", name: "Delhi", h1: "RWA and society software in Delhi for", law: ["Delhi Apartment Ownership Act, 1986", "Delhi Co-operative Societies Act, 2003", "Societies Registration Act, 1860"], own: ["Delhi Apartment Ownership Act", "Delhi Co-operative Societies Act", "Act, 1860", "group housing society"], sections: [4, 25, 31, 32, 35] },
];
const ALL = ["index", ...PLACES.map((p) => p.slug)];

/** Ask the real middleware for <host>/<path>; the asset layer serves site/<dir>/<key>.html, as Pages does. */
async function ask(host: string, path: string, method = "GET") {
  const seen = { assets: [] as string[], next: 0 };
  const env = { ASSETS: { fetch: async (req: Request) => { const p = new URL(req.url).pathname; seen.assets.push(p); const k = p.replace(/^\/rwa\//, "").replace(/\/$/, ""); const f = join(dir, k === "" ? "index.html" : k.includes(".") ? k : k + ".html"); try { return new Response(readFileSync(f), { status: 200 }); } catch { return new Response("nope", { status: 404 }); } } } };
  const request = new Request(`https://${host}${path}`, { method });
  const res = (await onRequest({ request, env, next: async () => { seen.next++; return new Response("NEXT", { status: path.includes("nothing") ? 404 : 200 }); } })) as Response;
  return { res, seen };
}

describe("(a) the four rwa pages answer on the rwa host; each names its own law(s) and place, and no other state's", () => {
  test("site/rwa/ holds exactly the home page, the three states and the 404 page", () => {
    expect(readdirSync(dir).filter((f) => f.endsWith(".html")).sort()).toEqual(["404.html", "delhi.html", "index.html", "karnataka.html", "maharashtra.html"]);
  });
  for (const s of ["", ...PLACES.map((p) => p.slug)]) {
    const slug = s || "index";
    test(`${slug}: 200 from the middleware on the rwa host (clean address, with and without a trailing slash); .html goes to the clean address`, async () => {
      for (const p of s ? [`/${s}`, `/${s}/`] : ["/"]) {
        const { res, seen } = await ask("rwa.townhall-records.com", p);
        expect(res.status, p).toBe(200);
        expect(seen.assets, p).toEqual([`/rwa/${s}`]);
        expect(seen.next, p).toBe(0);
        const body = await res.text();
        expect(body).toContain(`<link rel="canonical" href="${HOST}/${s}">`);
        expect(body).toContain(`<meta property="og:url" content="${HOST}/${s}">`);
        expect(body).not.toContain("not live yet");
      }
      if (s) { const r = await ask("rwa.townhall-records.com", `/${s}.html?x=1`); expect(r.res.status).toBe(308); expect(r.res.headers.get("Location")).toBe(`${HOST}/${s}?x=1`); }
    });
  }
  for (const s of PLACES) {
    const t = () => rwa(s.slug + ".html");
    test(`${s.slug}: title and H1 use the words people search (RWA, AOA, society); the laws and the state are named`, () => {
      const title = /<title>([^<]+)<\/title>/.exec(t())![1]!;
      expect(title.startsWith(s.h1)).toBe(true);
      expect(title).toContain("voting, AGMs and records");
      expect(title.endsWith("| Townhall Records")).toBe(true);
      expect(t().split("<h1").length - 1).toBe(1);
      expect(visible(/<h1>([\s\S]*?)<\/h1>/.exec(t())![1]!).startsWith(s.h1)).toBe(true);
      const v = visible(main(t()));
      for (const w of s.law) expect(v, `${s.slug} names "${w}"`).toContain(w);
      expect(v).toContain(s.name);
    });
    test(`${s.slug}: no other state's name and none of another state's law words, anywhere in the page (the shared menu and footer, which link all three states, are left out)`, () => {
      const c = core(t());
      for (const o of PLACES.filter((x) => x.slug !== s.slug)) {
        expect(c, `${s.slug} names ${o.name}`).not.toContain(o.name);
        for (const w of o.law) if (!s.law.includes(w)) expect(c, `${s.slug} has ${o.slug}'s law "${w}"`).not.toContain(w);
        for (const w of o.own) if (!s.own.includes(w) && !s.law.some((l) => l.includes(w))) expect(c, `${s.slug} has ${o.slug}'s "${w}"`).not.toContain(w);
      }
    });
    test(`${s.slug}: sections for the law, software, voting and meetings, records and a FAQ of 3 to 5 questions`, () => {
      for (const id of ["law", "software", "voting", "records", "faq"]) expect(t(), id).toContain(`id="${id}"`);
      const q = [...t().matchAll(/<details class="card"><summary>/g)].length;
      expect(q).toBeGreaterThanOrEqual(3); expect(q).toBeLessThanOrEqual(5);
    });
    test(`${s.slug}: only checked legal facts: section numbers are limited to the ones read on 3 Dec 2026 on an official source`, () => {
      const used = [...new Set([...visible(main(t())).matchAll(/\bsections? (\d+)(?:(?:,| and| to) (\d+))*/gi)].flatMap((m) => [...m[0].matchAll(/\d+/g)].map((x) => Number(x[0]))))];
      expect(used.length).toBeGreaterThan(0);
      for (const n of used) expect(s.sections, `${s.slug} cites section ${n}`).toContain(n);
    });
  }
  test("the home page names all three states and their laws, links the three pages, and has the H1 words", () => {
    const t = rwa("index.html"), v = visible(main(t));
    for (const s of PLACES) { expect(t).toContain(`href="/${s.slug}"`); expect(v).toContain(s.name); }
    for (const w of ["Maharashtra Co-operative Societies Act", "Maharashtra Apartment Ownership Act", "Karnataka Apartment (Ownership and Management) Act", "Delhi Co-operative Societies Act", "India"]) expect(v).toContain(w);
    expect(t.split("<h1").length - 1).toBe(1);
    expect(visible(/<h1>([\s\S]*?)<\/h1>/.exec(t)![1]!)).toMatch(/^RWA, AOA and housing society software in India/);
  });
});

describe("(b) not-legal-advice line, structured data, en-IN, one header Log in link, words, payment wording, no prices", () => {
  for (const slug of ALL) {
    const t = rwa(slug + ".html"), v = visible(t), place = PLACES.find((p) => p.slug === slug);
    const ld = [...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    test(`${slug}: the gentle line is on the page, word for word (in the first screen, and beside the law on the state pages)`, () => {
      expect(v).toContain(LEGAL);
      expect(visible(/<section class="hero[\s\S]*?<\/section>/.exec(t)![0])).toContain(LEGAL);
      if (place) expect(v.split(LEGAL).length - 1).toBeGreaterThanOrEqual(2);
    });
    test(`${slug}: language tag en-IN, and the words RWA, AOA and society are on the page`, () => {
      expect(t).toContain('<html lang="en-IN">');
      expect(t).not.toMatch(/en-(AU|SG|US|CA|GB)/);
      const m = visible(main(t));
      expect(m).toMatch(/\bRWAs?\b/); expect(m).toMatch(/\bAOAs?\b/); expect(m).toMatch(/\b(housing )?societ(y|ies)\b/i);
      expect(v).toMatch(/\bhousing societ(y|ies)\b/);
    });
    test(`${slug}: Organization, SoftwareApplication (with areaServed) and FAQPage, all valid JSON`, () => {
      expect(ld.map((j) => j["@type"]).sort()).toEqual(["FAQPage", "Organization", "SoftwareApplication"]);
      for (const j of ld) expect(j["@context"]).toBe("https://schema.org");
      const app = ld.find((j) => j["@type"] === "SoftwareApplication");
      expect(app.url).toBe(`${HOST}/${slug === "index" ? "" : slug}`);
      expect(ld.find((j) => j["@type"] === "Organization").name).toBe("Townhall Records");
      if (place) expect(app.areaServed).toEqual({ "@type": "State", name: place.name });
      else expect(app.areaServed).toEqual({ "@type": "Country", name: "India" });
    });
    test(`${slug}: the FAQPage questions and answers are exactly the visible FAQ`, () => {
      const shown = [...t.matchAll(/<details class="card"><summary>([\s\S]*?)<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)].map((m) => [visible(m[1]!), visible(m[2]!)]);
      const faq = ld.find((j) => j["@type"] === "FAQPage");
      const marked = faq.mainEntity.map((e: any) => { expect(e["@type"]).toBe("Question"); expect(e.acceptedAnswer["@type"]).toBe("Answer"); return [e.name, e.acceptedAnswer.text]; });
      expect(shown.length).toBeGreaterThanOrEqual(3); expect(shown.length).toBeLessThanOrEqual(5);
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
      // DEC-P06-012 (owner, 12 Dec 2026: "1 USD = 90 INR"): the only rupee figures allowed are the DEC-P06-009 figures.
      const DEC_RUPEES = ["Rs 1,710", "Rs 810", "Rs 2,520", "Rs 3,015", "Rs 6,030", "Rs 4,365", "Rs 8,730", "Rs 6,120", "Rs 12,240", "Rs 3,510", "Rs 6,210"];
      expect(t).not.toMatch(/[$€£¥₹]|\b(AUD|SGD|USD|INR|GST)\b/);
      const otherRupees = (t.match(/\bRs\.? ?[\d,]+/g) || []).filter((m) => !DEC_RUPEES.includes(m));
      expect(otherRupees).toEqual([]);
      expect(v.split(LEGAL).join("")).not.toMatch(/\byour\b/i);
      expect(v).not.toMatch(/\b(guarantee[sd]?|compliant with|certified|trusted by|testimonial|sign[- ]?up now|buy now)\b/i);
      expect(v).toContain("Website version 0.8.4");
      expect(v).toContain("Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India.");
    });
    test(`${slug}: static and self-contained; absolute links go only to the rwa, home and console addresses; the home site's pages are linked by full address`, () => {
      for (const m of t.matchAll(/<script\b([^>]*)>/g)) expect(m[1]).toMatch(/src="\/(theme|site)\.js\?v=\d+"|type="application\/ld\+json"/);
      expect(t).not.toMatch(/<style\b|\sstyle=|\son[a-z]+=|<(iframe|form|input|textarea|select|object|embed)\b/);
      for (const m of t.matchAll(/\b(?:href|src|action)="([^"]*)"/g)) {
        const u = m[1]!;
        if (/^https?:/.test(u)) expect(u === CONSOLE || new URL(u).host === "rwa.townhall-records.com" || new URL(u).host === "home.townhall-records.com", u).toBe(true);
        else expect(u).toMatch(/^(\/(?!\/)|#|tel:|mailto:)/);
      }
      for (const m of t.matchAll(/\bhref="(\/[^"#?]*)"/g)) { const k = m[1]!.replace(/^\/+/, ""); expect(RWA_OWN.includes(k) || existsSync(join(site, k)), m[1]).toBe(true); }
      expect(t.replace(MARK, "")).not.toMatch(/[ऀ-ॿ]/);
    });
  }
  test("the FAQ checker is not blind: a changed answer in the JSON-LD would differ from the visible text", () => {
    const t = rwa("maharashtra.html");
    const marked = JSON.parse([...t.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) => m[1]!).find((x) => x.includes("FAQPage"))!).mainEntity[1].acceptedAnswer.text as string;
    const shown = visible([...t.matchAll(/<details class="card"><summary>[\s\S]*?<\/summary><p class="muted">([\s\S]*?)<\/p><\/details>/g)][1]![1]!);
    expect(marked).toBe(shown);
    expect(marked.replace("not open to the public yet", "open")).not.toBe(shown);
  });
  test("the 404 page is noindex, has the mark, one Log in link and the 0.8.0 footer", () => {
    const t = rwa("404.html");
    expect(t).toContain('name="robots" content="noindex"'); expect(t).not.toContain("canonical");
    expect(t.split('class="mark139"').length - 1).toBe(1);
    expect(t.split(`href="${CONSOLE}"`).length - 1).toBe(1);
    expect(visible(t)).toContain("Website version 0.8.4");
  });
});

/** Word 4-gram Jaccard similarity of the visible text of <main> (the same measure as the hoa state pages). */
const grams = (html: string, n = 4) => {
  const w = visible(main(html)).toLowerCase().replace(/[^a-z0-9$ ]/g, " ").split(/\s+/).filter(Boolean);
  const o = new Set<string>(); for (let i = 0; i + n <= w.length; i++) o.add(w.slice(i, i + n).join(" ")); return o;
};
const similarity = (a: string, b: string) => { const x = grams(a), y = grams(b); let i = 0; for (const g of x) if (y.has(g)) i++; return i / (x.size + y.size - i); };
// The same threshold as the hoa and strata pages: 0.30. A page copied from another with the place name swapped scores far above it (above 0.5).
const THRESHOLD = 0.3;

describe("(c) the pages are not near-copies of each other", () => {
  test("every pair of the four rwa pages is below the threshold (word 4-grams, Jaccard)", () => {
    let seen = 0;
    for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < ALL.length; j++) {
      const s = similarity(rwa(ALL[i] + ".html"), rwa(ALL[j] + ".html")); seen++;
      expect(s, `${ALL[i]} vs ${ALL[j]}`).toBeLessThan(THRESHOLD);
    }
    expect(seen).toBe(6);
  });
  test("the measure is not blind: a copy of the Delhi page with the place name swapped scores far above the threshold against its source", () => {
    const a = rwa("delhi.html"), copy = a.replace(/Delhi/g, "Karnataka");
    expect(similarity(a, copy)).toBeGreaterThan(0.5);
    expect(similarity(copy, rwa("karnataka.html"))).toBeLessThan(THRESHOLD);
    expect(similarity(a, a)).toBe(1);
  });
});

describe("(d) host routing: rwa. is served from site/rwa/; no host answers 'not live yet'; apex, www, hoa., strata. and home. are unchanged", () => {
  test("rwa. serves its own files with the security headers; llms.txt is text/plain; robots.txt and sitemap.xml are the rwa ones", async () => {
    const { res } = await ask("rwa.townhall-records.com", "/");
    for (const [k, v] of Object.entries({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" })) expect(res.headers.get(k)).toBe(v);
    expect((await ask("rwa.townhall-records.com", "/llms.txt")).res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    for (const f of ["robots.txt", "sitemap.xml", "llms.txt"]) { const r = await ask("rwa.townhall-records.com", "/" + f); expect(r.res.status).toBe(200); expect(r.seen.assets).toEqual(["/rwa/" + f]); }
  });
  test("shared files (css, js, logos, /health, /version.json) are passed straight through on rwa.; pages of the home site are not served here", async () => {
    for (const p of ["/site.css", "/theme.js", "/logo-mark.svg", "/health", "/version.json"]) { const { res, seen } = await ask("rwa.townhall-records.com", p); expect(res.status, p).toBe(200); expect(seen.next, p).toBe(1); expect(seen.assets, p).toEqual([]); }
    for (const p of ["/pricing", "/contact", "/privacy", "/terms"]) expect(RWA_OWN as string[]).not.toContain(p.slice(1));
  });
  test("an unknown rwa address gets the rwa 404 page, status 404, noindex; a POST is passed on", async () => {
    const { res, seen } = await ask("rwa.townhall-records.com", "/nothing-here");
    expect(res.status).toBe(404); expect(seen.assets).toEqual(["/rwa/404"]); expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const p = await ask("rwa.townhall-records.com", "/delhi", "POST"); expect(p.seen.next).toBe(1); expect(p.seen.assets).toEqual([]);
  });
  test("a redirect from the asset layer never shows the /rwa folder", async () => {
    const env = { ASSETS: { fetch: async () => new Response(null, { status: 308, headers: { Location: "/rwa/delhi" } }) } };
    const res = (await onRequest({ request: new Request("https://rwa.townhall-records.com/delhi"), env, next: async () => new Response("NEXT") })) as Response;
    expect(res.status).toBe(308); expect(res.headers.get("Location")).toBe("/delhi");
  });
  test("no host answers 'not live yet' any more: the not-live list is empty", async () => {
    expect(NOT_LIVE_HOSTS as string[]).toEqual([]);
    for (const h of ["rwa.townhall-records.com", "strata.townhall-records.com", "hoa.townhall-records.com", "home.townhall-records.com"]) {
      const { res } = await ask(h, "/"); expect(await res.text(), h).not.toContain("not live yet");
    }
  });
  test("apex and www still 301 to home. with path and query, also for the rwa page names", async () => {
    for (const h of ["townhall-records.com", "www.townhall-records.com"]) {
      const { res } = await ask(h, "/delhi?a=1"); expect(res.status).toBe(301); expect(res.headers.get("Location")).toBe("https://home.townhall-records.com/delhi?a=1");
    }
  });
  test("hoa. and strata. still serve their own folders, and do not serve the rwa pages", async () => {
    const a = await ask("hoa.townhall-records.com", "/pricing"); expect(a.seen.assets).toEqual(["/hoa/pricing"]);
    const b = await ask("strata.townhall-records.com", "/victoria"); expect(b.seen.assets).toEqual(["/strata/victoria"]);
    for (const h of ["hoa.townhall-records.com", "strata.townhall-records.com"]) for (const k of ["maharashtra", "karnataka", "delhi"]) { const r = await ask(h, "/" + k); expect(r.seen.assets, h + k).toEqual([]); expect(r.seen.next, h + k).toBe(1); }
    for (const k of RWA_OWN as string[]) if (!["", "robots.txt", "sitemap.xml", "llms.txt"].includes(k)) { expect(HOA_OWN as string[]).not.toContain(k); expect(STRATA_OWN as string[]).not.toContain(k); }
  });
  test("home. and a preview host go to the static site untouched", async () => {
    for (const h of ["home.townhall-records.com", "townhall-site.pages.dev"]) { const { res, seen } = await ask(h, "/delhi"); expect(res.status).toBe(200); expect(seen.next).toBe(1); expect(seen.assets).toEqual([]); }
  });
  test("every address the rwa host serves exists in site/rwa/, and the 404 page exists", () => {
    for (const k of RWA_OWN as string[]) expect(existsSync(join(dir, k === "" ? "index.html" : k.includes(".") ? k : k + ".html")), k).toBe(true);
    expect(existsSync(join(dir, "404.html"))).toBe(true);
    expect((RWA_OWN as string[]).length).toBe(7);
  });
  test("_headers has the rwa llms.txt content type and the rwa 404 noindex entries", () => {
    const h = readFileSync(join(site, "_headers"), "utf8");
    expect(h).toMatch(/\/rwa\/llms\.txt\n\s+Content-Type: text\/plain; charset=utf-8/);
    expect(h).toMatch(/\/rwa\/404\.html\n\s+X-Robots-Tag: noindex/);
  });
});

describe("(e) sitemap.xml, robots.txt and llms.txt list the pages; the home site's India card", () => {
  test("sitemap.xml has the home page and the three pages, each once, all on the rwa host", () => {
    const locs = [...rwa("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    expect(locs).toEqual([`${HOST}/`, ...PLACES.map((p) => `${HOST}/${p.slug}`)]);
    for (const l of locs) expect(new URL(l).host).toBe("rwa.townhall-records.com");
  });
  test("robots.txt allows crawling and names the rwa sitemap", () => {
    const r = rwa("robots.txt");
    expect(r).toContain("User-agent: *"); expect(r).toContain("Allow: /"); expect(r).not.toMatch(/Disallow:\s*\//);
    expect(r).toContain(`Sitemap: ${HOST}/sitemap.xml`);
  });
  test("llms.txt links the home page and each state page with the law it names; says not open yet and not legal advice; no prices", () => {
    const l = rwa("llms.txt");
    expect(l).toContain(`[Home](${HOST}/)`);
    for (const p of PLACES) { expect(l, p.slug).toContain(`[${p.name}](${HOST}/${p.slug})`); expect(l, p.slug).toContain(p.law[0]!); }
    expect(l).toContain("not open to the public yet"); expect(l).toContain("general information, not legal advice");
    expect(l).toContain(PAY);
    expect(l).not.toMatch(/\byour\b|[$€£₹]|\bfree\b/i);
    expect(l).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
  });
  test("every link in llms.txt resolves: an rwa page, or a home-site page that exists", () => {
    for (const u of rwa("llms.txt").matchAll(/https:\/\/[^\s)]+/g)) {
      const url = new URL(u[0]); const k = url.pathname.replace(/^\/+/, "");
      if (url.host === "rwa.townhall-records.com") expect((RWA_OWN as string[]).includes(k), u[0]).toBe(true);
      else { expect(url.host, u[0]).toBe("home.townhall-records.com"); expect(k === "" || k === "health" || existsSync(join(site, k)) || existsSync(join(site, k + ".html")), u[0]).toBe(true); }
    }
  });
  test("the home site's India card links to the rwa host and has no 'Not open yet' tag; only the hoa card keeps it", () => {
    const t = readFileSync(join(site, "index.html"), "utf8");
    const section = /<section class="s alt" id="markets">[\s\S]*?<\/section>/.exec(t)![0];
    const cards = section.split('<article class="card mcard">').slice(1);
    expect(cards.length).toBe(3);
    const c = cards.find((x) => x.includes('href="https://rwa.townhall-records.com/"'))!;
    expect(c).toContain("India"); expect(c).not.toContain("Not open yet");
    expect(cards.filter((x) => x.includes("Not open yet")).length).toBe(1);
  });
  test("the rwa pages are in the version notes and the footer of every rwa page agrees with version.json", () => {
    const v = JSON.parse(readFileSync(join(site, "version.json"), "utf8"));
    expect(v.version).toBe("0.8.4");
    expect(v.notes.startsWith("0.8.4 (site release).")).toBe(true);
    for (const s of [...ALL, "404"]) expect(visible(rwa(s + ".html"))).toContain(`Website version ${v.version}`);
  });
});

// DEC-P06-012 (owner, 12 Dec 2026: "1 USD = 90 INR"): every India page shows the rupee figures of DEC-P06-009.
describe("DEC-P06-012: the India pages show the rupee figures (1 USD = 90 INR)", () => {
  test("every India page shows the Voter List and the all-four rupee figures, and no 'no rupee price' text", () => {
    for (const p of ALL) { // the 404 page carries no prices, so it is not in this list
      const v = visible(rwa(p + ".html"));
      expect(v).toContain("Rs 1,710");
      expect(v).toContain("Rs 6,120");
      expect(v).not.toContain("No rupee price");
    }
  });
});

// 0.8.3: the India llms.txt rupee lines are pinned too (they were not test-pinned in 0.8.2).
describe("(8) India llms.txt carries the rupee figures (0.8.3)", () => {
  test("llms.txt pins the Rs figures at 1 US dollar = 90 rupees", () => {
    const t = readFileSync(join(import.meta.dir, "..", "..", "..", "site", "rwa", "llms.txt"), "utf8");
    for (const s of ["Rs 1,710", "Rs 2,520", "Rs 3,015", "Rs 4,365", "Rs 6,120"]) expect(t).toContain(s);
  });
});
