// Authoring helper for the Townhall Records HOME site (site/*.html, served at home.townhall-records.com, website 0.7.0): one header, one footer, one template for all 11 pages.
// The 0.4.0 American-HOA pages are NOT made by this script any more: they are frozen files in site/hoa/ (served at hoa.townhall-records.com by functions/_middleware.js).
// Run from the repo root:  bun scripts/make-site.ts
// The deployed site is the committed files in site/ (plain static files, no build step at deploy time).
// This script writes ONLY the eleven .html pages. It never touches _headers, _redirects, health.json, version.json,
// llms.txt, robots.txt, sitemap.xml, the CSS, the JS or the logos.
import { writeFileSync } from "node:fs";

const HOST = "https://home.townhall-records.com";
const VERSION = "0.9.0";
const CONSOLE = "https://console.townhall-records.com/";
const LOGIN = `<a class="btn ghost login" href="${CONSOLE}">Log in</a>`;
const HOA_SITE = "https://hoa.townhall-records.com/", STRATA_SITE = "https://strata.townhall-records.com/", RWA_SITE = "https://rwa.townhall-records.com/";
const PHONE = "(+91) 96503 97480", TEL = "+919650397480";
const MAIL = "grievance@townhall-records.com";
const OWNER = "IT Services by Rajat Agarwal";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>'; // approved mark, pinned by apps/api/test/mark139.test.ts

type Prod = { slug: string; name: string; full: string; logo: string; cls: string; line: string; unit: string; per: string };
const PRODUCTS: Prod[] = [
  { slug: "voter-list", name: "Voter List", full: "Voter List Management", logo: "/logo-voter-list.svg", cls: "p-voter", line: "Keep one correct list of who may vote.", unit: "per list", per: "list" },
  { slug: "attendance", name: "Attendance and Quorum", full: "Attendance Management", logo: "/logo-attendance.svg", cls: "p-attend", line: "Check members in and count the quorum as it happens.", unit: "per meeting", per: "meeting" },
  { slug: "meetings", name: "Meetings", full: "Meeting Management", logo: "/logo-meetings.svg", cls: "p-meet", line: "Take up each agenda item and vote on it, with the result on record.", unit: "per meeting", per: "meeting" },
  { slug: "elections", name: "Elections", full: "Election Management", logo: "/logo-elections.svg", cls: "p-elect", line: "Run a board election by the association's own rules.", unit: "per election", per: "election" },
];
// DEC-P06-011 (owner "PRICING IS APPROVED", 12 Dec 2026): one price scheme on every site page. USD per event.
// price = what the pack costs; list = the same products bought one by one (the crossed-out price).
const PACKS = [
  { name: "Voter List", price: 19, list: 19, star: true },
  { name: "Voter List + Attendance", price: 28, list: 28, star: false },
  { name: "Voter List + Attendance + Meetings", price: 33.5, list: 67, star: false },
  { name: "Voter List + Attendance + Elections", price: 48.5, list: 97, star: false },
  { name: "All four", price: 68, list: 136, star: false },
];
// The price each product card shows, from the packs above (DEC-P06-011). Meetings and Elections are sold only in packs.
const OFFER: Record<string, { price: string; unit: string }> = {
  "voter-list": { price: "$19", unit: "per list" },
  attendance: { price: "+$9", unit: "to the Voter List" },
  meetings: { price: "from $33.50", unit: "per meeting, with the Voter List and Attendance" },
  elections: { price: "from $48.50", unit: "per election, with the Voter List and Attendance" },
};
const NOT_OPEN = "Not open to the public yet.";
const PAY = `All payments will be made in Moneypenny Credits, paid to ${OWNER} through its Razorpay account.`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
// Whole dollars print without cents; 33.5 prints as $33.50 (DEC-P06-011 pack prices).
const money = (n: number) => "$" + (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2));

const NAV: Array<[string, string, string]> = [["/#products", "Products", ""], [HOA_SITE, "HOA (USA)", ""], [RWA_SITE, "RWA (India)", ""], [STRATA_SITE, "Strata (Australia)", ""], ["/how-it-works", "How it works", "how-it-works"], ["/pricing", "Pricing", "pricing"]];

const header = (cur: string, bare = false) => `<header class="top"><div class="wrap"><a class="brand" href="/"><img src="/logo-mark.svg" alt="" width="38" height="38"><span>Townhall Records<small>A must for every housing society and association (HOA / RWA / Strata)</small></span></a>${bare ? "" : `
<button type="button" class="menubtn" id="menubtn" aria-expanded="false" aria-controls="mainnav">Menu</button>
<nav id="mainnav" aria-label="Main">${NAV.map(([h, t, k]) => `<a class="nl" href="${h}"${k && k === cur ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<button type="button" class="themebtn" id="themebtn" aria-pressed="false"><i aria-hidden="true"></i><span>Dark</span></button><a class="btn" href="/contact">Talk to us</a></nav>`}${LOGIN}</div></header>`;

const footer = () => `<footer class="foot"><div class="wrap"><div class="cols">
<div><div class="brandline"><img src="/logo-mark.svg" alt="" width="32" height="32"><span>Townhall Records</span></div><p>Meetings, voter lists and elections for associations in the USA, Canada, Australia, Singapore, British Columbia and India. ${NOT_OPEN}</p></div>
<div><h2>Products</h2><ul>${PRODUCTS.map((p) => `<li><a href="/${p.slug}"><img src="${p.logo}" alt="" width="22" height="22">${p.name}</a></li>`).join("")}</ul></div>
<div><h2>This site</h2><ul><li><a href="/">Home</a></li><li><a href="${HOA_SITE}">HOA (USA)</a></li><li><a href="${RWA_SITE}">RWA (India)</a></li><li><a href="${STRATA_SITE}">Strata (Australia)</a></li><li><a href="/how-it-works">How it works</a></li><li><a href="/pricing">Pricing</a></li><li><a href="/contact">Contact</a></li></ul></div>
<div><h2>Legal</h2><ul><li><a href="/privacy">Data and privacy</a></li><li><a href="/terms">Terms</a></li></ul></div>
</div><div class="legalline"><span>Townhall Records is software owned by ${OWNER}, a sole proprietorship in India.</span><span>&copy; 2026 Rajat Agarwal. All rights reserved.</span><span>Website version ${VERSION}</span></div></div></footer>`;

type Page = { file: string; path: string; title: string; desc: string; cur?: string; body: string; extraHead?: string; noindex?: boolean; bare?: boolean };
const render = (p: Page) => `<!doctype html>
<html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.title}</title>
<meta name="description" content="${esc(p.desc)}">${p.noindex ? '<meta name="robots" content="noindex">' : ""}
<meta name="theme-color" content="#F6F3EA" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0E1520" media="(prefers-color-scheme: dark)"><meta name="color-scheme" content="light dark">${p.noindex ? "" : `
<link rel="canonical" href="${HOST}${p.path}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Townhall Records"><meta property="og:title" content="${p.title}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:url" content="${HOST}${p.path}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${p.title}"><meta name="twitter:description" content="${esc(p.desc)}">`}
<link rel="icon" href="/logo-mark.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css?v=12"><script src="/theme.js?v=1"></script>${p.extraHead ?? ""}
</head><body>${MARK}
<a class="skip" href="#main">Skip to the content</a>
${header(p.cur ?? "", p.bare)}
<main id="main">
${p.body}
</main>
${footer()}
<script src="/site.js?v=1" defer></script>
</body></html>
`;

const band = (h: string, text: string) => `<section class="band"><div class="wrap"><h2>${h}</h2><p>${text}</p>
<a class="tel" href="tel:${TEL}">${PHONE}</a><br><p><a class="mail" href="mailto:${MAIL}">${MAIL}</a></p>
<a class="btn" href="/contact">Talk to us</a></div></section>`;

const soon = (t = "This page describes how it will work when it opens.") => `<p class="soon"><span><b>${NOT_OPEN}</b> ${t}</span></p>`;

const icon = (p: Prod, big = false) => `<span class="ico ${p.cls}"><img src="${p.logo}" alt="" width="${big ? 44 : 34}" height="${big ? 44 : 34}"></span>`;

const prodCards = () => `<div class="grid g4">${PRODUCTS.map((p) => `<article class="card pcard ${p.cls}">${icon(p)}<span class="tag">Not open yet</span><h3>${p.name}</h3><p>${p.line}</p><div class="pr">${OFFER[p.slug]!.price} <small>${OFFER[p.slug]!.unit}</small></div><a class="more" href="/${p.slug}" aria-label="Learn more about ${p.name}">Learn more &rarr;</a></article>`).join("")}</div>`;

const RECORD = `<aside class="rec" aria-label="A sample record, for illustration">
<div class="hd">Annual meeting <span>Sample record</span></div>
<ol>
<li><time>10:02:14</time><div><b>Rules published</b><br>The bylaws and voting rules, set before anyone votes</div></li>
<li><time>10:31:48</time><div><b>Home 204 checked in</b><br>By the Attendance Monitor<span class="ok">&#10003; Verified at the door</span></div></li>
<li><time>10:36:05</time><div><b>Quorum reached</b><br>41 of 60 homes present<span class="ok">&#10003; Counted by the software</span></div></li>
<li><time>10:52:20</time><div><b>Voting opened</b><br>Secret ballot, one vote per home</div></li>
<li><time>11:10:09</time><div><b>Count complete. Report signed.</b><br>Open to every member<span class="ok">&#10003; Anyone can check it</span></div></li>
</ol>
<div class="ft">An illustration. On a real record, names appear as <b>****</b>. Dates and times never do.</div></aside>`;

const STEPS: Array<[string, string]> = [
  ["Rules", "The association's bylaws and voting rules will be fixed before anyone votes."],
  ["Attendance", "Each person will be checked in by an officer, with paper or on a phone."],
  ["Quorum", "Who is present will be counted and shown live."],
  ["Vote", "On a phone, on paper, or both."],
  ["Count", "The software will count. Nobody counts by hand."],
  ["Publish", "The complete record will go live as soon as the event ends."],
];
const stepCards = () => `<div class="grid g3">${STEPS.map(([a, b], i) => `<div class="card step"><span class="n" aria-hidden="true">${i + 1}</span><h3>${a}</h3><p>${b}</p></div>`).join("")}</div>`;

const LAW = "The association's own bylaws and governing documents, and the law where it is, have the last word. Rules for meetings and elections differ from country to country and place to place, so boards should check with the association's lawyer. Townhall Records is software only; it does not promise that any meeting or election meets a particular law.";

const MARKETS: Array<{ places: string; line: string; url: string; cta: string; live?: boolean }> = [
  { places: "USA and Canada", line: "Homeowners associations (HOAs).", url: HOA_SITE, cta: "Go to the USA and Canada site" },
  { places: "Australia, Singapore and British Columbia", line: "Strata schemes and strata corporations.", url: STRATA_SITE, cta: "Go to the strata site", live: true },
  { places: "India", line: "Resident welfare associations (RWAs) and housing societies.", url: RWA_SITE, cta: "Go to the India site", live: true },
];

const pages: Page[] = [];

// ------------------------------------------------------------------ home
const D_HOME = "Townhall Records is built to help associations in the USA, Canada, Australia, Singapore, British Columbia and India with the voter list, attendance and quorum, meetings and elections, on paper, online, or both. Not open to the public yet. When it opens, every entry will be dated and timed, with no subscription: pay per use, from $19, in US dollars.";
pages.push({ file: "index.html", path: "/", title: "Townhall Records | Voter list, quorum, meetings and elections for associations", desc: D_HOME, cur: "",
  extraHead: `\n<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: "Townhall Records", url: HOST + "/", logo: HOST + "/logo-mark.svg", parentOrganization: { "@type": "Organization", name: OWNER }, description: D_HOME, areaServed: ["US", "CA", "AU", "SG", "IN"], contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: "+91-9650397480", email: MAIL, availableLanguage: ["en"] } })}</script>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "Townhall Records", url: HOST + "/", inLanguage: "en-US", publisher: { "@type": "Organization", name: OWNER } })}</script>`,
  body: `<section class="hero"><div class="wrap"><div>
<div class="kicker">One product for every country</div>
${soon("This site describes how Townhall Records will work when it opens.")}
<h1>A credible, dated and complete record <em>for the association</em></h1>
<p class="lead">Townhall Records is built to give an association a date-and-time stamped process it can show and audit: voter list, attendance, meetings and elections. On paper, online, or both.</p>
<div class="row"><a class="btn" href="/contact">Talk to us</a><a class="btn ghost" href="#markets">Choose a site</a></div></div>
${RECORD}</div></section>


<section class="s" id="trust"><div class="wrap">
<div class="kicker">A process you can show</div>
<h2>Voter list, attendance, meetings and elections, <em>on one dated record</em></h2>
<div class="grid g2">
<div class="card"><ul class="tick">
<li>Every change will be logged with the date, the time and who made it.</li>
<li>A published record cannot be edited in the app.</li>
<li>The log is signed, so tampering shows.</li>
<li>Information will be encrypted in transit and at rest.</li>
<li>Members will sign in with a code sent by e-mail, with no password.</li></ul></div>
<div class="card"><ul class="tick">
<li>No subscription and no software to buy.</li>
<li>Pay per use: per voter list, meeting or election.</li>
<li>The voter list downloads as a PDF for the association to keep.</li>
<li>The association controls the flow: it sets the rules and decides who may vote.</li></ul></div></div></div></section>

<section class="s alt" id="markets"><div class="wrap">
<div class="kicker">HOA, RWA and Strata</div>
<h2>One product. <em>A site for each market.</em></h2>
<p class="lede">The same four products will work in every market. Each country site uses that market's own words for the association and its rules. ${NOT_OPEN}</p>
<div class="grid g3">${MARKETS.map((m) => `<article class="card mcard">${m.live ? "" : '<span class="tag">Not open yet</span>'}<h3>${m.places}</h3><p>${m.line}</p><a class="more" href="${m.url}" aria-label="Open the site for ${m.places}">${m.cta} &rarr;</a></article>`).join("")}</div></div></section>

<section class="s" id="products"><div class="wrap">
<div class="kicker">Choose a product</div>
<h2>Four products. <em>Start with one.</em></h2>
<p class="lede">Start with the Voter List and add Attendance at the difference. Meetings and Elections are sold only with the Voter List. ${NOT_OPEN} The prices shown are for when it opens, per event.</p>
${prodCards()}
<p class="note">All four together for one annual meeting with a board election will be ${money(PACKS[4]!.price)}. <a href="/pricing">See all prices</a>.</p></div></section>

<section class="s alt"><div class="wrap">
<div class="kicker">Why an association needs it</div>
<h2>Most quarrels are not about the decision. <em>They are about what happened.</em></h2>
<p class="lede">Who is on the voter list? Who was present? Was there a quorum? What was the vote? Which bylaw applied? Where is the paper? Townhall Records will answer these before anyone has to ask.</p>
<div class="grid g4">
<div class="card"><h3>Fewer disputes</h3><p class="muted">What happened will be written down, with the date and time, so there is less to argue about.</p></div>
<div class="card"><h3>A list that stays correct</h3><p class="muted">The voter list will be updated in one place, so everyone works from the same list.</p></div>
<div class="card"><h3>Decisions nobody can quietly change</h3><p class="muted">Once the event ends, the record will be published. It cannot be quietly rewritten.</p></div>
<div class="card"><h3>Work done by the software</h3><p class="muted">Check-in, quorum and the count will be done by the software, not by hand.</p></div></div></div></section>

<section class="s" id="ballots"><div class="wrap">
<div class="kicker">On paper, online, or both</div>
<h2>Paper in the room. Phone from home. <em>Or both in one meeting.</em></h2>
<p class="lede">Some members like paper. Some will only use a phone. All of it will go on the same record.</p>
<div class="grid g3 split">
<div class="card"><h3>On paper</h3><p class="muted">Members will attend and vote on paper, as they always have. Officers will enter each ballot into the record, and the count will include them. The paper stays as a second proof.</p></div>
<div class="card"><h3>Online</h3><p class="muted">Members will attend and vote on their own phones. Nothing to print, nothing to carry, nothing to count by hand.</p></div>
<div class="card"><h3>Both together</h3><p class="muted">Some members can be in the room and some at home, in the same meeting or election. One record, one count.</p></div></div></div></section>

<section class="s alt" id="rules"><div class="wrap">
<div class="kicker">The association's own rules</div>
<h2>The association sets the rules <em>before the event</em></h2>
<p class="lede">Notice, quorum, majorities, proxies, who may vote: these differ from one association to the next. Townhall Records will let the association set its rules before the event starts.</p>
<div class="grid g2">
<div class="card"><ul class="tick">
<li>The association will set the rules before the event starts.</li>
<li>Its own bylaws and governing documents will always have the last word.</li>
<li>For annual meetings, special meetings and elections.</li></ul></div>
<div class="card"><h3>Software only</h3><p class="muted">Townhall Records does not run, supervise or take part in any meeting, election or dispute of an association. The association and its board stay in charge.</p></div></div>
<p class="note">${LAW} How much weight a record carries in a dispute depends on the bylaws and the law where the association is.</p></div></section>

<section class="s"><div class="wrap">
<div class="kicker">Dated and verified</div>
<h2>Dated. Verified. <em>Impossible to quietly rewrite.</em></h2>
<div class="grid g2">
<div class="card"><ul class="tick">
<li>Every entry will carry the date and time it happened.</li>
<li>Verification will sit beside the entry: who checked, how, and when.</li>
<li>The full record will be published when the event ends.</li>
<li>Any member will be able to download it and read every step.</li>
<li>Once published, it will not be quietly rewritable.</li></ul></div>
<div class="card"><h3>Voting is secret</h3><p class="muted">A home will be recorded as having voted, never what it voted. Each online voter will get a receipt code that proves the ballot was counted without showing the choice. <a href="/privacy">Data and privacy</a></p></div></div></div></section>

<section class="s alt" id="how"><div class="wrap">
<div class="kicker">How it works</div>
<h2>Six steps, <em>in the order of the real room</em></h2>
<p class="lede">When it opens, it will follow the order a meeting already follows, so nobody has to learn a new way of doing things.</p>
${stepCards()}
<p class="mt"><a class="btn ghost" href="/how-it-works">More about how it works</a></p></div></section>

<section class="s" id="price"><div class="wrap">
<div class="kicker">Price</div>
<h2>No software to buy. No subscription. <em>Pay per use.</em></h2>
<p class="lede">These are the prices for when it opens, in US dollars, per event. ${NOT_OPEN}</p>
<div class="grid g4">${PRODUCTS.map((p) => `<div class="card ${p.cls}">${icon(p)}<h3>${p.name}</h3><div class="price">${OFFER[p.slug]!.price} <small>${OFFER[p.slug]!.unit}</small></div></div>`).join("")}</div>
<div class="card pbig gap"><h3>All four together</h3><div class="price">${money(PACKS[4]!.price)} <small>for one annual meeting with a board election</small></div></div>
<p class="note">Meetings and Elections are sold only with the Voter List. Upgrades pay only the difference. <a href="/pricing">See the full price list</a>. ${PAY}</p></div></section>
${band("Not open to the public yet. <em>Built to help the association.</em>", "Talk to us about a first meeting or election for the association.")}` });

// ------------------------------------------------------------------ product pages
type PD = { intro: string; does: string[]; steps: Array<[string, string]>; note: string; others: string };
const PD: Record<string, PD> = {
  "voter-list": {
    intro: "The voter list is the list of members and homes that may take part in a vote. Voter List will keep it in one place, so everyone works from the same list.",
    does: ["The list will be kept in one place and updated as members change.", "It will be used on paper in the room and online on the phone.", "Every change will carry the date and time it was made.", "On public pages and in the PDF, names, e-mail addresses and phone numbers will show only in hidden form, partly covered with *.", "Attendance can be added for $9 more. Meetings and Elections are sold only with the Voter List."],
    steps: [["Set the rules", "The association decides who may vote, as its bylaws say."], ["Keep the list", "Members and homes will be updated in one place."], ["Use it", "The list will be used in the room on paper, or online on phones."]],
    note: "Who may vote is decided by the association's own rules and the law where it is, not by the software.", others: "Attendance and Quorum, Meetings and Elections",
  },
  attendance: {
    intro: "Attendance and Quorum will check members in and count the quorum as it happens, so the board knows at once whether a vote can go ahead.",
    does: ["Each person will be checked in by an officer, at the door with paper or from home on the phone.", "The quorum will be counted and shown live.", "Each check-in will carry the date and time, and who checked it.", "If the association turns it on, the Attendance Monitor may take a photo, only with the person's agreement. A person may refuse and ask for the Organizer's alternative. The photo is stored encrypted and is not public.", "It is added to the Voter List for $9 more."],
    steps: [["Open check-in", "Officers open check-in for the meeting."], ["Check members in", "At the door with paper, or from home on a phone."], ["Watch the quorum", "The count of who is present will be shown live."]],
    note: "Whether proxies count toward the quorum, and how many members make a quorum, is for the association's rules and the law to say. The association sets its rules before the event.", others: "the Voter List, Meetings and Elections",
  },
  meetings: {
    intro: "Meetings will take up each agenda item in turn and record the vote on it, in the room, on paper, or online, with the result on record.",
    does: ["Each agenda item will be taken up and voted on.", "Members can vote in the room, on paper, or online, in the same meeting.", "Each result will be written down with the date and time.", "The complete record will be published when the meeting ends, with personal details hidden as ****.", "For annual meetings, special meetings and committee meetings.", "It is sold only with the Voter List. Attendance can be added later."],
    steps: [["Set the agenda", "The agenda items and the voting rules are fixed first."], ["Vote item by item", "On phones, on paper, or both."], ["Publish the record", "Every result goes into one dated record."]],
    note: "Townhall Records does not run the meeting. The chair and the board do, under the bylaws.", others: "the Voter List, Attendance and Elections",
  },
  elections: {
    intro: "Elections will run a board election by the association's own rules, with secret ballots on paper, on phones, or both, and a count done by the software.",
    does: ["The association's own rules will decide how the election runs.", "Members can vote on paper, on phones, or both.", "A home will be recorded as having voted, never what it voted.", "Each online voter will get a receipt code that proves the ballot was counted without showing the choice.", "Paper ballots will be entered by officers, and the paper stays as a second proof.", "Any number of seats in one election. The software counts; nobody counts by hand.", "It is sold only with the Voter List. Attendance can be added later."],
    steps: [["Set the rules", "Seats, who may vote and how votes are counted, as the bylaws say."], ["Vote", "Secret ballot, on paper, on phones, or both."], ["Count and publish", "The software counts and the record goes live when the event ends."]],
    note: "Whether mail-in ballots or proxies are allowed is for the association's rules and the law to say. Boards should check with the association's lawyer.", others: "the Voter List, Attendance and Meetings",
  },
};
PRODUCTS.forEach((p, i) => {
  const d = PD[p.slug]!;
  const desc = `${p.name} for associations: ${p.line} ${NOT_OPEN} Will be ${OFFER[p.slug]!.price} ${OFFER[p.slug]!.unit}, pay per use, no subscription.`;
  pages.push({ file: `${p.slug}.html`, path: `/${p.slug}`, title: `${p.name} | Townhall Records`, desc, cur: "",
    body: `<section class="hero slim ${p.cls}"><div class="wrap"><div>
<div class="kicker">Product ${i + 1} of 4 &middot; ${p.full}</div>
${soon(`${p.name} will work as described here when it opens.`)}
<div class="prodhead">${icon(p, true)}<h1>${p.name}</h1></div>
<p class="lead">${d.intro}</p>
<div class="row"><a class="btn" href="/contact">Talk to us</a><a class="btn ghost" href="/pricing">See the price</a></div></div></div></section>
<section class="s"><div class="wrap ${p.cls}"><div class="grid g2">
<div class="card"><h2 class="h3like">What it will do</h2><ul class="tick">${d.does.map((x) => `<li>${x}</li>`).join("")}</ul></div>
<div class="card pbig"><div class="kicker">Price, for when it opens</div><div class="price">${OFFER[p.slug]!.price} <small>${OFFER[p.slug]!.unit}</small></div><p class="muted">Pay per use, no subscription. Meetings and Elections are sold only with the Voter List. The packs are on the <a href="/pricing">pricing page</a>. No subscription; pay per use. Prices are listed in US dollars.</p>
<p class="muted">${NOT_OPEN} ${PAY}</p></div></div>
<p class="note">${d.note} ${LAW}</p><p class="note">Homeowners associations in the USA and Canada: <a href="${HOA_SITE}">Go to the USA and Canada site</a>.</p></div></section>
<section class="s alt"><div class="wrap"><div class="kicker">How it will go</div><h2>Three simple steps</h2>
<div class="grid g3">${d.steps.map(([a, b], j) => `<div class="card step"><span class="n" aria-hidden="true">${j + 1}</span><h3>${a}</h3><p>${b}</p></div>`).join("")}</div></div></section>
<section class="s"><div class="wrap"><div class="kicker">The other three</div><h2>Start with the Voter List. <em>Add the others at the difference.</em></h2>
<p class="lede">Each of the four is its own product, sold with the Voter List. Upgrades pay only the difference.</p>
<div class="grid g3">${PRODUCTS.filter((o) => o !== p).map((o) => `<a class="card pcard ${o.cls}" href="/${o.slug}">${icon(o)}<h3>${o.name}</h3><p>${o.line}</p></a>`).join("")}</div></div></section>
${band("Talk to us about " + p.name, "Not open to the public yet. Call or write, and we will talk it through.")}` });
});

// ------------------------------------------------------------------ how it works
pages.push({ file: "how-it-works.html", path: "/how-it-works", title: "How it works | Townhall Records", cur: "how-it-works",
  desc: "How Townhall Records will work for an association when it opens: rules first, attendance, quorum, vote, count, and a dated record published when the event ends. Not open to the public yet.",
  body: `<section class="hero slim"><div class="wrap"><div><div class="kicker">How it works</div>${soon()}
<h1>Six steps, <em>in the order of the real room</em></h1>
<p class="lead">A meeting already has an order. Townhall Records will follow it, so nobody has to learn a new way of doing things.</p></div></div></section>
<section class="s"><div class="wrap">${stepCards()}</div></section>
<section class="s alt"><div class="wrap"><div class="kicker">On paper, online, or both</div><h2>One record, <em>however members take part</em></h2>
<div class="grid g3 split">
<div class="card"><h3>On paper</h3><p class="muted">Members will attend and vote on paper. Officers will enter each ballot into the record, and the count will include them. The paper stays as a second proof.</p></div>
<div class="card"><h3>Online</h3><p class="muted">Members will attend and vote on their own phones. There is nothing to print and nothing to count by hand.</p></div>
<div class="card"><h3>Both together</h3><p class="muted">Some members can be in the room and some at home, in the same meeting or election. One record, one count.</p></div></div></div></section>
<section class="s"><div class="wrap"><div class="kicker">The record</div><h2>What the record <em>will contain</em></h2>
<div class="grid g2"><div class="card"><ul class="tick">
<li>Every entry will carry the date and time it happened.</li>
<li>Verification will sit beside the entry: who checked, how, and when.</li>
<li>The complete record will be published when the event ends.</li>
<li>Any member will be able to download it and save it as a PDF.</li>
<li>Names, e-mail addresses and phone numbers will appear only in hidden form, partly covered with *.</li></ul></div>
<div class="card"><h3>Secret ballots stay secret</h3><p class="muted">For a secret ballot, a home will be recorded as having voted, and when, never what it voted. Each online voter will get a receipt code that proves the ballot was counted without showing the choice.</p></div></div></div></section>
<section class="s alt"><div class="wrap"><div class="kicker">Four products</div><h2>Use one, or <em>all four</em></h2>
<p class="lede">Start with the Voter List, and add Attendance later at the difference. Meetings and Elections are sold only with the Voter List.</p>${prodCards()}
<p class="note">${LAW}</p></div></section>
${band("Questions about how it works?", "Not open to the public yet. We are glad to talk it through.")}` });

// ------------------------------------------------------------------ pricing
const packRow = (p: { name: string; price: number; list: number; star: boolean }) => `<tr${p.star ? ' class="pick"' : ""}><th scope="row">${p.name}${p.star ? ' <span class="badge">Recommended</span>' : ""}</th><td><s class="was">${money(p.list)}</s></td><td><b>${money(p.price)}</b><small> per event</small></td></tr>`;
// DEC-P06-011 layout (owner-approved): the Voter List is the one big "Most popular" card; the others are "Add to the Voter List" cards (the owner wrote "Add to your Voter list"; see CHANGELOG 0.8.3) with the list price crossed out beside the pack price.
const packCards = () => `<div class="packs"><article class="card pbig pick"><span class="badge">Recommended</span><h3>${PACKS[0]!.name}</h3><div class="price">${money(PACKS[0]!.price)} <small>per event</small></div><p class="muted">Pay per use, no subscription.</p></article><h3 class="add-h">Add to the Voter List</h3><div class="grid g2">${PACKS.slice(1).map((p) => `<article class="card"><h3>${p.name}</h3><p>${p.list !== p.price ? `<s class="was">${money(p.list)}</s> ` : ""}<b>${money(p.price)}</b> <small>per event</small></p></article>`).join("")}</div></div>`;
pages.push({ file: "pricing.html", path: "/pricing", title: "Pricing | Townhall Records", cur: "pricing",
  desc: "Prices for when Townhall Records opens, listed in US dollars, paid in Moneypenny Credits, pay per use, no subscription: Voter List $19; with Attendance $28; with Attendance and Meetings $33.50; with Attendance and Elections $48.50; all four $68. Not open to the public yet.",
  body: `<section class="hero slim"><div class="wrap"><div><div class="kicker">Pricing</div>${soon("These are the prices for when it opens.")}
<h1>Pay per use. <em>No subscription.</em></h1>
<p class="lead">All prices are listed in US dollars, per event. All payments will be made in Moneypenny Credits. Meetings and Elections are sold only together with the Voter List. Nothing can be bought today.</p></div></div></section>
<section class="s"><div class="wrap">
${packCards()}
<p class="note">Upgrades: pay only the difference. Attendance adds $9 to the Voter List. Meetings ($39) and Elections ($69) are sold only with the Voter List.</p></div></section>
<section class="s alt"><div class="wrap"><div class="kicker">Good to know</div><h2>Simple, and <em>clear</em></h2>
<div class="grid g2"><div class="card"><ul class="tick">
<li>Prices are for when it opens. ${NOT_OPEN}</li>
<li>No software to buy and no subscription. The price is per use: per list, per meeting or per election.</li>
<li>Meetings and Elections are sold only together with the Voter List. Add Attendance later at the difference.</li>
<li>Elections: one price for one election, with any number of seats.</li></ul></div>
<div class="card"><h3>How payment will work</h3><p class="muted">${PAY} There is no payment button on this site, because nothing is open yet.</p></div></div></div></section>
${band("Questions about price?", "Larger association, or a case that does not fit the table? Call or write.")}` });

// ------------------------------------------------------------------ contact
pages.push({ file: "contact.html", path: "/contact", title: "Talk to us | Townhall Records", cur: "",
  desc: "Talk to Townhall Records about a first meeting or election for an association. Phone (+91) 96503 97480, e-mail grievance@townhall-records.com. Not open to the public yet.",
  body: `<section class="hero slim"><div class="wrap"><div><div class="kicker">Contact</div>${soon("We are happy to talk about how it will work.")}
<h1>Talk to <em>us</em></h1>
<p class="lead">Townhall Records is not open to the public yet. If the association would like to talk about a first meeting or election, or has a question about how it will work, please call or write.</p></div></div></section>
<section class="s"><div class="wrap"><div class="grid g2">
<div class="card contactbox"><h3>Phone</h3><p><a class="tel" href="tel:${TEL}">${PHONE}</a></p><p class="muted">Rajat Agarwal, ${OWNER}. The number is in India, so the country code is +91.</p></div>
<div class="card contactbox"><h3>E-mail</h3><p><a class="tel" href="mailto:${MAIL}">${MAIL}</a></p><p class="muted">Also the address for grievances and privacy requests. See <a href="/privacy">Data and privacy</a>.</p></div></div>
<p class="note">There is no sign-in, sign-up or payment page yet, so there is nothing to fill in. ${PAY} Nothing can be paid for yet.</p></div></section>` });

// ------------------------------------------------------------------ privacy (vocabulary changes only: see the report)
pages.push({ file: "privacy.html", path: "/privacy", title: "Data and privacy | Townhall Records", cur: "",
  desc: "What Townhall Records keeps, for how long, and how to ask about it.",
  body: `<div class="wrap legal"><h1>Data and <em>privacy</em></h1>
<div class="card"><h3>What you can count on</h3><ul class="tick">
<li>Names, e-mails and phone numbers are hidden as **** on every public page, PDF and log, for everyone.</li>
<li>Full details appear only on the working screen of the person doing a check, only while doing it.</li>
<li>Private details are encrypted. They are erased on request or after one year.</li>
<li>No advertising trackers. We never sell data.</li>
<li>The complete record of each event, with every detail and personal details hidden as ****, can be downloaded by anyone and saved as a PDF.</li></ul></div>
<div class="card"><h3>Your rights</h3><p class="muted">You can ask what we hold about you, ask us to correct or erase it, or withdraw consent. Once the products open, use the form on the event page. Until then, call ${PHONE}. We acknowledge a request within 3 days and answer within 30 days.</p></div>
<div class="card"><h3>Grievance Officer</h3><p class="muted">Rajat Agarwal, ${OWNER}. Phone <a href="tel:${TEL}">${PHONE}</a>. E-mail <a href="mailto:${MAIL}">${MAIL}</a>.</p></div>
<p class="muted mt">Townhall Records is designed around India's Digital Personal Data Protection Act and the GDPR. Your association decides its own rules; we provide software only.</p></div>` });

// ------------------------------------------------------------------ terms (vocabulary changes only: see the report)
const TERMS = `The four products are not open to the public yet. When they open, by using Townhall Records you agree to the following.

1. Everything is recorded. Every action you take on this service is written to a tamper-evident record. For each action we also keep, privately and encrypted: your IP address, a device identifier and a browser-session identifier created by your browser, a small cookie that lets us recognise your browser when you open your link again, your browser type, screen, language and time-zone settings, the approximate place the network reports for your address, and the time. This is required, for everyone, so that the meeting or election can be checked afterwards.

2. Who can see it. The public page shows what happened, by home number, and only a short coded fingerprint of the IP address and device for each entry, never the address itself. The association's Organizer and Hosts can see a shortened form (part of the IP address, a short device code). The full details are shown only to the platform owner when an association, a court or a law-enforcement authority lawfully asks for them, and every such viewing is itself recorded on the public page.

3. Secret ballots stay secret. For a secret ballot, the system records THAT your home voted, when, and from which device. It does not record, and cannot show, WHAT you voted. Your choice is kept in a separate box that holds no home number and no time. You receive a receipt code that proves your ballot is counted without revealing your choice.

4. Personal details. Your name, e-mail address and mobile number are never published in full; they appear partly hidden with * . If the association turns it on, the Attendance Monitor may take your photo, with your agreement, together with the date, time and place of the photo. The photo is stored encrypted, is not public, and can be seen only by the Organizer and Hosts; only its fingerprint and time are in the public record. You may refuse the photo and ask for the Organizer's alternative. On the public page and in the PDF EVERY name, e-mail address and mobile number, including those of the Organizer, Hosts and Attendance Monitors, is shown only in a hidden form (for example Raj****** Aga******, ********rwal@gmail.com, ******3210). The full value is seen only by the person who is doing the work or the verification, on their own screen and only while they do it; it is hidden again as soon as it is done. The date, time and role of everything you do are public. Payments are taken through IT SERVICES BY RAJAT AGARWAL, which sees the payer's name, e-mail and mobile number for the payment ledger only. The Grievance Officer for personal data is Rajat Agarwal; write to him through the privacy form of any event; he answers within 30 days.

5. The records are permanent. The public record cannot be edited or deleted by anyone, including the platform owner. Private details (contacts, IP addresses, device identifiers) can be made unreadable on a lawful erasure request; the public fingerprints then remain but cannot be traced back to you.

6. Your duties. Use your own passcode, never share it, and do not try to vote more than once for a home or for a home that is not yours. Attempts are recorded.

7. Software only. Townhall Records is software owned by IT Services by Rajat Agarwal. We make software products, solutions and applications. We do not run, supervise or take part in any meeting, election or dispute of an association, and we do not coordinate with any government authority. The association and its Organizer are responsible for their bylaws, notices, rules, results, and for any disagreement or legal matter among members; those are matters for the association and its members.

8. How it performs. How the software performs depends on many things, including your internet connection, your device and the local laws that apply to you. The service is provided as it is. To the extent the law allows, IT Services by Rajat Agarwal is not liable for any loss arising from an association's meeting, election or dispute.

9. The full record. We publish the complete record of each event, with every detail and with personal details hidden as ****. Anyone can download it and save it as a PDF.

10. Payment. ${PAY}

By using Townhall Records you confirm that you have read and accept these terms.`;
pages.push({ file: "terms.html", path: "/terms", title: "Terms | Townhall Records", cur: "",
  desc: "The terms every person accepts before using Townhall Records.",
  body: `<div class="wrap legal"><h1>Terms</h1><div class="card"><p class="pre">${TERMS}</p></div></div>` });

// ------------------------------------------------------------------ 404
pages.push({ file: "404.html", path: "/404", title: "Page not found | Townhall Records", cur: "", noindex: true, bare: true,
  desc: "This page could not be found.",
  body: `<div class="wrap legal"><h1>This page <em>could not be found</em></h1>
<div class="card"><p class="muted">The address may have been typed a little differently, or the page may have moved. Nothing is wrong with the home page.</p>
<p><a class="btn" href="/">Go to the home page</a></p></div></div>` });

for (const p of pages) writeFileSync(`site/${p.file}`, render(p));
console.log(`wrote ${pages.length} pages`);
