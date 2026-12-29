// The American HOA site: the 0.4.0 pages, frozen in site/hoa/ and served at hoa.townhall-records.com (owner order of 1 Dec 2026; moved to site/hoa/ in 0.5.0, content unchanged).
// Shared files (css, js, logos, headers, version.json, health.json) stay in site/. read() finds a file in site/hoa/ first, then in site/. The new home site is tested in site-home.test.ts.
// Pins: the twelve pages, the new main address, US-dollar prices only, the "not open yet" line, US HOA words, no India or other-country wording,
// plain static files with no inline script or style and no third-party request, no sign-in / sign-up / payment, the four product logos,
// colour contrast in light and dark, and that terms and privacy keep every term (only the vocabulary changed).
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const site = join(import.meta.dir, "..", "..", "..", "site");
const root = join(site, "..");
const hoaDir = join(site, "hoa");
const HOA_NAMES = new Set(readdirSync(hoaDir));
const raw = (f: string) => readFileSync(join(site, f), "utf8"); // exact path under site/
const read = (f: string) => readFileSync(join(HOA_NAMES.has(f) ? hoaDir : site, f), "utf8");
const HOST = "https://hoa.townhall-records.com";
const PAGES = ["index", "voter-list", "attendance", "meetings", "elections", "how-it-works", "for-hoa-boards", "pricing", "contact", "privacy", "terms", "404"];
const PRODUCT_PAGES = ["voter-list", "attendance", "meetings", "elections"];
const STATE_PAGES = ["california", "florida", "texas", "arizona", "colorado"]; // 0.6.0: pinned in detail by site-hoa-states.test.ts; here they share the general rules
const ALL_PAGES = [...PAGES, ...STATE_PAGES];
const LEGAL_LINE = "This page gives general information, not legal advice. Please check your governing documents and the law with your own lawyer."; // owner-approved wording of 3 Dec 2026, one of the two places "your" is allowed
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>'; // the one approved hidden mark; mark139.test.ts pins it
const visible = (t: string) => t.replace(MARK, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&rarr;/g, "->").replace(/\s+/g, " ");
const TEXT_FILES = () => [...readdirSync(site).filter((f) => /\.(html|css|js|json|txt|xml|svg)$/.test(f)), ...readdirSync(hoaDir).filter((f) => /\.(html|txt|xml)$/.test(f)).map((f) => "hoa/" + f)];

describe("the seventeen pages and the supporting files", () => {
  test("exactly the twelve 0.4.0 html pages and the five state pages", () => expect(readdirSync(hoaDir).filter((f) => f.endsWith(".html")).sort()).toEqual(ALL_PAGES.map((p) => p + ".html").sort()));
  for (const f of ["health.json", "version.json", "llms.txt", "robots.txt", "sitemap.xml", "_headers", "_redirects", "site.css", "theme.js", "site.js"]) test(`${f} exists`, () => expect(existsSync(join(site, f))).toBe(true));
});

describe("every page", () => {
  for (const p of ALL_PAGES) {
    const t = read(p + ".html");
    const v = visible(t);
    test(`${p}: basics (lang, title, description, one h1, viewport, skip link, main)`, () => {
      expect(t).toContain('<html lang="en-US">');
      expect(t).toMatch(/<title>[^<]{10,}<\/title>/);
      expect(t).toMatch(/<meta name="description" content="[^"]{20,}">/);
      expect(t.split("<h1").length - 1).toBe(1);
      expect(t).toContain('name="viewport" content="width=device-width,initial-scale=1"');
      expect(t).toContain('<a class="skip" href="#main">');
      expect(t).toContain('<main id="main">');
    });
    test(`${p}: canonical and og:url use the new main address (not on the 404 page)`, () => {
      const path = p === "index" ? "/" : "/" + p;
      if (p === "404") { expect(t).toContain('name="robots" content="noindex"'); expect(t).not.toContain("canonical"); return; }
      expect(t).toContain(`<link rel="canonical" href="${HOST}${path}">`);
      expect(t).toContain(`<meta property="og:url" content="${HOST}${path}">`);
    });
    test(`${p}: static and self-contained (no inline script or style, no handlers, no third-party request, no form)`, () => {
      for (const m of t.matchAll(/<script\b([^>]*)>/g)) expect(m[1]).toMatch(/src="\/(theme|site)\.js\?v=\d+"|type="application\/ld\+json"/);
      expect(t).not.toMatch(/<style\b/);
      expect(t).not.toMatch(/\sstyle=/);
      expect(t).not.toMatch(/\son[a-z]+=/);
      for (const m of t.matchAll(/\b(?:href|src|action)="([^"]*)"/g)) {
        const u = m[1]!;
        if (/^https?:/.test(u)) expect(u === "https://console.townhall-records.com/" || new URL(u).host === "hoa.townhall-records.com", u).toBe(true); // 0.5.1: the one console link is also allowed
        else expect(u).toMatch(/^(\/(?!\/)|#|tel:|mailto:)/);
      }
      expect(t).not.toMatch(/<(iframe|form|input|textarea|select|object|embed)\b/);
      expect(t).not.toContain("@import");
    });
    test(`${p}: every image has alt and a size; header and footer links; one nav`, () => {
      for (const m of t.matchAll(/<img\b[^>]*>/g)) { expect(m[0]).toMatch(/\balt="/); expect(m[0]).toMatch(/\bwidth="\d+"/); }
      for (const h of ["/privacy", "/terms", "/contact", "/"]) expect(t).toContain(`href="${h}"`);
      if (p !== "404") expect(t).toContain('aria-label="Main"');
    });
    test(`${p}: operator line; no sign-in, sign-up, payment or agree button; no checkbox`, () => {
      expect(v).toContain("Townhall Records is software owned by IT Services by Rajat Agarwal, a sole proprietorship in India.");
      // no such link or button; a sentence saying "there is no sign-in yet" is fine
      for (const m of t.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
        if (m[1] === "a" && /\bhref="https:\/\/console\.townhall-records\.com\/"/.test(m[2]!) && visible(m[3]!).trim() === "Log in") continue; // 0.5.1: the one allowed sign-in link, to the console only
        expect(visible(m[3]!)).not.toMatch(/\b(sign[- ]?in|sign[- ]?up|log[- ]?in|register|buy|pay now|checkout|subscribe|start free)\b/i);
      }
      expect(t).not.toMatch(/type="(checkbox|radio|submit)"/);
      for (const m of t.matchAll(/<button\b[^>]*>/g)) expect(m[0]).toMatch(/id="(themebtn|menubtn)"/); // the only buttons are Dark / Light and Menu
      expect(v).not.toMatch(/\b(I agree|Agree and continue)\b/);
    });
    test(`${p}: US HOA words only; nothing aimed at India or other countries`, () => {
      expect(v).not.toMatch(/\b(AOAs?|RWAs?|housing societ\w*|societ(y|ies)|flats?|bye-laws?|Outside India|regional rule sets?|GST|rupees?|INR|Hindi)\b/i);
      expect(v).not.toMatch(/\bRs\b\.? ?\d|₹/);
      const noIndiaOk = v.replace("a sole proprietorship in India", "").replace("India's Digital Personal Data Protection Act", "").replace("The number is in India", "");
      expect(noIndiaOk).not.toMatch(/\bIndia(n)?\b/);
      expect(t.replace(MARK, "")).not.toMatch(/[ऀ-ॿ]/); // no Devanagari except the one approved hidden mark
    });
  }
  test("the approved hidden mark is the only Devanagari anywhere in site/", () => {
    for (const f of TEXT_FILES()) expect(raw(f).replace(MARK, "")).not.toMatch(/[ऀ-ॿ]/);
  });
  test("rupee text only on the India pages, and only the DEC-P06-012 figures; no 'USD n', no old host in any file in site/", () => {
    // DEC-P06-012 (owner, 12 Dec 2026: "1 USD = 90 INR"): the India (rwa) pages show the rupee figures of DEC-P06-009.
    // Every other site file stays rupee-free.
    for (const f of TEXT_FILES()) {
      const t = raw(f);
      const indiaPage = /(^|[\\/])rwa[\\/]|^rwa/.test(f) || f.includes("rwa");
      if (!indiaPage) expect(t).not.toMatch(/\bRs\b\.? ?\d|₹|\bINR\b/);
      expect(t).not.toMatch(/\bUSD ?\d/);
      expect(t).not.toMatch(/https:\/\/(www\.)?townhall-records\.com/);
    }
  });
});

describe("not open yet, with 'will', on the home page, every product page and pricing", () => {
  for (const p of ["index", ...PRODUCT_PAGES, "pricing", ...STATE_PAGES]) {
    test(`${p}: says "Not open to the public yet." and uses "will"`, () => {
      const v = visible(read(p + ".html"));
      expect(v).toContain("Not open to the public yet.");
      expect(v).toMatch(/\bwill\b/);
      expect(v).not.toMatch(/\b(try it now|works today|available now|get started now|start free)\b/i);
    });
  }
  test("the home page hero opens with the notice", () => expect(read("index.html")).toMatch(/<section class="hero">[\s\S]*?<p class="soon"><span><b>Not open to the public yet\.<\/b>/));
  test("the primary button is 'Talk to us' and goes to the contact page", () => {
    for (const p of ALL_PAGES.filter((x) => x !== "404")) expect(read(p + ".html")).toContain('<a class="btn" href="/contact">Talk to us</a>');
  });
});

describe("products: four, each its own, each with a logo, a price and the owner's words", () => {
  const names: Record<string, string> = { "voter-list": "Voter List", attendance: "Attendance and Quorum", meetings: "Meetings", elections: "Elections" };
  // DEC-P06-011 (owner "PRICING IS APPROVED"): the offer each product card and page shows (the packs; Meetings and Elections only with the Voter List).
  const price: Record<string, [string, string]> = { "voter-list": ["$19", "per list"], attendance: ["+$9", "to the Voter List"], meetings: ["from $33.50", "per meeting, with the Voter List and Attendance"], elections: ["from $48.50", "per election, with the Voter List and Attendance"] };
  const logo: Record<string, string> = { "voter-list": "/logo-voter-list.svg", attendance: "/logo-attendance.svg", meetings: "/logo-meetings.svg", elections: "/logo-elections.svg" };
  for (const p of PRODUCT_PAGES) {
    test(`${p}: name, logo, both prices, start-with-any-one line, bylaws and attorney line, payee`, () => {
      const t = read(p + ".html"), v = visible(t);
      expect(t).toContain(`<h1>${names[p]}</h1>`);
      expect(t).toContain(`src="${logo[p]}"`);
      const [a, unit] = price[p]!;
      expect(v).toContain(`${a} ${unit}`);
      expect(v).not.toMatch(/\$(38|59|78|99|118|198)\b/);
      expect(v).toMatch(/sold (only )?with the Voter List/); // DEC-P06-011: Meetings and Elections are sold only with the Voter List
      expect(v).toContain("Bylaws, CC&Rs and state law have the last word");
      expect(v).toContain("check with the association's attorney");
      expect(v).toContain("Payments will be taken by IT Services by Rajat Agarwal through Razorpay.");
    });
  }
  test("the home page has one card per product, with its logo and a link to its page", () => {
    const t = read("index.html");
    for (const p of PRODUCT_PAGES) { expect(t).toContain(`href="/${p}"`); expect(t).toContain(`src="${logo[p]}"`); expect(visible(t)).toContain(names[p]!); }
    expect(t.split('class="card pcard ').length - 1).toBe(4);
  });
});

describe("prices: US dollars only, per use, the owner's table", () => {
  const home = visible(read("index.html")), pr = visible(read("pricing.html"));
  test("home shows the first-tier prices, the bundle and the larger tiers", () => {
    for (const s of ["$19 per list", "+$9 to the Voter List", "from $33.50 per meeting", "from $48.50 per election", "$68"]) expect(home).toContain(s);
    expect(home).not.toContain("301 to 1,000 homes, double each price");
  });
  test("pricing shows both columns, the bundle, and over 1,000 homes", () => {
    for (const s of ["$19", "$28", "$33.50", "$48.50", "$68", "Most popular", "Upgrades: pay only the difference", "No subscription", "These are the prices for when it opens", "US dollars"]) expect(pr).toContain(s);
    expect(pr).not.toContain("Up to 300 homes");
    expect(pr).not.toContain("301 to 1,000 homes");
    expect(pr).toContain("Payments will be taken by IT Services by Rajat Agarwal through Razorpay.");
  });
  test("every dollar amount anywhere on the site is one of the owner's", () => {
    // DEC-P06-011 (0.8.2): the approved pack amounts, the Attendance add-on 9, and the Meetings and Elections list prices 39 and 69 (shown as "alone" or crossed out).
    const ok = new Set(["19", "9", "28", "33.50", "48.50", "68", "67", "97", "136", "39", "69"]);
    for (const p of ALL_PAGES) for (const m of visible(read(p + ".html")).matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)) expect(ok.has(m[1]!)).toBe(true);
    for (const m of read("llms.txt").matchAll(/\$(\d[\d,]*(?:\.\d+)?)/g)) expect(ok.has(m[1]!)).toBe(true);
  });
});

describe("contact details: only the two the owner gave", () => {
  test("phone +91 96503 97480 and grievance@townhall-records.com; no other e-mail, no other phone", () => {
    for (const p of ALL_PAGES) {
      const t = read(p + ".html");
      for (const m of t.matchAll(/mailto:([^"]+)"/g)) expect(m[1]).toBe("grievance@townhall-records.com");
      for (const m of t.matchAll(/tel:([^"]+)"/g)) expect(m[1]).toBe("+919650397480");
      for (const m of t.matchAll(/[\w.+*-]+@[\w-]+(\.[\w-]+)+/g)) expect(m[0] === "grievance@townhall-records.com" || m[0].includes("*")).toBe(true); // the hidden sample in the terms has *
    }
    const c = visible(read("contact.html"));
    expect(c).toContain("(+91) 96503 97480"); expect(c).toContain("grievance@townhall-records.com");
  });
});

describe("logos: one family", () => {
  const files = ["logo-voter-list.svg", "logo-attendance.svg", "logo-meetings.svg", "logo-elections.svg"];
  const L = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!; };
  const cr = (a: string, b: string) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  test("same grid, stroke weight, caps and joins; no text; an accessible name; four different colours", () => {
    const colours = new Set<string>();
    for (const f of files) {
      const t = read(f);
      expect(t).toContain('viewBox="0 0 48 48"'); expect(t).toContain('stroke-width="3"'); expect(t).toContain('stroke-linecap="round"'); expect(t).toContain('stroke-linejoin="round"');
      expect(t).not.toMatch(/<text|<image|<script|<style|font-family/);
      expect(t).toMatch(/role="img" aria-label="[^"]+"/);
      const c = /stroke="(#[0-9A-Fa-f]{6})"/.exec(t)?.[1]; expect(c).toBeTruthy(); colours.add(c!.toUpperCase());
      for (const m of t.matchAll(/stroke-width="(\d+)"/g)) expect(["3", "4"]).toContain(m[1]!); // 4 only for the round dots in the voter list
    }
    expect(colours.size).toBe(4);
  });
  test("each logo colour reads on light and dark card backgrounds (non-text contrast 3:1)", () => {
    for (const f of files) { const c = /stroke="(#[0-9A-Fa-f]{6})"/.exec(read(f))![1]!; expect(cr(c, "#FFFFFF")).toBeGreaterThanOrEqual(3); expect(cr(c, "#162131")).toBeGreaterThanOrEqual(3); }
  });
  test("the Townhall Records mark is still there", () => expect(read("logo-mark.svg")).toContain('aria-label="Townhall"'));
});

describe("colours and behaviour", () => {
  const css = read("site.css");
  const L = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!; };
  const cr = (a: string, b: string) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):(#[0-9A-Fa-f]{6})\b/g)].map((m) => [m[1]!, m[2]!]));
  const light = tokens(/:root\{\s*--bg:[^}]*\}/.exec(css)![0]);
  const dark = tokens(/:root\[data-theme=dark\]\{[^}]*\}/.exec(css)![0]);
  const pairs: Array<[string, string]> = [["ink", "bg"], ["ink", "paper"], ["muted", "bg"], ["muted", "paper"], ["muted", "tint"], ["link", "bg"], ["link", "paper"], ["brass", "bg"], ["brass", "paper"], ["brass", "tint"], ["green", "paper"], ["on-action", "action"], ["band-muted", "band"], ["on-band", "band"], ["band-gold", "band"], ["band-btn-on", "band-btn"]];
  for (const [name, set] of [["light", light], ["dark", dark]] as const) {
    test(`${name}: every text colour pair is at least 4.5:1`, () => {
      expect(Object.keys(set).length).toBeGreaterThan(15);
      for (const [a, b] of pairs) { expect(set[a]).toBeTruthy(); expect(set[b]).toBeTruthy(); expect(cr(set[a]!, set[b]!), `${name} ${a} on ${b}`).toBeGreaterThanOrEqual(4.5); }
    });
  }
  test("visible focus outline; reduced motion respected; the Dark choice stays on this device and sends nothing", () => {
    expect(css).toContain(":focus-visible{outline:3px solid");
    expect(css).toContain("prefers-reduced-motion");
    expect(read("theme.js")).toContain('"th-theme"');
    expect(read("site.js")).toContain('"th-theme"');
    for (const f of ["theme.js", "site.js"]) expect(read(f)).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|document\.cookie|https?:\/\//);
  });
  test("rules against sideways scroll at 360px: images shrink, long words wrap, grids use min()", () => {
    expect(css).toContain("img,svg{max-width:100%}"); expect(css).toContain("overflow-wrap:anywhere"); expect(css).toContain("minmax(min(100%,");
  });
  test("no web fonts and no remote URL in the stylesheet", () => { expect(css).not.toMatch(/@font-face|url\(|https?:\/\//); });
});

describe("headers: security headers are not loosened", () => {
  const h = read("_headers");
  test("the global block keeps every header", () => {
    for (const s of ["X-Content-Type-Options: nosniff", "Referrer-Policy: strict-origin-when-cross-origin", "X-Frame-Options: DENY", "Permissions-Policy: camera=(), microphone=(), geolocation=()",
      "default-src 'self'", "img-src 'self' data:", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"]) expect(h).toContain(s);
    expect(h).not.toMatch(/unsafe-eval|script-src[^\n]*unsafe|default-src[^\n]*\*|https?:\/\/[^\s;]+/);
  });
});

describe("the new main address and the version", () => {
  test("the sitemap lists the sixteen indexable pages (eleven older, five state pages) on hoa.townhall-records.com and not the 404", () => {
    const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(["", "voter-list", "attendance", "meetings", "elections", "how-it-works", "for-hoa-boards", "pricing", "contact", "privacy", "terms", ...STATE_PAGES].map((p) => `${HOST}/${p}`).sort());
  });
  test("the JSON-LD on the home page points at the new host and the United States", () => {
    const m = [...read("index.html").matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((x) => JSON.parse(x[1]!));
    expect(m.length).toBe(2);
    for (const j of m) expect(j.url).toBe(HOST + "/");
    expect(m[0].areaServed).toBe("US");
  });
  test("the 0.4.0 records still say how the old forwarding worked (Page Rules, 302) and name the hoa host", () => {
    const cl = readFileSync(join(root, "CHANGELOG.md"), "utf8"), dn = readFileSync(join(root, "docs", "DEPLOY-NOTES.md"), "utf8");
    expect(cl).toMatch(/## 0\.4\.0 .*not deployed/);
    expect(cl).toContain("hoa.townhall-records.com");
    for (const d of [cl, dn]) { expect(d).toMatch(/Page Rules?/); expect(d).toContain("302"); expect(d).toContain("hoa.townhall-records.com"); }
  });
});

describe("audience pages: the American HOA words and the careful law line", () => {
  test("the boards page names the roles and the events, and does not promise compliance", () => {
    const v = visible(read("for-hoa-boards.html"));
    for (const s of ["Board president", "Secretary", "Property manager", "Inspector of elections", "annual meetings", "special meetings", "board elections", "CC&Rs", "bylaws", "quorum", "secret ballot", "proxies"]) expect(v.toLowerCase()).toContain(s.toLowerCase());
    expect(v).toContain("does not promise that any meeting or election meets a particular state's law");
  });
  test("no certifications, customer numbers, testimonials, savings, deadlines, or working without internet, on any page", () => {
    for (const p of ALL_PAGES) expect(visible(read(p + ".html"))).not.toMatch(/\b(without (any )?internet|no internet|SOC ?2|CCPA|HIPAA|certified|trusted by|testimonial|guarantee[sd]?|compliant with|\d[\d,]* (associations|customers|communities) (use|trust|rely)|save[sd]? \$)\b/i);
  });
  test("the new pages never use the word 'your', except the two owner-approved phrases: the not-legal-advice line on a state page and the Your state heading on the hoa home page", () => {
    for (const p of ALL_PAGES.filter((x) => x !== "terms" && x !== "privacy")) {
      let v = visible(read(p + ".html")).split(LEGAL_LINE).join("");
      if (p === "index") v = v.replace("Your state", "");
      expect(v, p).not.toMatch(/\byour\b/i);
    }
  });
});

describe("terms and privacy: every term and right kept; only the vocabulary changed", () => {
  const terms = visible(read("terms.html")), priv = visible(read("privacy.html"));
  test("terms: the intro, all nine terms and the closing line", () => {
    for (const s of ["The four products are not open to the public yet. When they open, by using Townhall Records you agree to the following.",
      "1. Everything is recorded.", "2. Who can see it.", "3. Secret ballots stay secret.", "4. Personal details.", "5. The records are permanent.", "6. Your duties.", "7. Software only.", "8. How it performs.", "9. The full record.",
      "tamper-evident record", "when an association, a court or a law-enforcement authority lawfully asks for them", "THAT your home voted", "WHAT you voted", "receipt code that proves your ballot is counted without revealing your choice",
      "If the association turns it on, the Attendance Monitor may take your photo, with your agreement", "You may refuse the photo and ask for the Organizer's alternative", "The Grievance Officer for personal data is Rajat Agarwal", "he answers within 30 days",
      "cannot be edited or deleted by anyone, including the platform owner", "do not try to vote more than once for a home or for a home that is not yours", "we do not coordinate with any government authority",
      "The association and its Organizer are responsible for their bylaws, notices, rules, results", "The service is provided as it is.", "is not liable for any loss arising from an association's meeting, election or dispute",
      "Anyone can download it and save it as a PDF.", "By using Townhall Records you confirm that you have read and accept these terms."]) expect(terms).toContain(s);
    expect(terms).not.toMatch(/\b(society|societies|flat|flats|bye-laws?)\b/i);
  });
  test("privacy: every promise and right, the grievance officer, and the India and GDPR design statement as it was", () => {
    for (const s of [/* 29 Dec 2026: owner approved new wording for the activity log */ "Names, e-mails and phone numbers are hidden as **** on every public page and public PDF. The Organizer's activity log shows e-mail addresses and network (IP) addresses in full.", "Full details appear only on the working screen of the person doing a check, only while doing it.",
      /* 29 Dec 2026: owner approved new wording for the activity log */ "Private details are erased on request or after one year, except voter records in the Voter List and the activity log, which are kept with no end date.", "No advertising trackers. We never sell data.", "can be downloaded by anyone and saved as a PDF.",
      "You can ask what we hold about you, ask us to correct or erase it, or withdraw consent.", "We acknowledge a request within 3 days and answer within 30 days.", "Grievance Officer", "Rajat Agarwal, IT Services by Rajat Agarwal.",
      "Townhall Records is designed around India's Digital Personal Data Protection Act and the GDPR.", "Your association decides its own rules; we provide software only."]) expect(priv).toContain(s);
    expect(priv).not.toMatch(/\b(society|societies|flat|flats)\b/i);
  });
});

describe("the authoring helper writes only the html pages", () => {
  test("scripts/make-site.ts has one write, to site/<page>.html, and no header, robots or app-asset rewrite", () => {
    const g = readFileSync(join(root, "scripts", "make-site.ts"), "utf8");
    expect(g).not.toMatch(/copyFileSync|writeFileSync\("site\/(_headers|robots|llms|sitemap|health|version)/);
    expect([...g.matchAll(/writeFileSync\(([^,]+),/g)].map((m) => m[1])).toEqual(["`site/${p.file}`"]);
  });
});
