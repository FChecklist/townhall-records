// Authoring helper for the India site, rwa.townhall-records.com (website 0.8.0, step T5, wave 1 India):
// site/rwa/index.html, maharashtra.html, karnataka.html, delhi.html and 404.html.
// Run from the repo root:  bun scripts/make-rwa.ts
// It writes ONLY those five .html files into site/rwa/. Each page is written for its own place (own laws, own words); nothing is a copy with a name swapped.
// Every legal fact below was read on 3 Dec 2026 on the official source named in REPORT.md. A fact that could not be read there is NOT here:
// where an official site could not be read, the page names the Act and states no section.
// The rwa site has no pages of its own for pricing, contact, privacy or terms: those links go to the home site, home.townhall-records.com.
import { writeFileSync } from "node:fs";

const HOST = "https://rwa.townhall-records.com";
const HOME = "https://home.townhall-records.com";
const CONSOLE = "https://console.townhall-records.com/";
const VERSION = "0.9.0";
const OWNER = "IT Services by Rajat Agarwal";
// DEC-P06-009 (owner, 12 Dec 2026, "1 USD = 90 INR"): one fixed rate, whole rupees, no live conversion. Change it here only.
const INR_PER_USD = 90;
const rs = (usd: number) => "Rs " + Math.round(usd * INR_PER_USD).toLocaleString("en-IN");
// The rupee figures of the approved packs (DEC-P06-008 in rupees, DEC-P06-009). Shown on every India page.
const RUPEE_PRICES = `Voter List ${rs(19)}; with Attendance ${rs(28)} (Attendance adds ${rs(9)}); with Attendance and Meetings ${rs(33.5)} (the same products one by one ${rs(67)}); with Attendance and Elections ${rs(48.5)} (one by one ${rs(97)}); all four ${rs(68)} (one by one ${rs(136)}). Meetings and Elections are sold only with the Voter List. Prices are per event, pay per use.`;
const PHONE = "(+91) 96503 97480", TEL = "+919650397480", MAIL = "grievance@townhall-records.com";
const LEGAL = "This page gives general information, not legal advice. Please check your bye-laws and the law with your own lawyer.";
const PAY = `All payments will be made in Moneypenny Credits, paid to ${OWNER} through its Razorpay account.`;
const SOFTWARE_ONLY = "Townhall Records is software only; it does not promise that any meeting or election meets a particular law.";
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>'; // approved mark, pinned by mark139.test.ts
const LANG = "en-IN";

type Card = [string, string];
type Place = {
  slug: string; name: string; area: { "@type": string; name: string };
  title: string; h1a: string; h1b: string; desc: string; kicker: string; lead: string;
  lawNames: string[]; lawH2: string; lawIntro: string; lawPoints: string[]; lawMore: string;
  softH2: string; softIntro: string; products: [string, string, string, string]; // voter list, attendance, meetings, elections
  voteH2: string; vote: string[]; voteTicks: string[]; meet: string[];
  recH2: string; rec: string[];
  faq: Card[];
};

const PLACES: Place[] = [
  {
    slug: "maharashtra", name: "Maharashtra", area: { "@type": "State", name: "Maharashtra" },
    title: "RWA and society software in Maharashtra for voting, AGMs and records | Townhall Records",
    h1a: "RWA and society software in Maharashtra for", h1b: "voting, AGMs and records",
    desc: "Townhall Records is built to help housing societies, RWAs and apartment owners associations in Maharashtra with the member list, quorum, general body meetings, AGM voting and managing committee elections. Not open to the public yet. Rupee prices (1 US dollar = 90 rupees) are shown on the page.",
    kicker: "For housing societies, RWAs and AOAs in Maharashtra",
    lead: "Townhall Records is built to help a housing society, RWA or AOA in Maharashtra keep its member list, count who is present at the general body meeting, take votes and run a managing committee election, with every step dated and timed. This page uses the words people in Maharashtra use: housing society, managing committee, general body, AGM and bye-laws.",
    lawNames: ["Maharashtra Co-operative Societies Act, 1960", "Maharashtra Apartment Ownership Act, 1970"],
    lawH2: "The law in Maharashtra: the Co-operative Societies Act and the Apartment Ownership Act",
    lawIntro: "Two Maharashtra laws are named on this page, and a few plain points from them follow, read on official sources on 3 December 2026. Under the Maharashtra Co-operative Societies Act, 1960, a housing society is a society whose object is to give its members plots, dwelling houses or flats, or common amenities and services (section 2). The Maharashtra Apartment Ownership Act, 1970 extends to the whole of Maharashtra (section 1).",
    lawPoints: [
      "A society registered under the Co-operative Societies Act must call its annual general body meeting within six months after the close of the financial year, and the Registrar may extend that by not more than three months in exceptional circumstances (section 75).",
      "No member of a society has more than one vote in its affairs, and a vote is cast personally and not by proxy, subject to the exceptions set out in the same section (section 27).",
      "Every member may inspect, without charge, at the society's office during office hours, the last audited balance sheet, the register of members and the minutes of general meetings and committee meetings (section 32).",
      "Elections to a society's committee are run under the State Co-operative Election Authority (section 73CB).",
      "The Apartment Ownership Act speaks of an association of apartment owners, meaning all the apartment owners acting as a group under the bye-laws and the declaration, and says the bye-laws must set out how meetings are called and what number makes a quorum (sections 3 and 16).",
      "A society's own registered bye-laws should be read together with the Act, and a lawyer can say which of the two laws, if either, applies to a particular building.",
      "Townhall Records will let the society enter its meeting rules before the event, then follow them while it counts. It will not decide what the law requires.",
    ],
    lawMore: "A society or association should ask its own lawyer which Act and which sections apply to it.",
    softH2: "Software for a Maharashtra housing society, RWA or AOA",
    softIntro: "Four separate products, sold with the Voter List. A society will be able to start with the Voter List, and add the others at the difference, for example Elections with the Voter List before the managing committee term ends.",
    products: [
      "One roll of the members entitled to vote, held in a single place, so the secretary, the chairman and the treasurer all read the same names.",
      "Check members in at the door of the general body meeting and watch the count build towards the quorum.",
      "Work down the agenda of the AGM or a special general body meeting, vote on each resolution and keep the result with its date and time.",
      "Run the managing committee election on paper, on phones or both, with one count at the end.",
    ],
    voteH2: "Voting at the AGM and special general body meetings",
    vote: [
      "A society general body meeting often has members in the hall, members on a phone and members who sent a paper form. Townhall Records is built to put all three on one record, so the chairman is not left adding up slips at the table.",
      "A member will be recorded as having voted and never how they voted when a ballot is secret. The software does the count; the society sets the resolution, the voting rule and the closing time.",
    ],
    voteTicks: ["Paper slips entered by an officer, phone votes, or both in one meeting.", "A receipt code for each online voter, with the choice left out.", "The managing committee election counted by the software, with the paper kept as a second proof."],
    meet: [
      "The secretary will be able to build the agenda first, then record who attended, whether the quorum was present and how each resolution went.",
      "A member who lives away from the building will be able to join from a phone, in the same meeting and on the same record.",
    ],
    recH2: "Records a member can read",
    rec: [
      "Disputes in a society often come down to what was resolved and who was there. Townhall Records will keep the attendance, the votes and the count, each stamped with its date and time.",
      "When a meeting ends the full record will be published for the society, and any member will be able to download it. Names and contact details show as **** on every public page, and dates and times never do.",
    ],
    faq: [
      ["Which Maharashtra laws does this page name?", "The Maharashtra Co-operative Societies Act, 1960 and the Maharashtra Apartment Ownership Act, 1970. This page names them and says only what was read on an official source."],
      ["Can a Maharashtra housing society use Townhall Records today?", "No. The four products are not open to the public yet, and there is nothing to buy today. This page describes how they will work when they open."],
      ["Will the software make an AGM vote valid?", "No. Townhall Records is software only and does not promise that any meeting or election meets the law. The society, its bye-laws and its lawyer stay in charge."],
      ["What will it cost in rupees?", RUPEE_PRICES + " The home site has the pricing page with the packs."],
    ],
  },
  {
    slug: "karnataka", name: "Karnataka", area: { "@type": "State", name: "Karnataka" },
    title: "AOA and society software in Karnataka for voting, AGMs and records | Townhall Records",
    h1a: "AOA and society software in Karnataka for", h1b: "voting, AGMs and records",
    desc: "Townhall Records is built to help apartment owners associations (AOA), RWAs and housing societies in Karnataka with the owner list, quorum, general meetings, voting and committee elections. Not open to the public yet. Rupee prices (1 US dollar = 90 rupees) are shown on the page.",
    kicker: "For apartment owners associations and societies in Karnataka",
    lead: "Townhall Records is built to help an apartment owners association (AOA), RWA or housing society in Karnataka keep its list of owners, run the annual general meeting, count a vote and elect a committee, each step dated and timed.",
    lawNames: ["Karnataka Apartment (Ownership and Management) Act, 2026", "Karnataka Apartment Ownership Act, 1972", "Karnataka Societies Registration Act, 1960"],
    lawH2: "The law in Karnataka: a new Apartment Act, the 1972 Act it repeals, and the Societies Registration Act",
    lawIntro: "Three Karnataka laws are named on this page, read on official sources on 3 December 2026. The Karnataka Apartment (Ownership and Management) Act, 2026 (Karnataka Act 45 of 2026) received the Governor's assent on 9 October 2026. It repeals the Karnataka Apartment Ownership Act, 1972, and it is to come into force on the date the State Government appoints by notification (sections 1 and 66). This page could not confirm that such a date has been notified. The Karnataka Societies Registration Act, 1960 is a separate law for registered societies.",
    lawPoints: [
      "The 2026 Act applies to projects containing more than eight apartments (section 1).",
      "Under the 1972 Act, the apartment owners acting as a group under the bye-laws and the declaration are the association of apartment owners, and the bye-laws must set out how meetings are called and what number makes a quorum (sections 3 and 16).",
      "Under the Societies Registration Act, a registered society holds a general meeting every year, called the annual general meeting, and a list of the members of its governing body is filed with the Registrar on or before the fourteenth day after that meeting (sections 11 and 13).",
      "An association's own bye-laws should be read along with the Acts, and a lawyer can say which of them applies to a particular apartment complex.",
      "What the software will do is narrower: it will hold the rules the association enters for a meeting, and apply them while counting. Deciding what the law requires is not its job.",
    ],
    lawMore: "Whether the 2026 Act has come into force, and which of these Acts and sections apply to a complex, are questions for its own lawyer.",
    softH2: "Software for a Karnataka AOA, RWA or society",
    softIntro: "Four separate products, sold with the Voter List. The committee of an apartment complex will be able to start with the Voter List and add the rest at the difference later.",
    products: [
      "A single list of the apartment owners, shared by the committee and the facility manager, so everybody reads the same names.",
      "Sign owners in at the general meeting and watch the headcount rise, whether they sit in the clubhouse or dial in.",
      "Go through the agenda item by item, put each to a vote and stamp the outcome with the date and time.",
      "Elect the committee with paper slips, phone votes or a mix, and tally everything in one place.",
    ],
    voteH2: "Owners' votes and committee elections in an AOA",
    vote: [
      "A large apartment complex can have hundreds of owners, many of them landlords living in another city or country. Townhall Records is built to take the check-in, the count and the result onto one dated record, so the committee can keep to the agenda.",
      "Agenda items, voting rules and deadlines are the association's to set. In a secret ballot the software notes that an owner voted and keeps the choice out of the record.",
    ],
    voteTicks: ["Owners in the clubhouse and owners at home, counted together.", "Online voters get a receipt code, which shows that the ballot was counted and nothing more.", "The committee election tallied by the software, not by hand."],
    meet: [
      "The committee secretary will prepare the agenda, tick off attendance and enter the result of each item, all on the same screen.",
      "An owner posted overseas for work will be able to join on a phone, and appear in the same attendance list as the clubhouse.",
    ],
    recH2: "A dated record the committee can keep",
    rec: [
      "Neighbours who disagree about a past meeting usually disagree about the facts: who attended, what was put and how it went. Townhall Records will keep the attendance list, each vote and the tally, every line dated and timed.",
      "Once the meeting is over the full record goes up for the complex, and any owner can save a copy. Personal details are hidden as **** on every public page, while dates and times stay in view.",
    ],
    faq: [
      ["Which Karnataka laws does this page name?", "The Karnataka Apartment (Ownership and Management) Act, 2026, the Karnataka Apartment Ownership Act, 1972 that it repeals, and the Karnataka Societies Registration Act, 1960. This page could not confirm a date on which the 2026 Act comes into force, so a lawyer should be asked which applies."],
      ["What do AOA and society mean on this page?", "They are the everyday words used in Karnataka: AOA for an apartment owners association, and society for a registered body of residents. This page does not define them in law, and the Acts have the exact terms."],
      ["Can a Karnataka apartment complex use Townhall Records today?", "Not yet. Nothing is on sale, and the products stay closed to the public until they open. Until then this page only explains what is planned."],
      ["Does the software promise that a vote is valid?", "That is not something software can promise. The association and its lawyer remain responsible for the meeting, and Townhall Records only helps to count and keep the record."],
    ],
  },
  {
    slug: "delhi", name: "Delhi", area: { "@type": "State", name: "Delhi" },
    title: "RWA and society software in Delhi for voting, AGMs and records | Townhall Records",
    h1a: "RWA and society software in Delhi for", h1b: "voting, AGMs and records",
    desc: "Townhall Records is built to help RWAs, apartment owners associations and group housing societies in Delhi with the member list, quorum, general body meetings, voting and executive committee elections. Not open to the public yet. Rupee prices (1 US dollar = 90 rupees) are shown on the page.",
    kicker: "For RWAs, AOAs and group housing societies in Delhi",
    lead: "Townhall Records is built to help a Delhi RWA, apartment owners association or group housing society keep its member list, run the general body meeting, take votes and hold an executive committee election, with each step dated and timed.",
    lawNames: ["Delhi Apartment Ownership Act, 1986", "Delhi Co-operative Societies Act, 2003", "Societies Registration Act, 1860"],
    lawH2: "The law in Delhi: the Co-operative Societies Act, the Societies Registration Act and the Apartment Ownership Act",
    lawIntro: "Three laws are named on this page. The Delhi Co-operative Societies Act, 2003 is Delhi's law for co-operative societies, which include group housing societies. The Societies Registration Act, 1860 is the central law under which a society can be registered, and an RWA registered as a society is governed by the Act it registered under. The Delhi Apartment Ownership Act, 1986 (Act 58 of 1986) is named only; no section of it is stated here, because an official copy of its text could not be read. Points from the first two Acts follow, read on official sources on 3 December 2026.",
    lawPoints: [
      "Under the Co-operative Societies Act, every member of a co-operative society has one vote in the affairs of the society (section 25).",
      "A general body meeting is to be called within one hundred and eighty days after the date fixed for making up the society's accounts for the year, and the committee files its returns with the Registrar within thirty days of the annual general body meeting (sections 31 and 32).",
      "The committee appoints a returning officer for an election, the vote is by secret ballot, and the elected members hold office for three years (section 35).",
      "Under the Societies Registration Act, a list of the governing body is filed with the Registrar on or before the fourteenth day after the annual general meeting (section 4).",
      "The bye-laws or memorandum of the RWA or society should be read with whichever Act it is registered under, and a lawyer can say which one applies.",
      "The software will hold the rules the body enters for a meeting and apply them while counting. It will not choose those rules.",
    ],
    lawMore: "An RWA or society should ask its own lawyer which Act and which sections apply to it.",
    softH2: "Software for a Delhi RWA, AOA or group housing society",
    softIntro: "Four separate products, sold with the Voter List. An RWA will be able to begin with the Voter List and add the others at the difference.",
    products: [
      "A list of the residents or members who may vote, kept in one place, so a notice or a voting paper reaches the right person and the executive committee works from the same list.",
      "Check members in, and count the quorum as people arrive at the park or community hall.",
      "Run the annual general body meeting from the agenda, with each resolution voted on and the result kept with its time.",
      "Run the executive committee election, on paper, on phones or both, and count it in one place.",
    ],
    voteH2: "General body meetings and executive committee elections",
    vote: [
      "RWA meetings are often held in a park or a community hall, with some residents standing at the back and some who cannot come at all. Townhall Records is built to put the hall, the phones and the paper forms on one record.",
      "The body still arranges the election, sets the closing date and writes its rules. Townhall Records will keep a dated record of each form sent and returned, and will not take the place of the returning officer.",
    ],
    voteTicks: ["Show of hands, paper slips and phone votes all on one record.", "One vote for each member, entered once.", "Proxy holders listed beside the member they act for, where the rules allow a proxy."],
    meet: [
      "The secretary will build the agenda first, then mark attendance at the door and record how each resolution went.",
      "A resident who is away will be able to take part from a phone, on the same record as the hall.",
    ],
    recH2: "The register and the minutes",
    rec: [
      "An RWA keeps a member register and the minutes of its meetings. Townhall Records is not that register, and does not change what the body must keep.",
      "What it will add is its own dated record of each meeting and election: who was present, how the count went and when. The RWA can file that record with its minutes.",
    ],
    faq: [
      ["Which laws does the Delhi page name?", "The Delhi Apartment Ownership Act, 1986, the Delhi Co-operative Societies Act, 2003 and the Societies Registration Act, 1860. They are named so that readers know which laws to ask about."],
      ["Is Townhall Records open to Delhi RWAs yet?", "No. The four products are not open to the public yet. This page says how they will work when they open, and there is no sign-up today."],
      ["Does Townhall Records promise that an RWA election is valid?", "No. It is software only and does not promise that any meeting or election meets the law. Please ask the RWA's lawyer."],
      ["Is there a rupee price for Delhi?", RUPEE_PRICES + " The same prices apply in Delhi."],
    ],
  },
];

type Overview = { title: string; h1a: string; h1b: string; desc: string; kicker: string; lead: string; faq: Card[] };
const HOME_PAGE: Overview = {
  title: "RWA, AOA and housing society software in India for voting, AGMs and records | Townhall Records",
  h1a: "RWA, AOA and housing society software in India for", h1b: "voting, AGMs and records",
  desc: "Townhall Records is built to help resident welfare associations (RWA), apartment owners associations (AOA) and housing societies in India with the member list, quorum, general body meetings and committee elections. Pages for Maharashtra, Karnataka and Delhi. Not open to the public yet. Rupee prices (1 US dollar = 90 rupees) are shown on the page.",
  kicker: "For RWAs, AOAs and housing societies in India",
  lead: "Townhall Records is built to help a resident welfare association (RWA), apartment owners association (AOA) or housing society keep its member list, count who is at a general body meeting, take votes and run a committee election, with every step dated and timed. Each state has its own laws and its own words, so there is one page for each.",
  faq: [
    ["Which places does the India site cover?", "Maharashtra, Karnataka and Delhi, with a page for each. Other states have no page yet."],
    ["Is Townhall Records open to RWAs and societies yet?", "No. The four products are not open to the public yet, and there is nothing to buy today. These pages describe how they will work when they open."],
    ["Does one page cover all of India?", "No. Housing societies and apartment associations are governed by state laws, so there is a separate page for Maharashtra, Karnataka and Delhi, each naming its own laws."],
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

const NAV = [["Maharashtra", "/maharashtra"], ["Karnataka", "/karnataka"], ["Delhi", "/delhi"], ["Pricing", `${HOME}/pricing`]];
const header = (bare = false) => `${MARK}
<a class="skip" href="#main">Skip to the content</a>
<header class="top"><div class="wrap"><a class="brand" href="/"><img src="/logo-mark.svg" alt="" width="38" height="38"><span>Townhall Records<small>A must for every housing society and RWA</small></span></a>${bare ? "" : `
<button type="button" class="menubtn" id="menubtn" aria-expanded="false" aria-controls="mainnav">Menu</button>
<nav id="mainnav" aria-label="Main">${NAV.map(([t, h]) => `<a class="nl" href="${h}">${t}</a>`).join("")}<button type="button" class="themebtn" id="themebtn" aria-pressed="false"><i aria-hidden="true"></i><span>Dark</span></button><a class="btn" href="${HOME}/contact">Talk to us</a></nav>`}${LOGIN}</div></header>`;
const footer = () => `<footer class="foot"><div class="wrap"><div class="cols">
<div><div class="brandline"><img src="/logo-mark.svg" alt="" width="32" height="32"><span>Townhall Records</span></div><p>Meetings, voter lists and elections for RWAs, apartment owners associations and housing societies in India. Not open to the public yet.</p></div>
<div><h2>Products</h2><ul>${PRODUCT_LINKS.map(([n, h, l]) => `<li><a href="${h}"><img src="${l}" alt="" width="22" height="22">${n}</a></li>`).join("")}</ul></div>
<div><h2>This site</h2><ul><li><a href="/">Home</a></li>${NAV.slice(0, 3).map(([t, h]) => `<li><a href="${h}">${t}</a></li>`).join("")}<li><a href="${HOME}/pricing">Pricing</a></li><li><a href="${HOME}/contact">Contact</a></li></ul></div>
<div><h2>Legal</h2><ul><li><a href="${HOME}/privacy">Data and privacy</a></li><li><a href="${HOME}/terms">Terms</a></li></ul></div>
</div><div class="legalline"><span>Townhall Records is software owned by ${OWNER}, a sole proprietorship in India.</span><span>&copy; 2026 Rajat Agarwal. All rights reserved.</span><span>Website version ${VERSION}</span></div></div></footer>`;

const jsonld = (...o: object[]) => o.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n");
const faqLd = (faq: Card[]) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const org = (desc: string, area: unknown) => ({ "@context": "https://schema.org", "@type": "Organization", name: "Townhall Records", url: HOST + "/", logo: HOST + "/logo-mark.svg", parentOrganization: { "@type": "Organization", name: OWNER }, description: desc, areaServed: area, contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: "+91-9650397480", email: MAIL, availableLanguage: [LANG] } });
const app = (url: string, desc: string, area: unknown) => ({ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Townhall Records", url, applicationCategory: "BusinessApplication", operatingSystem: "Web", description: desc, areaServed: area, publisher: { "@type": "Organization", name: OWNER } });

function shell(o: { title: string; desc: string; url: string; ld: string; body: string; noindex?: boolean; bare?: boolean }) {
  const meta = o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${o.url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Townhall Records"><meta property="og:title" content="${attr(o.title)}"><meta property="og:description" content="${attr(o.desc)}"><meta property="og:url" content="${o.url}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${attr(o.title)}"><meta name="twitter:description" content="${attr(o.desc)}">`;
  return `<!doctype html>
<html lang="${LANG}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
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
const band = (who: string) => `<section class="band"><div class="wrap"><h2>Not open to the public yet. <em>Built to help the members.</em></h2><p>Talk to us about a first meeting or election for ${esc(who)}.</p>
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
<section class="s" id="law"><div class="wrap"><div class="kicker">${esc(p.lawNames.join(" and "))}</div><h2>${esc(p.lawH2)}</h2>
<p class="lede">${esc(p.lawIntro)}</p>
<div class="card"><ul class="tick">${p.lawPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
<p class="note">${esc(p.lawMore)} ${esc(LEGAL)} ${esc(SOFTWARE_ONLY)}</p></div></section>
<section class="s alt" id="software"><div class="wrap"><div class="kicker">Software</div><h2>${esc(p.softH2)}</h2>
<p class="lede">${esc(p.softIntro)}</p>
<div class="grid g4">${productCards(p.products)}</div>
<p class="note">${esc(RUPEE_PRICES)} See the <a href="${HOME}/pricing">pricing page</a> on the home site. ${esc(PAY)}</p></div></section>
<section class="s" id="voting"><div class="wrap"><div class="kicker">Voting and meetings</div><h2>${esc(p.voteH2)}</h2>
<div class="grid g2"><div class="card">${p.vote.map((x) => `<p class="muted">${esc(x)}</p>`).join("")}</div>
<div class="card"><ul class="tick">${p.voteTicks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
<div class="grid g2 gap">${p.meet.map((x) => `<div class="card"><p class="muted">${esc(x)}</p></div>`).join("")}</div></div></section>
<section class="s alt" id="records"><div class="wrap"><div class="kicker">Records</div><h2>${esc(p.recH2)}</h2>
<div class="grid g2">${p.rec.map((x) => `<div class="card"><p class="muted">${esc(x)}</p></div>`).join("")}</div></div></section>
${faqHtml(p.name, p.faq)}
${band("a society or association in " + p.name)}`;
  return shell({ title: p.title, desc: p.desc, url, body, ld: jsonld(org(p.desc, "IN"), app(url, p.desc, p.area), faqLd(p.faq)) });
}

function renderHome(): string {
  const h = HOME_PAGE, url = HOST + "/";
  const cards = PLACES.map((p) => `<article class="card mcard"><h3>${esc(p.name)}</h3><p>${esc(p.lawNames.map((n) => n.replace(/, \d{4}$/, "")).join("; "))}</p><a class="more" href="/${p.slug}" aria-label="RWA and society software for ${esc(p.name)}">${esc(p.name)} page &rarr;</a></article>`).join("");
  const body = `<section class="hero slim"><div class="wrap"><div><div class="kicker">${esc(h.kicker)}</div><p class="soon"><span><b>Not open to the public yet.</b> This site describes how Townhall Records will work when it opens.</span></p>
<h1>${esc(h.h1a)} <em>${esc(h.h1b)}</em></h1>
<p class="lead">${esc(h.lead)}</p>
<p class="muted">${esc(LEGAL)}</p>
<div class="row"><a class="btn" href="${HOME}/contact">Talk to us</a><a class="btn ghost" href="#places">Choose a state</a></div></div></div></section>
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
<section class="s" id="places"><div class="wrap"><div class="kicker">States</div><h2>The law differs <em>from state to state</em></h2>
<p class="lede">Housing societies and apartment associations are governed by state laws in India, so each page below names that state's laws and uses that state's words: housing society and managing committee in Maharashtra, AOA in Karnataka, RWA and group housing society in Delhi.</p>
<div class="grid g3">${cards}</div>
<p class="note">Other states have no page yet, and there is nothing on this site about their laws. ${esc(LEGAL)}</p></div></section>
<section class="s alt" id="software"><div class="wrap"><div class="kicker">Software</div><h2>Four products. <em>Start with one.</em></h2>
<p class="lede">Start with the Voter List and add the others at the difference. Meetings and Elections are sold only with the Voter List. All four will work on paper in the room, online on phones, or both, on one dated record.</p>
<div class="grid g4">${productCards(["Keep one correct list of the members entitled to vote.", "Check members in and count the quorum as it happens.", "Take up each agenda item and vote on it, with the result on record.", "Run a committee election by the society's own rules."])}</div>
<p class="note">${esc(RUPEE_PRICES)} See the <a href="${HOME}/pricing">pricing page</a> on the home site. ${esc(PAY)} ${esc(SOFTWARE_ONLY)}</p></div></section>
${faqHtml("RWAs and societies", h.faq)}
${band("an RWA or housing society")}`;
  return shell({ title: h.title, desc: h.desc, url, body, ld: jsonld(org(h.desc, "IN"), app(url, h.desc, { "@type": "Country", name: "India" }), faqLd(h.faq)) });
}

function render404(): string {
  const body = `<div class="wrap legal"><h1>This page <em>could not be found</em></h1>
<div class="card"><p class="muted">The address may have been typed a little differently, or the page may have moved. Nothing is wrong with the home page.</p>
<p><a class="btn" href="/">Go to the India home page</a></p></div></div>`;
  return shell({ title: "Page not found | Townhall Records", desc: "This page could not be found.", url: HOST + "/404", body, ld: "", noindex: true, bare: true });
}

writeFileSync("site/rwa/index.html", renderHome());
for (const p of PLACES) writeFileSync(`site/rwa/${p.slug}.html`, renderPlace(p));
writeFileSync("site/rwa/404.html", render404());
console.log("wrote", PLACES.length + 2, "rwa pages");
