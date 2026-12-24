// Authoring helper for the strata site, strata.townhall-records.com (website 0.7.0, step T4, wave 1 Australia and Singapore):
// site/strata/index.html, new-south-wales.html, victoria.html, queensland.html, singapore.html and 404.html.
// Run from the repo root:  bun scripts/make-strata.ts
// It writes ONLY those six .html files into site/strata/. Each page is written for its own place (own law, own words); nothing is a copy with a name swapped.
// Every legal fact below was read on 3 Dec 2026 on the official source named in REPORT.md. A fact that could not be read there is NOT here:
// the official NSW and Singapore sites refused automated reading on that day (a bot check), so those two pages name their law and state no section.
// The strata site has no pages of its own for pricing, contact, privacy or terms: those links go to the home site, home.townhall-records.com.
import { writeFileSync } from "node:fs";

const HOST = "https://strata.townhall-records.com";
const HOME = "https://home.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const VERSION = "0.9.0";
const OWNER = "IT Services by Rajat Agarwal";
const PHONE = "(+91) 96503 97480", TEL = "+919650397480", MAIL = "grievance@townhall-records.com";
const LEGAL = "This page gives general information, not legal advice. Please check your by-laws and the law with your own lawyer.";
const PAY = `All payments will be made in Moneypenny Credits, paid to ${OWNER} through its Razorpay account.`;
const SOFTWARE_ONLY = "Townhall Records is software only; it does not promise that any meeting or election meets a particular law.";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>'; // approved mark, pinned by mark139.test.ts

type Card = [string, string];
type Place = {
  slug: string; name: string; lang: "en-AU" | "en-SG"; area: { "@type": string; name: string }; areaCode: string;
  title: string; h1a: string; h1b: string; desc: string; kicker: string; lead: string;
  lawName: string; lawH2: string; lawIntro: string; lawPoints: string[]; lawMore: string;
  softH2: string; softIntro: string; products: [string, string, string, string]; // voter list, attendance, meetings, elections
  voteH2: string; vote: string[]; voteTicks: string[]; meet: string[];
  recH2: string; rec: string[];
  faq: Card[];
};

const PLACES: Place[] = [
  {
    slug: "new-south-wales", name: "New South Wales", lang: "en-AU", area: { "@type": "State", name: "New South Wales" }, areaCode: "AU",
    title: "NSW strata software for owners corporation voting, meetings and records | Townhall Records",
    h1a: "NSW strata software for", h1b: "owners corporation voting, meetings and records",
    desc: "Townhall Records is built to help New South Wales strata schemes with the owner roll, quorum, owners corporation meetings and strata committee elections. Not open to the public yet. No prices have been set for Australia.",
    kicker: "For strata schemes in New South Wales",
    lead: "Townhall Records is built to help an NSW strata scheme keep its owner roll, count who is at a meeting, take votes and run a strata committee election, with every step dated and timed. This page uses the words people in NSW use: owners corporation, strata committee and by-laws.",
    lawName: "Strata Schemes Management Act 2015 (NSW)",
    lawH2: "The law in NSW: the Strata Schemes Management Act 2015",
    lawIntro: "The NSW law this page names is the Strata Schemes Management Act 2015. This page names it and does not summarise it.",
    lawPoints: [
      "No section of the Act is quoted or summarised here. Laws change from time to time, so the current text of the Act is the place to read it.",
      "The scheme's own by-laws should be read too, and a lawyer can say how they fit with the Act.",
      "Townhall Records will let the owners corporation set its meeting rules before the event, then follow them. It will not decide what the law requires.",
    ],
    lawMore: "An owners corporation should ask its own lawyer which sections apply to a particular scheme.",
    softH2: "Software for an NSW owners corporation",
    softIntro: "Four separate products, sold with the Voter List. A scheme will be able to start with the Voter List, and add the others at the difference, for example the Elections product with the Voter List before the annual general meeting.",
    products: [
      "One roll of the lot owners entitled to vote, held in a single place, so the secretary and the strata committee all read the same names.",
      "Check owners and proxy holders in at the door of a general meeting and watch the count build towards a quorum.",
      "Work down the agenda of a general meeting, vote on each motion and keep the result with its date and time.",
      "Run the strata committee election on paper, on phones or both, with one count at the end.",
    ],
    voteH2: "Voting and meetings for an owners corporation",
    vote: [
      "A strata meeting often has some owners in the room, some on a phone and some who sent a form in advance. Townhall Records is built to put all three on one record, so the chair is not left adding up papers at the table.",
      "An owner will be recorded as having voted and never how they voted when a ballot is secret. The software does the count; the owners corporation sets the question, the voting rule and the deadline.",
    ],
    voteTicks: ["Paper forms entered by an officer, phone votes, or both in one meeting.", "A receipt code for each online voter, with the choice left out.", "The strata committee election counted by the software, with the paper kept as a second proof."],
    meet: [
      "The secretary will be able to build the agenda first, then record who attended, whether a quorum was present and how each motion went.",
      "An owner who cannot get to the room will be able to join from a phone, in the same meeting and on the same record.",
    ],
    recH2: "Records an owner can read",
    rec: [
      "Strata disputes often come down to what was decided and who was there. Townhall Records will keep the attendance, the votes and the count, each stamped with its date and time.",
      "When a meeting ends the full record will be published for the scheme, and any owner will be able to download it. Names and contact details show as **** on every public page, and dates and times never do.",
    ],
    faq: [
      ["Which NSW law does this page name?", "The Strata Schemes Management Act 2015. This page names it and does not summarise it, because its rules should be read in the current text of the Act with a lawyer."],
      ["Can an NSW owners corporation use Townhall Records today?", "No. The four products are not open to the public yet, and there is nothing to buy today. This page describes how they will work when they open."],
      ["Will the software make an owners corporation vote valid?", "No. Townhall Records is software only and does not promise that any meeting or election meets the law. The owners corporation and its lawyer stay in charge."],
      ["What will it cost in Australian dollars?", "No price has been set for Australia yet, so this page shows none. The home site has a pricing page for the prices already published."],
    ],
  },
  {
    slug: "victoria", name: "Victoria", lang: "en-AU", area: { "@type": "State", name: "Victoria" }, areaCode: "AU",
    title: "Victoria owners corporation software for voting, meetings and records | Townhall Records",
    h1a: "Victoria owners corporation software for", h1b: "voting, meetings and records",
    desc: "Townhall Records is built to help Victorian owners corporations with the lot owner list, quorum, general meetings, ballots and committee elections. Not open to the public yet. No prices have been set for Australia.",
    kicker: "For owners corporations in Victoria",
    lead: "Townhall Records is built to help a Victorian owners corporation keep its list of lot owners, run an annual general meeting, count a ballot and elect a committee, with each step dated and timed.",
    lawName: "Owners Corporations Act 2006 (Victoria)",
    lawH2: "The law in Victoria: the Owners Corporations Act 2006",
    lawIntro: "Victoria's law for owners corporations is the Owners Corporations Act 2006 (Act number 69 of 2006). A few plain points from it follow, read on the Victorian legislation website on 3 December 2026.",
    lawPoints: [
      "An owners corporation must hold an annual general meeting if it receives or pays out money in a financial year, and the time between annual general meetings must not be more than 15 months (section 69).",
      "Notice of a general meeting is given in writing to each lot owner at least 14 days before the meeting, and it must carry a statement that the lot owner has the right to appoint a proxy (sections 72 and 76).",
      "A quorum is at least 50% of the total number of lots or, if that is not available, at least 50% of the total lot entitlement (section 77).",
      "There is one vote for each lot, at a meeting or by ballot (section 87). At a meeting a vote may be by show of hands, and a lot owner may require a poll based on one vote for each unit of lot entitlement (section 89).",
      "A ballot may be conducted by post or by telephone, facsimile, the Internet or other electronic communication (section 84).",
      "An owners corporation affecting 10 or more lots must elect a committee at each annual general meeting, and a committee has at least 3 and not more than 7 members unless the owners corporation resolves on a larger number (sections 100 and 103).",
    ],
    lawMore: "These are only some of the sections, and the Act is amended from time to time, so the current text should be read.",
    softH2: "Software for a Victorian owners corporation",
    softIntro: "Four separate products, sold with the Voter List. An owners corporation will be able to begin with the Voter List and add the others at the difference.",
    products: [
      "A single list of lot owners with one vote for each lot, so a ballot form goes to the right person and the committee works from the same list.",
      "Check lot owners and proxy holders in, and count the quorum by lots and by lot entitlement as people arrive.",
      "Run an annual or special general meeting from the agenda, with each motion voted on and the result kept with its time.",
      "Run a committee election, or a ballot by post, phone or online, and count it in one place.",
    ],
    voteH2: "Ballots, polls and committee elections",
    vote: [
      "The Act sets one vote for each lot and lets a ballot run by post or electronically. Townhall Records is built around the same pattern: one vote for each lot, a ballot that can come back on paper or on a phone, and a poll counted by lot entitlement when a lot owner asks for one.",
      "The owners corporation still arranges the ballot, sets the closing date and writes its rules. Townhall Records will keep a dated record of each form sent and returned, and will not take the place of the person who arranges it.",
    ],
    voteTicks: ["Show of hands, written poll and ballot all on one record.", "One vote for each lot, with joint owners shown as a single vote.", "Proxy holders listed beside the lot they act for."],
    meet: [
      "The Act asks for minutes of general meetings with the names of lot owners and proxies present and the voting on each resolution (section 81). Townhall Records will build that list as people check in.",
      "A lot owner may take part by teleconference or by proxy, as the Act and regulations allow (section 80). A phone attendee will be on the same record as the room.",
    ],
    recH2: "The register and the minutes",
    rec: [
      "The owners corporation must keep an owners corporation register, and a lot owner may inspect it at a reasonable time without charge (sections 147 and 150). Townhall Records is not that register, and does not change that duty.",
      "What it will add is its own dated record of each meeting and ballot: who was present, how each lot voted where the ballot is open, and the count. The owners corporation can file that record with its minutes.",
    ],
    faq: [
      ["What is the Victorian owners corporation law called?", "The Owners Corporations Act 2006. This page covers that Act only, and the owners corporation's lawyer can say which parts apply to a particular plan."],
      ["How much notice does a Victorian general meeting need?", "Section 72 and section 76 of the Act say notice in writing at least 14 days before an annual or special general meeting, with the agenda. The owners corporation should check the current Act and its own rules."],
      ["Is Townhall Records open to Victorian owners corporations yet?", "No. The four products are not open to the public yet. This page says how they will work when they open, and there is no sign-up today."],
      ["Does Townhall Records promise that a Victorian vote is valid?", "No. It is software only and does not promise that any meeting or election meets the law. Please ask the owners corporation's lawyer."],
    ],
  },
  {
    slug: "queensland", name: "Queensland", lang: "en-AU", area: { "@type": "State", name: "Queensland" }, areaCode: "AU",
    title: "Queensland body corporate software for committee meetings, voting and records | Townhall Records",
    h1a: "Queensland body corporate software for", h1b: "committee meetings, voting and records",
    desc: "Townhall Records is built to help Queensland bodies corporate with the owner list, quorum, general meetings, voting and committee elections. Not open to the public yet. No prices have been set for Australia.",
    kicker: "For bodies corporate in Queensland",
    lead: "Townhall Records is built to help a Queensland body corporate keep its owner list, count who is present at a general meeting, record each vote and run a committee election, with each step dated and timed.",
    lawName: "Body Corporate and Community Management Act 1997 (Queensland)",
    lawH2: "The law in Queensland: the Body Corporate and Community Management Act 1997",
    lawIntro: "Queensland's law for bodies corporate in community titles schemes is the Body Corporate and Community Management Act 1997. A few plain points follow, read on the Queensland legislation website on 3 December 2026.",
    lawPoints: [
      "When a community titles scheme is established, a body corporate is created for it, and the members of the body corporate are the owners of all the lots in the scheme (sections 30 and 31).",
      "Each scheme has one regulation module, named in its community management statement, and a good deal of the detail on committees and meetings sits in that module rather than in the Act (section 21).",
      "Where the module requires a committee, it is composed and chosen as the module provides, and a decision of the committee is a decision of the body corporate, except on a restricted issue the module names (sections 99 and 100).",
      "The body corporate must hold the types of meeting the module prescribes and conduct them as the module says, and where the module does not say, as the body corporate decides (section 104).",
      "For a majority resolution at a general meeting there is one vote for each lot, the vote must be written, and it cannot be exercised by proxy (section 107).",
      "For an ordinary resolution there is one vote for each lot, which may be cast personally, by proxy or in writing, and a person entitled to vote may ask for a poll, other than where the resolution is conducted by secret ballot (sections 108 and 109).",
    ],
    lawMore: "The regulation module that applies to a scheme matters as much as the Act, so the scheme's community management statement should be read with both.",
    softH2: "Software for a Queensland body corporate",
    softIntro: "Four separate products, sold with the Voter List. A body corporate will be able to start with the Voter List and add the rest at the difference when needed.",
    products: [
      "One list of lot owners for the scheme, so a notice or a voting paper reaches the right owner and the committee uses the same names.",
      "Sign owners and proxy holders in to a general meeting and show how many lots are present as the meeting begins.",
      "Put each motion to the meeting, record the vote by lot, and keep the outcome stamped with the date and time.",
      "Run the committee election and any written ballot, on paper, on phones or both, and count them together.",
    ],
    voteH2: "Committee meetings, resolutions and written votes",
    vote: [
      "Queensland uses several kinds of resolution, and the Act counts votes differently for each. Townhall Records will let the body corporate say which kind a motion is before the meeting, record each vote by lot, and keep the written votes the Act asks for with the rest.",
      "The module and the community management statement for the scheme set the rest. The software follows the settings the body corporate chooses and does not pick them.",
    ],
    voteTicks: ["Each motion marked ordinary, majority or another kind, as the body corporate sets it.", "Written votes and votes in the room on one record.", "A poll counted by the software when one is asked for."],
    meet: [
      "The committee runs much of the day-to-day business, and its meetings need an agenda and minutes like any other. Townhall Records will help the secretary prepare both and record who attended and how each item was decided.",
      "Owners who live elsewhere will be able to take part from a phone, on the same record as the room.",
    ],
    recH2: "Records and requests to inspect them",
    rec: [
      "The Act says a body corporate must keep rolls, registers and other documents and give access to them as the module provides (section 204). An owner who asks in writing and pays the prescribed fee is to be allowed to inspect, or given a copy, within 7 days (section 205).",
      "Townhall Records is not the body corporate's whole record system. It will add its own dated record of each general meeting and ballot, for the body corporate to place with its other records.",
    ],
    faq: [
      ["What is the main Queensland law for bodies corporate?", "The Body Corporate and Community Management Act 1997, together with the regulation module that applies to the scheme. This page covers the Act only and a lawyer can say how the module applies."],
      ["Can an owner vote by proxy in Queensland?", "It depends on the kind of resolution. Section 107 says a vote on a majority resolution cannot be exercised by proxy, while section 108 allows proxy votes on an ordinary resolution. Please check the scheme's module and ask a lawyer."],
      ["Is Townhall Records open to Queensland bodies corporate yet?", "No. The four products are not open to the public yet, and there is nothing to buy today. This page describes how they will work when they open."],
      ["Does the software promise that a Queensland vote is valid?", "No. It is software only and does not promise that any meeting or election meets the law. The body corporate's lawyer should be asked."],
    ],
  },
  {
    slug: "singapore", name: "Singapore", lang: "en-SG", area: { "@type": "Country", name: "Singapore" }, areaCode: "SG",
    title: "Singapore MCST software for council meetings, AGM voting and records | Townhall Records",
    h1a: "Singapore MCST software for", h1b: "council meetings, AGM voting and records",
    desc: "Townhall Records is built to help Singapore management corporations (MCST) with the owner list, quorum, AGM voting and council elections. Not open to the public yet. No prices have been set for Singapore.",
    kicker: "For management corporations (MCST) in Singapore",
    lead: "Townhall Records is built to help a Singapore management corporation (MCST) keep its owner list, count who is at the annual general meeting, take votes and run a council election, with every step dated and timed.",
    lawName: "Building Maintenance and Strata Management Act 2004 (Singapore)",
    lawH2: "The law in Singapore: the Building Maintenance and Strata Management Act 2004",
    lawIntro: "The Singapore law this page names is the Building Maintenance and Strata Management Act 2004. This page names it and does not summarise it.",
    lawPoints: [
      "Nothing in this list comes from the text of the Act, because the official site could not be read for this page. For the wording itself, go to Singapore Statutes Online.",
      "If the development has by-laws of its own, a lawyer can say how they sit beside the Act.",
      "What the software will do is narrower: it will hold the rules that the management corporation enters for a meeting, and apply them while counting. Deciding what the law requires is not its job.",
    ],
    lawMore: "Which provisions matter for a given development is a question for the council's lawyer.",
    softH2: "Software for a Singapore management corporation",
    softIntro: "Four separate products, sold with the Voter List. The council of a development will be able to start with the Voter List and add the rest at the difference later.",
    products: [
      "A single list of the owners in the development, shared by the council and the managing agent, so everybody reads the same names.",
      "Sign owners in at an AGM or EGM and watch the headcount rise, whether they sit in the hall or dial in.",
      "Go through the agenda motion by motion, put each to a vote and stamp the outcome with the date and time.",
      "Elect the council with paper slips, phone votes or a mix, and tally everything in one place.",
    ],
    voteH2: "AGM voting and council elections",
    vote: [
      "A condominium AGM can be a long evening with many owners, proxies and papers. Townhall Records is built to take the check-in, the count and the result onto a single dated record, so that the chair can keep to the agenda.",
      "Motions, voting rules and deadlines are the management corporation's to set. In a secret ballot the software notes that an owner voted and keeps the choice out of the record.",
    ],
    voteTicks: ["Owners at the hall and owners at home, counted together.", "Online voters get a receipt code, which shows that the ballot was counted and nothing more.", "The council election tallied by the software, not by hand."],
    meet: [
      "A council secretary will prepare the agenda, tick off attendance and enter the result of each motion, all on the same screen.",
      "An owner posted overseas for work will be able to join on a phone, and appear in the same attendance list as the hall.",
    ],
    recH2: "A dated record the council can keep",
    rec: [
      "Neighbours who disagree about a past AGM usually disagree about the facts: who attended, what was put and how it went. Townhall Records will keep the attendance list, each vote and the tally, every line dated and timed.",
      "Once the meeting is over the full record goes up for the development, and any owner can save a copy. Personal details are hidden as **** on every public page, while dates and times stay in view.",
    ],
    faq: [
      ["Which Singapore law does this page name?", "The Building Maintenance and Strata Management Act 2004. It is named here only so that readers know which law to ask about, and its rules are not summarised on this page."],
      ["What do MCST and council mean on this page?", "They are the everyday words used in Singapore: MCST for a management corporation, and council for the group that looks after it. This page does not define them in law, and the Act has the exact terms."],
      ["Can a Singapore management corporation use Townhall Records today?", "Not yet. Nothing is on sale, and the products stay closed to the public until they open. Until then this page only explains what is planned."],
      ["Will the software make an AGM vote valid?", "That is not something software can promise. The management corporation and its lawyer remain responsible for the meeting, and Townhall Records only helps to count and keep the record."],
    ],
  },
];

type Overview = { title: string; h1a: string; h1b: string; desc: string; kicker: string; lead: string; faq: Card[] };
const HOME_PAGE: Overview = {
  title: "Strata software for Australia and Singapore: voting, meetings and records | Townhall Records",
  h1a: "Strata software for Australia and Singapore:", h1b: "voting, meetings and records",
  desc: "Townhall Records is built to help strata schemes in Australia and Singapore with the owner list, quorum, meetings and committee or council elections. British Columbia comes later. Not open to the public yet. No prices have been set.",
  kicker: "For strata schemes in Australia and Singapore",
  lead: "Townhall Records is built to help a strata scheme keep its list of owners, count who is at a meeting, take votes and run a committee or council election, with every step dated and timed. Each place has its own words and its own law, so there is one page for each.",
  faq: [
    ["Which places does the strata site cover?", "New South Wales, Victoria, Queensland and Singapore, with a page for each. British Columbia is named as coming later, and it has no page yet."],
    ["Is Townhall Records open for strata schemes yet?", "No. The four products are not open to the public yet, and there is nothing to buy today. These pages describe how they will work when they open."],
    ["Does one page cover all of Australia?", "No. Strata law is made state by state, so there is a separate page for New South Wales, Victoria and Queensland, each naming its own law. Other Australian states have no page yet."],
  ],
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s: string) => esc(s).replace(/"/g, "&quot;");

const PRODUCT_LINKS: Array<[string, string, string, string]> = [
  ["Voter List", `${HOME}/voter-list`, "/logo-voter-list.svg", "p-voter"], ["Attendance and Quorum", `${HOME}/attendance`, "/logo-attendance.svg", "p-attend"],
  ["Meetings", `${HOME}/meetings`, "/logo-meetings.svg", "p-meet"], ["Elections", `${HOME}/elections`, "/logo-elections.svg", "p-elect"],
];
const HEAD_ICON = '<link rel="icon" href="/logo-mark.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css?v=10"><script src="/theme.js?v=1"></script>';
const LOGIN = `<a class="btn ghost login" href="${CONSOLE}">Log in</a>`;

const NAV = [["New South Wales", "/new-south-wales"], ["Victoria", "/victoria"], ["Queensland", "/queensland"], ["Singapore", "/singapore"], ["Pricing", `${HOME}/pricing`]];
const header = (bare = false) => `${MARK}
<a class="skip" href="#main">Skip to the content</a>
<header class="top"><div class="wrap"><a class="brand" href="/"><img src="/logo-mark.svg" alt="" width="38" height="38"><span>Townhall Records<small>A must for every strata scheme</small></span></a>${bare ? "" : `
<button type="button" class="menubtn" id="menubtn" aria-expanded="false" aria-controls="mainnav">Menu</button>
<nav id="mainnav" aria-label="Main">${NAV.map(([t, h]) => `<a class="nl" href="${h}">${t}</a>`).join("")}<button type="button" class="themebtn" id="themebtn" aria-pressed="false"><i aria-hidden="true"></i><span>Dark</span></button><a class="btn" href="${HOME}/contact">Talk to us</a></nav>`}${LOGIN}</div></header>`;
const footer = () => `<footer class="foot"><div class="wrap"><div class="cols">
<div><div class="brandline"><img src="/logo-mark.svg" alt="" width="32" height="32"><span>Townhall Records</span></div><p>Meetings, voter lists and elections for strata schemes in Australia and Singapore. Not open to the public yet.</p></div>
<div><h2>Products</h2><ul>${PRODUCT_LINKS.map(([n, h, l]) => `<li><a href="${h}"><img src="${l}" alt="" width="22" height="22">${n}</a></li>`).join("")}</ul></div>
<div><h2>This site</h2><ul><li><a href="/">Home</a></li>${NAV.slice(0, 4).map(([t, h]) => `<li><a href="${h}">${t}</a></li>`).join("")}<li><a href="${HOME}/pricing">Pricing</a></li><li><a href="${HOME}/contact">Contact</a></li></ul></div>
<div><h2>Legal</h2><ul><li><a href="${HOME}/privacy">Data and privacy</a></li><li><a href="${HOME}/terms">Terms</a></li></ul></div>
</div><div class="legalline"><span>Townhall Records is software owned by ${OWNER}, a sole proprietorship in India.</span><span>&copy; 2026 Rajat Agarwal. All rights reserved.</span><span>Website version ${VERSION}</span></div></div></footer>`;

const jsonld = (...o: object[]) => o.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n");
const faqLd = (faq: Card[]) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const org = (desc: string, area: unknown, lang: string) => ({ "@context": "https://schema.org", "@type": "Organization", name: "Townhall Records", url: HOST + "/", logo: HOST + "/logo-mark.svg", parentOrganization: { "@type": "Organization", name: OWNER }, description: desc, areaServed: area, contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: "+91-9650397480", email: MAIL, availableLanguage: [lang === "en-SG" ? "en-SG" : "en-AU"] } });
const app = (url: string, desc: string, area: unknown) => ({ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Townhall Records", url, applicationCategory: "BusinessApplication", operatingSystem: "Web", description: desc, areaServed: area, publisher: { "@type": "Organization", name: OWNER } });

function shell(o: { lang: string; title: string; desc: string; url: string; ld: string; body: string; noindex?: boolean; bare?: boolean }) {
  const meta = o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${o.url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Townhall Records"><meta property="og:title" content="${attr(o.title)}"><meta property="og:description" content="${attr(o.desc)}"><meta property="og:url" content="${o.url}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${attr(o.title)}"><meta name="twitter:description" content="${attr(o.desc)}">`;
  return `<!doctype html>
<html lang="${o.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${attr(o.desc)}">${o.noindex ? meta : "\n" + meta}
<meta name="theme-color" content="#F6F3EA" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0E1520" media="(prefers-color-scheme: dark)"><meta name="color-scheme" content="light dark">
${HEAD_ICON}${o.ld ? "\n" + o.ld : ""}
</head><body>${header(o.bare)}
<main id="main">
${o.body}
</main>
${footer()}
<script src="/site.js?v=1" defer></script>
</body></html>
`;
}

const faqHtml = (name: string, faq: Card[]) => `<section class="s alt" id="faq"><div class="wrap"><div class="kicker">Questions</div><h2>Plain answers for ${esc(name)}</h2>
<div class="faq">${faq.map(([q, a]) => `<details class="card"><summary>${esc(q)}</summary><p class="muted">${esc(a)}</p></details>`).join("")}</div></div></section>`;
const band = (who: string) => `<section class="band"><div class="wrap"><h2>Not open to the public yet. <em>Built to help the owners.</em></h2><p>Talk to us about a first meeting or election for ${esc(who)}.</p>
<a class="tel" href="tel:${TEL}">${PHONE}</a><br><p><a class="mail" href="mailto:${MAIL}">${MAIL}</a></p>
<a class="btn" href="${HOME}/contact">Talk to us</a></div></section>`;
const productCards = (texts: string[]) => texts.map((t, i) => { const [n, href, logo, cls] = PRODUCT_LINKS[i]!; return `<article class="card pcard ${cls}"><span class="ico ${cls}"><img src="${logo}" alt="" width="34" height="34"></span><span class="tag">Not open yet</span><h3>${n}</h3><p class="muted">${esc(t)}</p><a class="more" href="${href}" aria-label="Learn more about ${n}">Learn more &rarr;</a></article>`; }).join("");

function renderPlace(p: Place): string {
  const url = `${HOST}/${p.slug}`;
  const body = `<section class="hero slim"><div class="wrap"><div><div class="kicker">${esc(p.kicker)}</div><p class="soon"><span><b>Not open to the public yet.</b> This page describes how it will work when it opens.</span></p>
<h1>${esc(p.h1a)} <em>${esc(p.h1b)}</em></h1>
<p class="lead">${esc(p.lead)}</p>
<p class="muted">${esc(LEGAL)}</p>
<div class="row"><a class="btn" href="${HOME}/contact">Talk to us</a><a class="btn ghost" href="#law">The law in ${esc(p.name)}</a></div></div></div></section>
<section class="s" id="law"><div class="wrap"><div class="kicker">${esc(p.lawName)}</div><h2>${esc(p.lawH2)}</h2>
<p class="lede">${esc(p.lawIntro)}</p>
<div class="card"><ul class="tick">${p.lawPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
<p class="note">${esc(p.lawMore)} ${esc(LEGAL)} ${esc(SOFTWARE_ONLY)}</p></div></section>
<section class="s alt" id="software"><div class="wrap"><div class="kicker">Software</div><h2>${esc(p.softH2)}</h2>
<p class="lede">${esc(p.softIntro)}</p>
<div class="grid g4">${productCards(p.products)}</div>
<p class="note">No price has been set for ${esc(p.name === "Singapore" ? "Singapore" : "Australia")} yet, so none is shown here. See the <a href="${HOME}/pricing">pricing page</a> on the home site. ${esc(PAY)}</p></div></section>
<section class="s" id="voting"><div class="wrap"><div class="kicker">Voting and meetings</div><h2>${esc(p.voteH2)}</h2>
<div class="grid g2"><div class="card">${p.vote.map((x) => `<p class="muted">${esc(x)}</p>`).join("")}</div>
<div class="card"><ul class="tick">${p.voteTicks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
<div class="grid g2 gap">${p.meet.map((x) => `<div class="card"><p class="muted">${esc(x)}</p></div>`).join("")}</div></div></section>
<section class="s alt" id="records"><div class="wrap"><div class="kicker">Records</div><h2>${esc(p.recH2)}</h2>
<div class="grid g2">${p.rec.map((x) => `<div class="card"><p class="muted">${esc(x)}</p></div>`).join("")}</div></div></section>
${faqHtml(p.name, p.faq)}
${band("a scheme in " + p.name)}`;
  return shell({ lang: p.lang, title: p.title, desc: p.desc, url, body, ld: jsonld(org(p.desc, p.areaCode, p.lang), app(url, p.desc, p.area), faqLd(p.faq)) });
}

function renderHome(): string {
  const h = HOME_PAGE, url = HOST + "/";
  const cards = PLACES.map((p) => `<article class="card mcard"><h3>${esc(p.name)}</h3><p>${esc(p.lawName.replace(/ \((NSW|Victoria|Queensland|Singapore)\)$/, ""))}</p><a class="more" href="/${p.slug}" aria-label="Strata software for ${esc(p.name)}">${esc(p.name)} page &rarr;</a></article>`).join("");
  const body = `<section class="hero slim"><div class="wrap"><div><div class="kicker">${esc(h.kicker)}</div><p class="soon"><span><b>Not open to the public yet.</b> This site describes how Townhall Records will work when it opens.</span></p>
<h1>${esc(h.h1a)} <em>${esc(h.h1b)}</em></h1>
<p class="lead">${esc(h.lead)}</p>
<p class="muted">${esc(LEGAL)}</p>
<div class="row"><a class="btn" href="${HOME}/contact">Talk to us</a><a class="btn ghost" href="#places">Choose a place</a></div></div></div></section>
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
<section class="s" id="places"><div class="wrap"><div class="kicker">Places</div><h2>The law differs <em>from place to place</em></h2>
<p class="lede">Strata law is made state by state in Australia, and Singapore has its own. Each page below names that place's law and uses that place's words: owners corporation in New South Wales and Victoria, body corporate in Queensland, management corporation (MCST) in Singapore.</p>
<div class="grid g4">${cards}</div>
<p class="note">British Columbia is next. It has no page yet, and there is nothing on this site about its law. ${esc(LEGAL)}</p></div></section>
<section class="s alt" id="software"><div class="wrap"><div class="kicker">Software</div><h2>Four products. <em>Start with one.</em></h2>
<p class="lede">Start with the Voter List and add the others at the difference. Meetings and Elections are sold only with the Voter List. All four will work on paper in the room, online on phones, or both, on one dated record.</p>
<div class="grid g4">${productCards(["Keep one correct list of the owners entitled to vote.", "Check owners in and count the quorum as it happens.", "Take up each agenda item and vote on it, with the result on record.", "Run a committee or council election by the scheme's own rules."])}</div>
<p class="note">No price has been set for Australia or Singapore yet, so none is shown here. See the <a href="${HOME}/pricing">pricing page</a> on the home site. ${esc(PAY)} ${esc(SOFTWARE_ONLY)}</p></div></section>
${faqHtml("strata schemes", h.faq)}
${band("a strata scheme")}`;
  const area = [{ "@type": "Country", name: "Australia" }, { "@type": "Country", name: "Singapore" }];
  return shell({ lang: "en-AU", title: h.title, desc: h.desc, url, body, ld: jsonld(org(h.desc, ["AU", "SG"], "en-AU"), app(url, h.desc, area), faqLd(h.faq)) });
}

function render404(): string {
  const body = `<div class="wrap legal"><h1>This page <em>could not be found</em></h1>
<div class="card"><p class="muted">The address may have been typed a little differently, or the page may have moved. Nothing is wrong with the home page.</p>
<p><a class="btn" href="/">Go to the strata home page</a></p></div></div>`;
  return shell({ lang: "en-AU", title: "Page not found | Townhall Records", desc: "This page could not be found.", url: HOST + "/404", body, ld: "", noindex: true, bare: true });
}

writeFileSync("site/strata/index.html", renderHome());
for (const p of PLACES) writeFileSync(`site/strata/${p.slug}.html`, renderPlace(p));
writeFileSync("site/strata/404.html", render404());
console.log("wrote", PLACES.length + 2, "strata pages");
