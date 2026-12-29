// The Townhall Records HOME site (site/, served at home.townhall-records.com): website 0.8.0 (0.5.0 was step T1, 0.6.0 step T3, 0.7.0 step T4, 0.8.0 step T5) of the owner-approved plan of 3 Dec 2026.
// Pins: one product for every country; the market links on the home page; every login link goes to the one console; payment wording (Moneypenny Credits,
// IT Services by Rajat Agarwal, Razorpay) with the prices unchanged; the home host in canonical, og:url, sitemap, robots, llms.txt and JSON-LD; version 0.8.0.
// The American HOA pages (site/hoa/) are pinned by site-hoa.test.ts; host routing by site-middleware.test.ts.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const site = join(import.meta.dir, "..", "..", "..", "site");
const root = join(site, "..");
const read = (f: string) => readFileSync(join(site, f), "utf8");
const HOST = "https://home.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const MARKET_LINKS = ["https://hoa.townhall-records.com/", "https://strata.townhall-records.com/", "https://rwa.townhall-records.com/"];
const ALLOWED_HOSTS = new Set(["home.townhall-records.com", "hoa.townhall-records.com", "strata.townhall-records.com", "rwa.townhall-records.com", "console.townhall-records.com"]);
const PAGES = ["index", "voter-list", "attendance", "meetings", "elections", "how-it-works", "pricing", "contact", "privacy", "terms", "404"];
const PRODUCT_PAGES = ["voter-list", "attendance", "meetings", "elections"];
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>'; // the one approved hidden mark; mark139.test.ts pins it
const visible = (t: string) => t.replace(MARK, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&rarr;/g, "->").replace(/\s+/g, " ");

/** Every html file under site/ (home pages and the frozen hoa pages), as [relative path, text]. */
const allHtml = (): Array<[string, string]> => [
  ...readdirSync(site).filter((f) => f.endsWith(".html")).map((f): [string, string] => [f, read(f)]),
  ...readdirSync(join(site, "hoa")).filter((f) => f.endsWith(".html")).map((f): [string, string] => ["hoa/" + f, read("hoa/" + f)]),
];

/** A "login link" is an <a> whose visible text is Login / Log in / Sign in / Open the app (or Console), or whose address is a login, sign-in or app address. */
const LOGIN_TEXT = /\b(log[- ]?in|sign[- ]?in|open (the )?app|launch (the )?app|console)\b/i;
const LOGIN_HREF = /(log-?in|sign-?in|signin|\/app\b|\bapp\.|console\.)/i;
export function loginLinks(html: string): Array<{ href: string; text: string }> {
  const out: Array<{ href: string; text: string }> = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = /\bhref="([^"]*)"/.exec(m[1]!)?.[1] ?? "";
    const text = visible(m[2]!) + " " + (/\baria-label="([^"]*)"/.exec(m[1]!)?.[1] ?? "");
    if (LOGIN_TEXT.test(text) || LOGIN_HREF.test(href)) out.push({ href, text: text.trim() });
  }
  return out;
}

describe("the eleven pages of the home site", () => {
  test("exactly these eleven html pages (the HOA boards page is only on the hoa site)", () => expect(readdirSync(site).filter((f) => f.endsWith(".html")).sort()).toEqual(PAGES.map((p) => p + ".html").sort()));
  test("the hoa folder holds the twelve 0.4.0 pages and the five 0.6.0 state pages", () => expect(readdirSync(join(site, "hoa")).filter((f) => f.endsWith(".html")).length).toBe(17));
  for (const p of PAGES) {
    const t = read(p + ".html"), v = visible(t);
    test(`${p}: basics (title, description, one h1, viewport, skip link, main, mark)`, () => {
      expect(t).toMatch(/<title>[^<]{10,}<\/title>/);
      expect(t).toMatch(/<meta name="description" content="[^"]{20,}">/);
      expect(t.split("<h1").length - 1).toBe(1);
      expect(t).toContain('name="viewport" content="width=device-width,initial-scale=1"');
      expect(t).toContain('<a class="skip" href="#main">');
      expect(t).toContain('<main id="main">');
      expect(t).toContain(MARK);
    });
    test(`${p}: canonical and og:url use home.townhall-records.com (not on the 404 page); no hreflang`, () => {
      const path = p === "index" ? "/" : "/" + p;
      expect(t).not.toContain("hreflang");
      if (p === "404") { expect(t).toContain('name="robots" content="noindex"'); expect(t).not.toContain("canonical"); return; }
      expect(t).toContain(`<link rel="canonical" href="${HOST}${path}">`);
      expect(t).toContain(`<meta property="og:url" content="${HOST}${path}">`);
    });
    test(`${p}: static and self-contained (no inline script or style, no form); the only absolute links are to the Townhall hosts`, () => {
      for (const m of t.matchAll(/<script\b([^>]*)>/g)) expect(m[1]).toMatch(/src="\/(theme|site)\.js\?v=\d+"|type="application\/ld\+json"/);
      expect(t).not.toMatch(/<style\b/);
      expect(t).not.toMatch(/\sstyle=/);
      expect(t).not.toMatch(/\son[a-z]+=/);
      for (const m of t.matchAll(/\b(?:href|src|action)="([^"]*)"/g)) {
        const u = m[1]!;
        if (/^https?:/.test(u)) expect(ALLOWED_HOSTS.has(new URL(u).host)).toBe(true);
        else expect(u).toMatch(/^(\/(?!\/)|#|tel:|mailto:)/);
      }
      expect(t).not.toMatch(/<(iframe|form|input|textarea|select|object|embed)\b/);
      expect(t).not.toMatch(/\bsrc="https?:/); // no third-party image or script
    });
    test(`${p}: operator line, version in the footer, one nav, header links`, () => {
      expect(v).toContain("Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India.");
      expect(v).toContain("Website version 0.9.0");
      for (const h of ["/privacy", "/terms", "/contact", "/"]) expect(t).toContain(`href="${h}"`);
      if (p !== "404") expect(t).toContain('aria-label="Main"');
      expect(t).not.toContain("for-hoa-boards");
    });
    test(`${p}: no sign-up, payment, subscribe or agree button; no checkbox; the only buttons are Dark and Menu`, () => {
      for (const m of t.matchAll(/<(a|button)\b[^>]*>([\s\S]*?)<\/\1>/g)) expect(visible(m[2]!)).not.toMatch(/\b(sign[- ]?up|register|buy|pay now|checkout|subscribe|start free)\b/i);
      expect(t).not.toMatch(/type="(checkbox|radio|submit)"/);
      for (const m of t.matchAll(/<button\b[^>]*>/g)) expect(m[0]).toMatch(/id="(themebtn|menubtn)"/);
      expect(v).not.toMatch(/\b(I agree|Agree and continue)\b/);
      expect(v).not.toMatch(/\bRs\b\.? ?\d|₹|\bINR\b|\bUSD ?\d|\bGST\b/);
      expect(t.replace(MARK, "")).not.toMatch(/[ऀ-ॿ]/); // no Devanagari except the one approved hidden mark
    });
  }
  test("the primary button is 'Talk to us' and goes to the contact page (every page but the 404)", () => {
    for (const p of PAGES.filter((x) => x !== "404")) expect(read(p + ".html")).toContain('<a class="btn" href="/contact">Talk to us</a>');
  });
  test("the new pages never use the word 'your' (the legal pages and the 404 keep their own words)", () => {
    for (const p of PAGES.filter((x) => !["terms", "privacy", "404"].includes(x))) expect(visible(read(p + ".html"))).not.toMatch(/\byour\b/i);
  });
  test("no certifications, customer numbers, testimonials, savings, deadlines or 'works without internet' on any page", () => {
    for (const p of PAGES) expect(visible(read(p + ".html"))).not.toMatch(/\b(without (any )?internet|no internet|SOC ?2|CCPA|HIPAA|certified|trusted by|testimonial|guarantee[sd]?|compliant with|\d[\d,]* (associations|customers|communities) (use|trust|rely)|save[sd]? \$)\b/i);
  });
});

describe("(d) the home page shows the markets, each with a link to its country site", () => {
  const t = read("index.html"), v = visible(t);
  const section = /<section class="s alt" id="markets">[\s\S]*?<\/section>/.exec(t)?.[0] ?? "";
  test("a Countries section exists, with one card per country site; the strata card (live since 0.7.0) and the India card (live since 0.8.0) have no 'not open yet' tag, the hoa card keeps it", () => {
    expect(section).not.toBe("");
    expect(section.split('class="card mcard"').length - 1).toBe(3);
    expect(section.split("Not open yet").length - 1).toBe(1);
    const cardFor = (u: string) => new RegExp(`<article class="card mcard">(?:(?!</article>)[\\s\\S])*?href="${u.replace(/\./g, "\\.")}"[\\s\\S]*?</article>`).exec(section)?.[0] ?? "";
    expect(cardFor("https://strata.townhall-records.com/")).not.toBe("");
    expect(cardFor("https://strata.townhall-records.com/")).not.toContain("Not open yet");
    expect(cardFor("https://rwa.townhall-records.com/")).not.toBe(""); expect(cardFor("https://rwa.townhall-records.com/")).not.toContain("Not open yet");
    expect(cardFor("https://hoa.townhall-records.com/")).toContain("Not open yet");
    expect(t).toContain('href="#markets"'); expect(t).not.toContain(">Countries</a>");
  });
  test("USA and Canada -> hoa., Australia, Singapore and British Columbia -> strata., India -> rwa.", () => {
    const card = (url: string) => new RegExp(`<article class="card mcard">(?:(?!</article>)[\\s\\S])*?href="${url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"[\\s\\S]*?</article>`).exec(section)?.[0] ?? "";
    expect(visible(card(MARKET_LINKS[0]!))).toMatch(/USA and Canada/);
    expect(visible(card(MARKET_LINKS[1]!))).toMatch(/Australia, Singapore and British Columbia/);
    expect(visible(card(MARKET_LINKS[2]!))).toMatch(/\bIndia\b/);
  });
  test("0.9.0: each country site is linked three times (header, market card, footer), with the exact address", () => {
    for (const u of MARKET_LINKS) expect(t.split(`href="${u}"`).length - 1, u).toBe(3);
  });
  test("every region is named: USA, Canada, Australia, Singapore, British Columbia, India", () => {
    for (const r of ["USA", "Canada", "Australia", "Singapore", "British Columbia", "India"]) expect(v).toContain(r);
  });
  test("it says what it is: one product for every country; the four products are still on the page", () => {
    expect(v).toContain("One product for every country");
    for (const n of ["Voter List", "Attendance and Quorum", "Meetings", "Elections"]) expect(v).toContain(n);
    expect(t.split('class="card pcard ').length - 1).toBe(4);
  });
  test("no other page has market links except through the footer text (links to the country sites live on the home page)", () => {
    // 0.8.5 (step 90): the four product pages may link to the HOA site and nowhere else.
    const HOA_FROM_PRODUCTS = ["voter-list", "attendance", "meetings", "elections"];
    for (const p of PAGES.filter((x) => x !== "index")) for (const u of MARKET_LINKS) {
      // 0.9.0: the header and footer carry the three links on every page; only links inside <main> are checked here.
      if (HOA_FROM_PRODUCTS.includes(p) && u === "https://hoa.townhall-records.com/") continue;
      expect((/<main[\s\S]*?<\/main>/.exec(read(p + ".html"))?.[0] ?? "")).not.toContain(`href="${u}"`);
    }
  });
});

describe("(a) every login link goes to the one console, https://console.townhall-records.com/", () => {
  test("the finder: finds Login, Log in, Sign in, Open the app, app. and /login addresses; ignores other links", () => {
    for (const html of ['<a href="/x">Login</a>', '<a href="/x">Log in</a>', '<a class="btn" href="/x">Sign in</a>', '<a href="/x">Open the app</a>', '<a href="https://app.townhall-records.com/">Go</a>', '<a href="/login">Go</a>', '<a href="/signin">Go</a>', '<a href="/x" aria-label="Sign in"><i></i></a>'])
      expect(loginLinks(html).length, html).toBe(1);
    for (const html of ['<a href="/pricing">Pricing</a>', '<a href="/contact">Talk to us</a>', '<a href="/privacy">Data and privacy</a>', '<a href="https://hoa.townhall-records.com/">Go to the USA and Canada site</a>']) expect(loginLinks(html).length, html).toBe(0);
  });
  test("the scan visits every html page in site/ and site/hoa/ (28 files), so it cannot pass by scanning nothing", () => {
    const names = allHtml().map(([f]) => f);
    expect(names.length).toBe(28);
    expect(names).toContain("index.html"); expect(names).toContain("hoa/index.html"); expect(names).toContain("hoa/for-hoa-boards.html");
  });
  test("every Login / Sign in / Open the app / console link on every page has exactly the console address (0.5.1: such links are allowed, only to the console)", () => {
    for (const [f, html] of allHtml()) for (const l of loginLinks(html)) expect(`${f}: ${l.href}`).toBe(`${f}: ${CONSOLE}`);
  });
  test("the rule still fails on any other sign-in target (planted: app., /login, http, no trailing slash, a path, another console host)", () => {
    for (const href of ["https://app.townhall-records.com/", "/login", "http://console.townhall-records.com/", "https://console.townhall-records.com", "https://console.townhall-records.com/login", "https://console2.townhall-records.com/"])
      expect(loginLinks(`<a class="btn" href="${href}">Log in</a>`).every((l) => l.href === CONSOLE), href).toBe(false);
    expect(loginLinks(`<a href="${CONSOLE}">Log in</a>`).every((l) => l.href === CONSOLE)).toBe(true);
  });
  test("no other login address anywhere in site/: no app., sign-in, login or old console address in any text file", () => {
    for (const f of [...readdirSync(site), ...readdirSync(join(site, "hoa")).map((x) => "hoa/" + x)]) {
      if (!/\.(html|txt|xml|json|js|css)$/.test(f)) continue;
      const t = read(f);
      for (const m of t.matchAll(/https?:\/\/[^\s"'<>)]+/g)) if (/console\./.test(m[0])) expect(m[0].replace(/[.,;]+$/, ""), f).toBe(CONSOLE); // a full stop after the address in a sentence is not part of it
      expect(t, f).not.toMatch(/https?:\/\/(app|login|signin|auth|my)\.townhall-records\.com/);
      expect(t, f).not.toMatch(/\.pages\.dev/);
    }
  });
});

describe("(c) payment: Moneypenny Credits, IT Services by Rajat Agarwal, Razorpay; the prices are unchanged", () => {
  const PAY = "All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.";
  test("the pricing page names Moneypenny Credits, IT Services by Rajat Agarwal and Razorpay, in the one agreed sentence", () => {
    const v = visible(read("pricing.html"));
    expect(v).toContain("Moneypenny Credits");
    expect(v).toContain("IT Services by Rajat Agarwal");
    expect(v).toContain("Razorpay");
    expect(v).toContain(PAY);
    expect(v).toContain("All payments will be made in Moneypenny Credits.");
  });
  test("every page that describes payment (the word Razorpay or 'payments') carries the same sentence, and the old wording is gone", () => {
    for (const p of PAGES) {
      const t = read(p + ".html"), v = visible(t);
      expect(v).not.toContain("Payments will be taken by");
      if (/Razorpay/.test(v)) { expect(v, p).toContain(PAY); expect(v, p).toContain("Moneypenny Credits"); }
    }
    for (const p of ["index", ...PRODUCT_PAGES, "pricing", "contact"]) expect(visible(read(p + ".html")), p).toContain(PAY);
  });
  test("llms.txt carries the same payment sentence", () => expect(read("llms.txt")).toContain(PAY));
  // DEC-P06-011 (owner "PRICING IS APPROVED", 12 Dec 2026): the table is the five approved packs, list then pack price.
  test("the price table is the approved packs (list, then pack price, for each pack), and the HOA pricing page matches it", () => {
    const amounts = (t: string) => [...visible(/<div class="packs">[\s\S]*?(?=<p class="note">Upgrades)/.exec(t)![0]).matchAll(/\$[\d,]+(\.\d+)?/g)].map((m) => m[0]);
    expect(amounts(read("pricing.html"))).toEqual(["$49", "$59", "$10", "$69", "$20"]);
    expect(amounts(read("pricing.html"))).toEqual(amounts(read("hoa/pricing.html")));
  });
  test("every dollar amount on the site and in llms.txt is an approved pack amount (DEC-P06-011)", () => {
    const ok = new Set(["49", "59", "69", "10", "20"]); // 39 and 69 are the Meetings and Elections list prices, shown only as the crossed-out or "alone" note
    for (const p of PAGES) for (const m of visible(read(p + ".html")).matchAll(/\$\s?(\d[\d,]*(\.\d+)?)/g)) expect(ok.has(m[1]!)).toBe(true);
    for (const m of read("llms.txt").matchAll(/\$(\d[\d,]*(\.\d+)?)/g)) expect(ok.has(m[1]!)).toBe(true);
    const pr = visible(read("pricing.html"));
    for (const s of ["Recommended", "Upgrades: pay only the difference", "No subscription", "These are the prices for when it opens", "US dollars"]) expect(pr).toContain(s);
    for (const s of ["Up to 300 homes", "301 to 1,000 homes", "Over 1,000 homes: call"]) expect(pr).not.toContain(s);
    const home = visible(read("index.html"));
    for (const s of ["US$49", "US$59", "US$69", "US$10"]) expect(home).toContain(s);
    for (const [p, a, unit] of [["voter-list", "US$49", "per voter list"], ["attendance", "Included", "with Meeting and Election Management"], ["meetings", "US$59", "with the voter list and attendance"], ["elections", "US$69", "with the voter list and attendance"]] as const) {
      const v = visible(read(p + ".html")); expect(v).toContain(`${a} ${unit}`);
    }
  });
});

describe("'Not open to the public yet' stays, with 'will'", () => {
  for (const p of ["index", ...PRODUCT_PAGES, "pricing"]) {
    test(`${p}: says "Not open to the public yet." and uses "will"`, () => {
      const v = visible(read(p + ".html"));
      expect(v).toContain("Not open to the public yet.");
      expect(v).toMatch(/\bwill\b/);
      expect(v).not.toMatch(/\b(try it now|works today|available now|get started now|start free)\b/i);
    });
  }
  test("the home page hero opens with the notice", () => expect(read("index.html")).toMatch(/<section class="hero">[\s\S]*?<p class="soon"><span><b>Not open to the public yet\.<\/b>/));
  test("every product page says the product is sold with the Voter List (DEC-P06-011: Meetings and Elections only with the Voter List)", () => {
    for (const p of PRODUCT_PAGES) expect(visible(read(p + ".html"))).toContain("Meeting and Election Management include the voter list and attendance");
  });
});

describe("(5) the home host everywhere: canonical, sitemap, robots.txt, llms.txt, structured data", () => {
  test("the sitemap lists the ten indexable home pages on home.townhall-records.com and not the 404", () => {
    const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(["", "voter-list", "attendance", "meetings", "elections", "how-it-works", "pricing", "contact", "privacy", "terms"].map((p) => `${HOST}/${p}`).sort());
  });
  test("robots.txt allows all and names the home sitemap", () => {
    expect(read("robots.txt")).toContain("Allow: /");
    expect(read("robots.txt")).toContain(`Sitemap: ${HOST}/sitemap.xml`);
    expect(read("robots.txt")).not.toContain("Disallow");
  });
  test("llms.txt: home host, the three country sites, 'not open yet', and every home page link resolves", () => {
    const t = read("llms.txt");
    for (const u of MARKET_LINKS) expect(t).toContain(u);
    expect(t).toContain("not open to the public yet");
    for (const m of t.matchAll(/https:\/\/home\.townhall-records\.com(\/[^\s)]*)?/g)) {
      const p = m[1] ?? "/", name = p.slice(1);
      expect(p === "/" || p === "/health" || existsSync(join(site, name)) || existsSync(join(site, name + ".html")), p).toBe(true);
    }
    expect(t).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
    expect(t).not.toMatch(/\byour\b/i);
  });
  test("the JSON-LD on the home page points at the home host and names the markets served", () => {
    const m = [...read("index.html").matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((x) => JSON.parse(x[1]!));
    expect(m.length).toBe(2);
    for (const j of m) expect(j.url).toBe(HOST + "/");
    expect(m[0].logo).toBe(HOST + "/logo-mark.svg");
    expect(m[0].areaServed).toEqual(["US", "CA", "AU", "SG", "IN"]);
  });
  test("no file in site/ (outside site/hoa/) names the apex or www address as a link", () => {
    for (const f of readdirSync(site).filter((x) => /\.(html|txt|xml|json)$/.test(x))) expect(read(f), f).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
  });
});

describe("(7) version 0.9.0", () => {
  test("version.json, health.json, the changelog, the knowledge map and the deploy notes agree", () => {
    const v = JSON.parse(read("version.json")), h = JSON.parse(read("health.json"));
    expect(v.version).toBe("0.9.0"); expect(v.releasedAt).toBe("2026-12-24"); expect(h.homePageVersion).toBe("0.9.0");
    expect(v.notes.startsWith("0.9.0 (not deployed)")).toBe(true);
    for (const w of ["home.townhall-records.com", "NOT deployed", "one price scheme", "1 US dollar = 90 rupees"]) expect(v.notes).toContain(w);
    const cl = readFileSync(join(root, "CHANGELOG.md"), "utf8");
    expect(cl).toMatch(/## 0\.8\.1 - release date: 2026-12-12/);
    expect(cl).toMatch(/## 0\.8\.0 - release date: 2026-12-03 \(deployed: live on home\.townhall-records\.com, checked 12 Dec 2026\)/);
    expect(cl).toMatch(/## 0\.7\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.6\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.5\.1 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.5\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(readFileSync(join(root, "KNOWLEDGE-MAP.md"), "utf8")).toContain("**0.9.0**");
    expect(readFileSync(join(root, "docs", "DEPLOY-NOTES.md"), "utf8")).toContain("wrangler pages deploy site --project-name townhall-site --branch main");
  });
  test("every home page footer shows the version from version.json", () => {
    const v = JSON.parse(read("version.json")).version;
    for (const p of PAGES) expect(visible(read(p + ".html"))).toContain(`Website version ${v}`);
  });
});

describe("the generator and the shared files", () => {
  test("make-site.ts writes only site/<page>.html, and its home host and version match the files", () => {
    const g = readFileSync(join(root, "scripts", "make-site.ts"), "utf8");
    expect([...g.matchAll(/writeFileSync\(([^,]+),/g)].map((m) => m[1])).toEqual(["`site/${p.file}`"]);
    expect(g).toContain(`const HOST = "${HOST}";`);
    expect(g).toContain('const VERSION = "0.9.0";');
  });
  test("the _headers file keeps its global block and adds only the two hoa entries", () => {
    const h = read("_headers");
    expect(h).toContain("/hoa/llms.txt"); expect(h).toContain("/hoa/404.html");
    expect(h).not.toMatch(/unsafe-eval|script-src[^\n]*unsafe|default-src[^\n]*\*|https?:\/\/[^\s;]+/);
  });
});

const HEADER = /<header class="top">[\s\S]*?<\/header>/;
describe("0.5.1 (a) exactly one header Log in link on every page, to the console", () => {
  test("28 pages, each with exactly one Log in link, in the header, to exactly https://console.townhall-records.com/", () => {
    const pages = allHtml();
    expect(pages.length).toBe(28);
    for (const [f, html] of pages) {
      const header = HEADER.exec(html)?.[0] ?? "";
      expect(header, f).not.toBe("");
      const inHeader = loginLinks(header);
      expect(inHeader.length, f).toBe(1);
      expect(inHeader[0]!.href, f).toBe(CONSOLE);
      expect(inHeader[0]!.text.trim(), f).toBe("Log in");
      expect(loginLinks(html).length, f + " (whole page)").toBe(1);
      expect(html.split(`href="${CONSOLE}"`).length - 1, f).toBe(1);
    }
  });
  test("the button has the header button look and a 44px touch target in the stylesheet", () => {
    const css = read("site.css");
    expect(css).toMatch(/header\.top \.btn\.login\{[^}]*min-height:44px/);
    expect(css).toMatch(/header\.top \.btn\.login\{[^}]*min-width:44px/);
    for (const [f, html] of allHtml()) expect(html, f).toContain('<a class="btn ghost login" href="https://console.townhall-records.com/">Log in</a></div></header>');
  });
});

describe("0.5.1 (b) the twelve older hoa pages differ from 0.5.0 only in the header Log in button, the footer version (and, on the home page, the 0.6.0 Your state list)", () => {
  const git = (f: string) => Bun.spawnSync(["git", "show", `2c5de65:site/hoa/${f}`], { cwd: root }).stdout.toString();
  const STATES = ["california", "florida", "texas", "arizona", "colorado"].map((s) => s + ".html");
  const HOA = readdirSync(join(site, "hoa")).filter((f) => f.endsWith(".html") && !STATES.includes(f));
  test("twelve hoa pages are compared", () => expect(HOA.length).toBe(12));
  // DEC-P06-011 and K11 (12 Dec 2026, coordinator): the HOA pages are NO LONGER byte-frozen, because they take the
  // approved packs so the site shows one price scheme. What stays frozen is their structure: the same headings in the
  // same order as the 0.5.0 file. Only the footer and the absence of the old prices are pinned here (corrected in 0.8.3).
  const headings = (h: string) => [...h.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").trim());
  for (const f of HOA) test(`hoa/${f}: same headings as the 0.5.0 file; approved pack prices; footer 0.8.2`, () => {
    const old = git(f), now = read("hoa/" + f);
    expect(old.length, "git show found the 0.5.0 file").toBeGreaterThan(1000);
    // The 0.6.0 "Your state" section is not part of the 0.5.0 structure; leave it out of the comparison, as the old freeze test did.
    // DEC-P06-011 layout (owner-approved): the pricing page is now a set of pack cards, so its headings (the pack names) are not the 0.5.0 headings. Every other HOA page keeps its 0.5.0 headings.
    if (f !== "pricing.html") expect(headings(now.replace(/<section class="s" id="(your-state|trust|price)">[\s\S]*?<\/section>\r?\n\r?\n?/g, ""))).toEqual(headings(old.replace(/Add the others later/g, "Upgrade at the difference").replace(/<section class="s" id="price">[\s\S]*?<\/section>/, "")).map((h) => (h.startsWith("Calm, dated records") ? "A credible, dated and complete record for the association" : h)).map((h) => (h === "Four products. Start with one." ? "Three products. Start with one." : h === "Use one, or all four" ? "Start with one. Add as you need." : h)));
    expect(now).toContain("Website version 0.9.0");
    expect(now).not.toMatch(/\$(19|28|33\.50|48\.50|136)\b/); // the old tier prices and the old Elections $59 and bundle $99 are gone ($39 is the approved Meetings list price)
  });
});

describe("0.5.1 (c) the terms page names the payment arrangement", () => {
  test("terms: Moneypenny Credits, IT Services by Rajat Agarwal, Razorpay, in the one agreed sentence", () => {
    const v = visible(read("terms.html"));
    expect(v).toContain("Moneypenny Credits");
    expect(v).toContain("IT Services by Rajat Agarwal");
    expect(v).toContain("Razorpay");
    expect(v).toContain("All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.");
  });
});

describe("0.5.1 (d) prices in meta descriptions match the pricing table", () => {
  const metaPrices = (t: string) => [...t.matchAll(/<meta (?:name="description"|property="og:description"|name="twitter:description") content="([^"]*)"/g)].flatMap((m) => [...m[1]!.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)].map((x) => x[1]!.replace(/,/g, "")));
  const tablePrices = (t: string) => new Set([...visible(/<div class="packs">[\s\S]*?(?=<p class="note">Upgrades)/.exec(t)![0]).matchAll(/\$([\d,]+(?:\.\d+)?)/g)].map((m) => m[1]!.replace(/,/g, "")));
  test("the checker: a changed price in a description is caught, the right ones pass", () => {
    const table = tablePrices(read("pricing.html"));
    const bad = (d: string) => metaPrices(`<meta name="description" content="${d}">`).filter((p) => !table.has(p));
    expect(bad("Voter List $49, Meetings $59")).toEqual([]);
    expect(bad("Elections $19")).toEqual(["19"]); // the old Voter List price is gone
    expect(bad("Voter List $21")).toEqual(["21"]);
    expect(bad("Elections $5")).toEqual(["5"]);
  });
  test("every price in the meta, og and twitter description of every page (both folders) is in that site's pricing table", () => {
    const home = tablePrices(read("pricing.html")), hoa = tablePrices(read("hoa/pricing.html"));
    // DEC-P06-011: the approved pack amounts (list and pack prices) of the pricing table.
    expect([...home].sort()).toEqual(["10", "20", "49", "59", "69"]);
    // "9" is the Attendance add-on (+$9, DEC-P06-011), shown in the product's own description; the pricing table shows the pack price.
    const allowed = new Set([...home]); const allowedHoa = new Set([...hoa]);
    let seen = 0;
    for (const [f, html] of allHtml()) for (const p of metaPrices(html)) { seen++; expect((f.startsWith("hoa/") ? allowedHoa : allowed).has(p), `${f}: $${p}`).toBe(true); }
    expect(seen).toBeGreaterThan(4);
  });
});

// 0.8.5: the four home product pages link to the HOA site (step 90 of the P06 checklist).
describe("(9) product pages link to the HOA site (0.8.5)", () => {
  for (const f of ["voter-list.html", "attendance.html", "meetings.html", "elections.html"]) {
    test(`site/${f} links to https://hoa.townhall-records.com/`, () => {
      const t = read(f);
      expect(t).toContain('href="https://hoa.townhall-records.com/"');
      expect(t).toContain("Go to the USA and Canada site");
    });
  }
});
