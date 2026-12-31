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
        if (/^https?:/.test(u)) expect(ALLOWED_HOSTS.has(new URL(u).host) || u.startsWith("https://wa.me/919650397480")).toBe(true); // D-16: WhatsApp link on the contact page
        else expect(u).toMatch(/^(\/(?!\/)|#|tel:|mailto:)/);
      }
      expect(t).not.toMatch(/<(iframe|form|input|textarea|select|object|embed)\b/);
      expect(t).not.toMatch(/\bsrc="https?:/); // no third-party image or script
    });
    test(`${p}: operator line, version in the footer, one nav, header links`, () => {
      expect(v).toContain("Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India.");
      expect(v).toContain("Website version 0.8.0");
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
    expect(t).toContain('href="#markets"'); expect(t).toContain('href="/#markets"');
  });
  test("USA and Canada -> hoa., Australia, Singapore and British Columbia -> strata., India -> rwa.", () => {
    const card = (url: string) => new RegExp(`<article class="card mcard">(?:(?!</article>)[\\s\\S])*?href="${url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"[\\s\\S]*?</article>`).exec(section)?.[0] ?? "";
    expect(visible(card(MARKET_LINKS[0]!))).toMatch(/USA and Canada/);
    expect(visible(card(MARKET_LINKS[1]!))).toMatch(/Australia, Singapore and British Columbia/);
    expect(visible(card(MARKET_LINKS[2]!))).toMatch(/\bIndia\b/);
  });
  test("each of the three country-site links is on the page exactly once, with the exact address", () => {
    for (const u of MARKET_LINKS) expect(t.split(`href="${u}"`).length - 1, u).toBe(1);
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
    for (const p of PAGES.filter((x) => x !== "index")) for (const u of MARKET_LINKS) expect(read(p + ".html")).not.toContain(`href="${u}"`);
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
  test("the price table is exactly the hoa price table: the same five amounts in the same order", () => {
    const amounts = (t: string) => [...visible(/<table[\s\S]*?<\/table>/.exec(t)![0]).matchAll(/\$[\d,]+/g)].map((m) => m[0]);
    expect(amounts(read("pricing.html"))).toEqual(["$49", "$59", "$69", "$10", "$20"]);
    expect(amounts(read("pricing.html"))).toEqual(amounts(read("hoa/pricing.html")));
  });
  test("every dollar amount on the site (pages and llms.txt) is one of the owner's, and per-use wording and tiers are kept", () => {
    const ok = new Set(["49", "59", "69", "10", "20"]);
    for (const p of PAGES) for (const m of visible(read(p + ".html")).matchAll(/\$\s?(\d[\d,]*\d|\d)/g)) expect(ok.has(m[1]!)).toBe(true);
    for (const m of read("llms.txt").matchAll(/\$(\d[\d,]*\d|\d)/g)) expect(ok.has(m[1]!)).toBe(true);
    const pr = visible(read("pricing.html"));
    for (const s of ["Over 1,000 homes: call", "No subscription", "These are the prices for when it opens", "US dollars"]) expect(pr).toContain(s);
    const home = visible(read("index.html"));
    for (const s of ["$49 per voter list", "$59 per meeting", "$69 per election", "$10", "$20", "Over 1,000 homes: call or e-mail"]) expect(home).toContain(s);
    for (const [p, text] of [["voter-list", "$49 per voter list"], ["attendance", "Included in Meetings and Elections"], ["meetings", "$59 per meeting, with the Voter List and Attendance"], ["elections", "$69 per election, with the Voter List and Attendance"]] as const) {
      const v = visible(read(p + ".html")); expect(v).toContain(text); expect(v).toContain("Over 1,000 homes: call or e-mail");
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
  test("every product page says the association can start with any one product", () => {
    for (const p of PRODUCT_PAGES) expect(visible(read(p + ".html"))).toMatch(/An association will be able to start with \S.*alone/);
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

describe("(7) version 0.8.0", () => {
  test("version.json, health.json, the changelog, the knowledge map and the deploy notes agree", () => {
    const v = JSON.parse(read("version.json")), h = JSON.parse(read("health.json"));
    expect(v.version).toBe("0.8.0"); expect(v.releasedAt).toBe("2026-12-03"); expect(h.homePageVersion).toBe("0.8.0");
    expect(v.notes.startsWith("0.8.0 makes rwa.townhall-records.com live with pages for Maharashtra, Karnataka and Delhi")).toBe(true);
    expect(v.notes).toContain("Previous: 0.7.0 makes strata.townhall-records.com live with pages for New South Wales, Victoria, Queensland and Singapore");
    for (const w of ["home.townhall-records.com", "console.townhall-records.com", "Moneypenny Credits", "301"]) expect(v.notes).toContain(w);
    const cl = readFileSync(join(root, "CHANGELOG.md"), "utf8");
    expect(cl).toMatch(/## 0\.8\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.7\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.6\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.5\.1 - release date: 2026-12-03 \(not deployed\)/);
    expect(cl).toMatch(/## 0\.5\.0 - release date: 2026-12-03 \(not deployed\)/);
    expect(readFileSync(join(root, "KNOWLEDGE-MAP.md"), "utf8")).toContain("**0.8.0**");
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
    expect(g).toContain('const VERSION = "0.8.0";');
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
  for (const f of HOA) test(`hoa/${f}: removing the button and the version span gives the 0.5.0 file byte for byte`, () => {
    const old = git(f), now = read("hoa/" + f);
    expect(old.length, "git show found the 0.5.0 file").toBeGreaterThan(1000);
    const back = now
      .replace('<a class="btn ghost login" href="https://console.townhall-records.com/">Log in</a></div></header>', "</div></header>")
      .replace("<span>Website version 0.8.0</span></div></div></footer>", "</div></div></footer>")
      .replace(/<section class="s" id="your-state">[\s\S]*?<\/section>\n\n/, "")
      // 28 Dec 2026: the one approved refund sentence added to the terms page.
      .replace("10. Payment. A wrong or double charge is refunded in full.\n\n", "")
      // 29 Dec 2026: the owner's wording lines on the terms and privacy pages.
      .replace('<p class="muted mt">Voter records in the Voter List are kept always, with no end date.</p>', "")
      .replace('<p class="muted mt">These terms were drafted with AI and reviewed by the management of IT Services by Rajat Agarwal.</p>', "")
      .replace('<p class="muted mt">This notice was drafted with AI and reviewed by the management of IT Services by Rajat Agarwal.</p>', "")
      .replace(" Voter records in the Voter List are kept always, with no end date.", "");
    // 29 Dec 2026: the owner's price list replaced the old size-tiered prices. Lines that carry a price (or the old
    // tier wording) are left out of both sides here; the price tests above and below pin what they now say.
    const priceLine = (l: string) => /\$\d|up to 300 homes|301 to 1,000|All four together|first column|further meeting|Included|Upgrade a Voter|Use the same Voter List|Price<\/th>|price list|The prices shown are for when|These are the prices for when|Nothing can be bought|Elections: one price for one election/i.test(l);
    const rest = (t: string) => t.split("\n").filter((l) => !priceLine(l)).join("\n");
    expect(rest(back) === rest(old)).toBe(true);
    expect(now).toContain("Website version 0.8.0");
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
  const metaPrices = (t: string) => [...t.matchAll(/<meta (?:name="description"|property="og:description"|name="twitter:description") content="([^"]*)"/g)].flatMap((m) => [...m[1]!.matchAll(/\$\s?(\d[\d,]*)/g)].map((x) => x[1]!.replace(/,/g, "")));
  const tablePrices = (t: string) => new Set([...visible(/<table[\s\S]*?<\/table>/.exec(t)![0]).matchAll(/\$([\d,]+)/g)].map((m) => m[1]!.replace(/,/g, "")));
  test("the checker: a changed price in a description is caught, the right ones pass", () => {
    const table = tablePrices(read("pricing.html"));
    const bad = (d: string) => metaPrices(`<meta name="description" content="${d}">`).filter((p) => !table.has(p));
    expect(bad("Voter List $49, Elections $69")).toEqual([]);
    expect(bad("Voter List $21")).toEqual(["21"]);
    expect(bad("Elections $5")).toEqual(["5"]);
  });
  test("every price in the meta, og and twitter description of every page (both folders) is in that site's pricing table", () => {
    const home = tablePrices(read("pricing.html")), hoa = tablePrices(read("hoa/pricing.html"));
    expect([...home].sort()).toEqual(["10", "20", "49", "59", "69"]);
    let seen = 0;
    for (const [f, html] of allHtml()) for (const p of metaPrices(html)) { seen++; expect((f.startsWith("hoa/") ? hoa : home).has(p), `${f}: $${p}`).toBe(true); }
    expect(seen).toBeGreaterThan(4);
  });
});
