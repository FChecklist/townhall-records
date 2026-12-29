// Authoring helper for the five state pages on hoa.townhall-records.com (website 0.6.0, step T3, wave 1 USA):
// site/hoa/california.html, florida.html, texas.html, arizona.html, colorado.html.
// Run from the repo root:  bun scripts/make-hoa-states.ts
// It writes ONLY those five .html files. The header and footer are copied from site/hoa/index.html (one source of truth), so the Log in button,
// the footer and the version always match the other hoa pages. Each page is written for its own state (own law, own words); nothing is a copy with a name swapped.
// Every legal fact below was read on 3 Dec 2026 from the official legislature source named in REPORT.md. If a fact could not be confirmed, it is not here.
import { readFileSync, writeFileSync } from "node:fs";

const HOST = "https://hoa.townhall-records.com";
const LEGAL = "This page gives general information, not legal advice. Please check your governing documents and the law with your own lawyer.";
const PAY = "All payments will be made in Moneypenny Credits, paid to IT Services by Rajat Agarwal through its Razorpay account.";
const OWNER = "IT Services by Rajat Agarwal";

type Card = [string, string];
type State = {
  slug: string; name: string; short: string;
  title: string; h1a: string; h1b: string; desc: string; kicker: string; lead: string;
  lawName: string; lawH2: string; lawIntro: string; lawPoints: string[]; lawMore: string;
  softH2: string; softIntro: string; products: [string, string, string, string]; // voter list, attendance, meetings, elections
  voteH2: string; vote: string[]; voteTicks: string[];
  recH2: string; rec: string[];
  meetH2: string; meet: string[];
  faq: Card[];
};

const STATES: State[] = [
  {
    slug: "california", name: "California", short: "CA",
    title: "California HOA software for voting, elections and records | Townhall Records",
    h1a: "California HOA software for", h1b: "voting, elections and records",
    desc: "Townhall Records is built to help California homeowners associations with the member list, quorum, meetings and director elections. Not open to the public yet. When it opens: pay per use, from US$49, in US dollars.",
    kicker: "For homeowners associations in California",
    lead: "Townhall Records is built to help a California association keep its member list, count the quorum, take votes and run director elections, with every step dated and timed. California calls these communities common interest developments.",
    lawName: "Davis-Stirling Common Interest Development Act",
    lawH2: "The law in California: the Davis-Stirling Act",
    lawIntro: "California's rules for HOAs are in the Davis-Stirling Common Interest Development Act, which begins at section 4000 of the Civil Code. The Act gives itself that name. These are a few plain points from it.",
    lawPoints: [
      "A common interest development is a community apartment project, a condominium project, a planned development or a stock cooperative (Civil Code section 4100).",
      "Governing documents means the declaration and the other documents, such as bylaws, operating rules and articles of incorporation, that govern the community or the association (section 4150).",
      "Elections on assessments that legally need a vote, on electing and removing directors, on changes to the governing documents and on exclusive use of common area are to be held by secret ballot (section 5100).",
      "The association is to select an independent third party as inspector of elections, either one person or three (section 5110).",
      "Notice of a board meeting is to be given at least four days ahead and is to carry the agenda, with exceptions the Act lists, and members may attend board meetings except in executive session (sections 4920 and 4925).",
      "Association records include agendas and minutes, and the minutes of member and board meetings stay open to member inspection permanently (sections 5200 and 5210).",
    ],
    lawMore: "That is a short list. The Act has many more rules than these.",
    softH2: "Software for a California association",
    softIntro: "Four tools in three packages, and a California association will be able to start with the Voter List and move to Meeting or Election Management at the difference. Meeting and Election Management include the voter list and attendance.",
    products: [
      "One list of the memberships entitled to vote, kept in one place, so the board, the manager and the inspector of elections read the same list.",
      "Check members in at an annual or special meeting and watch the quorum count live, where the governing documents call for one.",
      "Take up each item on the posted agenda, vote on it, and keep the result with its date and time.",
      "Run a director election by secret ballot, on paper, online or both, with one count at the end.",
    ],
    voteH2: "Voting and elections, with a secret ballot",
    vote: [
      "California points to the secret ballot for its main association elections, and to an inspector of elections who is independent of the board. Townhall Records is built around the same two ideas: a home is recorded as having voted and never what it voted, and the count is done by the software.",
      "The association still picks its own inspector of elections, writes its own operating rules and sets its own dates. Townhall Records will give that person a dated record of the ballots received and the count, and will not take their place.",
    ],
    voteTicks: ["Paper ballots entered by officers, phone ballots, or both in one election.", "A receipt code for each online voter, with no choice shown.", "The count done by the software, with the paper kept as a second proof."],
    recH2: "Records that members can read",
    rec: [
      "In California, members have a statutory right to inspect association records, and minutes are kept open to them permanently. Townhall Records will keep the meeting record, the attendance, the votes and the count with a date and time on each entry.",
      "When an event ends, the full record will be published and any member will be able to download it. Names and contact details show as **** on every public page, and dates and times never do.",
    ],
    meetH2: "Meetings: agenda, attendance and votes",
    meet: [
      "A board meeting starts with a notice and an agenda. Townhall Records will let the secretary build the agenda first, then record who was present, whether a quorum was reached and how each item was voted.",
      "Members who cannot come to the room will be able to attend and vote from a phone, in the same meeting, on the same record.",
    ],
    faq: [
      ["What is the Davis-Stirling Act?", "It is California's law for common interest developments, found in the Civil Code from section 4000. This page gives only a short summary, and the association's lawyer can say which parts apply to a given community."],
      ["Does California ask for a secret ballot in director elections?", "The Act says elections on assessments that legally need a vote, on electing and removing directors, on amending the governing documents and on exclusive use of common area are to be held by secret ballot (Civil Code section 5100). Townhall Records will support a secret ballot, but the association stays responsible for how it runs its election."],
      ["Can a California association use Townhall Records today?", "No. The three products are not open to the public yet, and there is nothing to buy today. This page describes how they will work when they open."],
      ["Will the software make an election follow California law?", "No. Townhall Records is software only and does not promise that any meeting or election meets a particular state's law. Boards should check with the association's attorney."],
    ],
  },
  {
    slug: "florida", name: "Florida", short: "FL",
    title: "Florida HOA software for board elections, voting and official records | Townhall Records",
    h1a: "Florida HOA software for", h1b: "board elections, voting and official records",
    desc: "Townhall Records is built to help Florida homeowners' associations with the parcel owner list, quorum, member meetings and board elections. Not open to the public yet. When it opens: pay per use, from US$49, in US dollars.",
    kicker: "For homeowners' associations in Florida",
    lead: "Townhall Records is built to help a Florida association keep the roll of parcel owners, count the quorum at a members' meeting, record votes and run a board election, with each step dated and timed.",
    lawName: "Chapter 720, Florida Statutes",
    lawH2: "The law in Florida: Chapter 720",
    lawIntro: "Florida's law for homeowners' associations is Chapter 720 of the Florida Statutes, headed Homeowners' Associations. Section 720.3015 says the chapter may be cited as the Homeowners' Association Act. A few plain points follow.",
    lawPoints: [
      "In the chapter, a homeowners' association is a Florida corporation responsible for the operation of a community, in which membership is a mandatory condition of parcel ownership (section 720.301).",
      "Governing documents are the recorded declaration of covenants, together with the articles of incorporation and the bylaws of the association (section 720.301).",
      "Elections of directors must be conducted in accordance with the procedures in the association's governing documents (section 720.306(9)).",
      "Unless the bylaws set a lower number, a quorum at a meeting of the members is 30 percent of the total voting interests (section 720.306(1)).",
      "Meetings of the board must be open to all members, with a narrow exception for meetings between the board and its attorney about proposed or pending litigation (section 720.303(2)).",
      "Official records are to be kept for at least 7 years, or longer if the governing documents say so, and include the minutes of all meetings of the board and of the members (section 720.303(4)).",
    ],
    lawMore: "The association's lawyer should read the current text of the chapter.",
    softH2: "Software for a Florida homeowners' association",
    softIntro: "Four tools in three packages. A Florida association will be able to start with the Voter List and move to Meeting or Election Management at the difference. Meeting and Election Management include the voter list and attendance.",
    products: [
      "A current roll of parcel owners and their voting interests, held once, so a ballot goes to the right person.",
      "Check parcel owners in and count voting interests toward the quorum as they arrive, in person or from a phone.",
      "Move through the agenda of a members' meeting, vote on each matter, and keep the outcome with its date and time.",
      "Run the election of directors by the procedure in the association's own governing documents, on paper, online or both.",
    ],
    voteH2: "Board elections and member voting",
    vote: [
      "The chapter sends an association back to its own governing documents for how directors are elected, so the association's procedure is what matters. Townhall Records will let the association set that procedure before the election opens: who may vote, how nominations work and what counts as a majority.",
      "Townhall Records will keep any proxies and ballots that the association allows on the same record, with each entry dated and timed. Nobody counts by hand.",
    ],
    voteTicks: ["Nominations and the ballot built from the association's own rules.", "Proxies, paper ballots and phone ballots in one election.", "A published count that any member can read afterwards."],
    recH2: "Official records, kept in order",
    rec: [
      "Florida uses the words official records for what an association must keep, and sets a minimum keeping period. Townhall Records will produce a dated record of each meeting and election that the association can place with its other official records.",
      "The record will list who was checked in, whether the quorum was reached, each vote and the count. Once published it cannot be quietly rewritten. Members will be able to download it.",
    ],
    meetH2: "Meetings of the board and of the members",
    meet: [
      "Board meetings in Florida are open to members, and members' meetings follow the bylaws and the quorum rule above. Townhall Records will help the secretary run both: an agenda, a check-in list, a live count and the result of each vote.",
      "Parcel owners who live elsewhere for part of the year will be able to vote from a phone, while others vote on paper in the room, on one record.",
    ],
    faq: [
      ["Which Florida law covers homeowners' associations?", "Chapter 720 of the Florida Statutes, headed Homeowners' Associations. This page covers that chapter only, and the association's lawyer can say whether it fits a given community."],
      ["What does Florida say about the quorum at a members' meeting?", "Unless the bylaws provide a lower number, a quorum is 30 percent of the total voting interests (section 720.306(1)). The bylaws of each association come first, so please read them."],
      ["Is Townhall Records open to Florida associations yet?", "Not yet. The three products are not open to the public yet. This page describes how they will work when they open, and there is no sign-up today."],
      ["Does the software promise a Florida election will be valid?", "No. Townhall Records is software only and does not promise that any meeting or election meets a particular state's law. The association and its attorney stay in charge."],
    ],
  },
  {
    slug: "texas", name: "Texas", short: "TX",
    title: "Texas HOA software for owner voting, elections and records | Townhall Records",
    h1a: "Texas HOA software for", h1b: "owner voting, elections and records",
    desc: "Townhall Records is built to help Texas property owners' associations with the owner list, quorum, meetings, ballots and board elections. Not open to the public yet. When it opens: pay per use, from US$49, in US dollars.",
    kicker: "For property owners' associations in Texas",
    lead: "Townhall Records is built to help a Texas property owners' association keep its owner list, count the quorum, collect signed and electronic ballots and run a board election, with every step dated and timed.",
    lawName: "Texas Residential Property Owners Protection Act",
    lawH2: "The law in Texas: Property Code Chapter 209",
    lawIntro: "Texas keeps its main HOA rules in Chapter 209 of the Property Code, which section 209.001 names the Texas Residential Property Owners Protection Act. Here are a few plain points from it.",
    lawPoints: [
      "A property owners' association is one that represents the owners of property in a residential subdivision, has a membership made up mainly of those owners, and manages or regulates the subdivision for their benefit (section 209.002).",
      "Dedicatory instrument is the chapter's word for the governing papers: the restrictions or declaration, the bylaws, and the association's properly adopted rules (section 209.002).",
      "Regular and special board meetings must be open to owners, but the board may adjourn into closed executive session for the matters the section lists (section 209.0051).",
      "The association must make its books and records open and reasonably available for examination by an owner, who may also ask for copies (section 209.005).",
      "A vote in an election to fill a board position generally has to be in writing and signed by the member, and an association may adopt rules to allow a secret ballot (section 209.0058).",
      "An owner's vote may be cast in person or by proxy, by absentee ballot, by electronic ballot, or by a method of representative voting that the dedicatory instrument provides, subject to the conditions in the section (section 209.00592).",
    ],
    lawMore: "The chapter has more sections on records, notices and votes. The association's lawyer can say which apply.",
    softH2: "Software for a Texas property owners' association",
    softIntro: "Four tools in three packages. A Texas association will be able to start with the Voter List and move to Meeting or Election Management at the difference. Meeting and Election Management include the voter list and attendance.",
    products: [
      "One owner list for the subdivision, so ballots and notices go to the right owner and the board works from the same list.",
      "Check owners in at a meeting, count those present and those who voted ahead by absentee or electronic ballot, and show the quorum as it builds.",
      "Open board and owner meetings with an agenda, vote on each item, and keep each outcome dated and timed.",
      "Run a board election with signed or electronic ballots under the association's own rules, on paper, online or both.",
    ],
    voteH2: "Ballots and elections that can be shown afterwards",
    vote: [
      "Texas speaks of ballots that are written and signed, and of electronic and absentee ballots. Townhall Records will record each ballot as it is received, with the time, whether it came on paper or from a phone, and whether the owner later voted in person.",
      "Each owner on the list will get the vote that the dedicatory instrument gives, and a secret ballot will show an owner as having voted and never what was voted. The association writes the rules, and the software only follows them.",
    ],
    voteTicks: ["Paper ballots entered by an officer, electronic ballots from a phone, or both.", "A receipt code for each electronic voter that proves the ballot was counted.", "The count and the list of who voted, published when the event ends."],
    recH2: "Books and records an owner can ask to see",
    rec: [
      "Texas gives an owner the right to examine the association's books and records, and the chapter sets a time for the association to answer a written request. Section 209.005 counts the reply time in business days, starting with ten, and Townhall Records does not change it.",
      "What the software will add is its own dated record of each meeting and election: the owner list used, the attendance, the ballots and the count. The association can place that record with its other books and records.",
    ],
    meetH2: "Open board meetings and owner meetings",
    meet: [
      "Because board meetings are open to owners, the notice and the agenda matter. Townhall Records will let the manager or secretary prepare the agenda, record who attended and keep the result of each vote.",
      "Where the board goes into executive session, the software will let the secretary mark that part of the record, and the association decides what is published.",
    ],
    faq: [
      ["What is Chapter 209 of the Texas Property Code?", "It is the chapter that section 209.001 names the Texas Residential Property Owners Protection Act. It covers property owners' associations in residential subdivisions. This page names a few of its sections and does not summarise all of them."],
      ["Do Texas owners have to vote on signed ballots?", "Section 209.0058 says a vote to fill a board position generally must be in writing and signed by the member, and that electronic votes under section 209.00592 count as written and signed ballots. Please read the section or ask the association's lawyer how it applies."],
      ["Can Texas associations use Townhall Records now?", "No. The products are not open to the public yet. When they open, an association will be able to start with the Voter List and move to Meeting or Election Management at the difference."],
      ["Does Townhall Records vouch for a Texas election?", "No. It is software only and does not promise that any meeting or election meets a particular state's law. The association's attorney should be asked."],
    ],
  },
  {
    slug: "arizona", name: "Arizona", short: "AZ",
    title: "Arizona HOA software for member voting, board elections and records | Townhall Records",
    h1a: "Arizona HOA software for", h1b: "member voting, board elections and records",
    desc: "Townhall Records is built to help Arizona planned community associations with the member list, quorum, absentee ballots and board elections. Not open to the public yet. When it opens: pay per use, from US$49, in US dollars.",
    kicker: "For planned community associations in Arizona",
    lead: "Townhall Records is built to help an Arizona planned community association keep its member list, count the quorum, handle absentee ballots and run board elections, with every step dated and timed.",
    lawName: "A.R.S. Title 33, Chapter 16 (Planned Communities)",
    lawH2: "The law in Arizona: Planned Communities, A.R.S. Title 33, Chapter 16",
    lawIntro: "Arizona's law for HOAs is Chapter 16 of Title 33 of the Arizona Revised Statutes, headed Planned Communities, sections 33-1801 to 33-1821. A few plain points follow.",
    lawPoints: [
      "The chapter applies to all planned communities (section 33-1801).",
      "An association is a nonprofit corporation or unincorporated association of owners, created under a declaration, that has the power to assess its members. The community documents are the declaration, the bylaws, the articles of incorporation if any, and the rules if any (section 33-1802).",
      "Meetings of the members' association and of the board of directors, and regularly scheduled committee meetings, are open to all members, who may attend and speak at an appropriate time, with the exceptions the section lists (section 33-1804).",
      "The financial and other records of the association are to be made reasonably available for examination by any member, and the association has ten business days to fulfill a request for examination (section 33-1805).",
      "After the period of declarant control, votes may not be cast by proxy. The association is to provide for votes in person and by absentee ballot, and may also allow other delivery such as e-mail or fax (section 33-1812).",
      "Ballots, envelopes and related materials, including sign-in sheets if used, are to be kept and made available for member inspection for at least one year after an election (section 33-1812).",
    ],
    lawMore: "These are only some of the sections. Arizona law changes from time to time, so the current text should be read.",
    softH2: "Software for an Arizona planned community",
    softIntro: "Four tools in three packages. An Arizona association will be able to start with the Voter List and move to Meeting or Election Management at the difference. Meeting and Election Management include the voter list and attendance.",
    products: [
      "A single member list for the community, so each home gets its ballot and the board reads the same list.",
      "Check members in and count the quorum, including members who sent an absentee ballot, as the meeting begins.",
      "Hold an open meeting with an agenda, vote on each matter and keep the result with its date and time.",
      "Run a board election with absentee ballots, e-mailed ballots where the association allows them, and in-room voting, in one count.",
    ],
    voteH2: "Absentee ballots and board elections",
    vote: [
      "Arizona asks associations to provide for voting in person and by absentee ballot, and lets them add e-mail or fax delivery. Townhall Records will keep each of these on one record: when the ballot went out, when it came back and whether it was counted.",
      "Section 33-1812 sets out what such a ballot must show, including each proposed action, a chance to vote for or against it, and that it is valid for only one election or meeting. The association sets the deadline and the rules, and Townhall Records will follow the settings the association chooses.",
    ],
    voteTicks: ["Absentee, e-mailed and in-room ballots on the same record.", "A ballot that expires after the one election or meeting it was made for.", "Ballot records kept so that members can inspect them later, as the association decides."],
    recH2: "Records that members can examine",
    rec: [
      "Arizona lets a member, or a person the member names in writing, examine the association's financial and other records, and does not allow a charge for simply reviewing them. Townhall Records is not the association's whole record system, and does not change that duty.",
      "What it will add is a dated record of each meeting and election, and the ballot materials for it, published when the event ends so that members can download and read them.",
    ],
    meetH2: "Open meetings and agendas",
    meet: [
      "Because member and board meetings are open to members, the agenda and the attendance list matter. Townhall Records will help the secretary prepare the agenda, check members in, show the quorum and record each vote.",
      "A member who cannot come to the room will be able to vote from a phone in the same meeting, with each action dated and timed.",
    ],
    faq: [
      ["What is the Arizona law for HOAs called?", "It is Chapter 16 of Title 33 of the Arizona Revised Statutes, headed Planned Communities, sections 33-1801 to 33-1821. This page covers that chapter only, and the association's lawyer can say whether it fits a given community."],
      ["Does Arizona allow absentee ballots?", "Section 33-1812 says the association is to provide for votes in person and by absentee ballot, and may also provide other delivery such as e-mail or fax. It also sets what an absentee ballot must contain. Please read it with the association's lawyer."],
      ["Is Townhall Records open to Arizona associations yet?", "No. The three products are not open to the public yet. This page says how they will work when they open."],
      ["Will Townhall Records confirm that an Arizona vote is lawful?", "No. It is software only and does not promise that any meeting or election meets a particular state's law. Boards should check with the association's attorney."],
    ],
  },
  {
    slug: "colorado", name: "Colorado", short: "CO",
    title: "Colorado HOA software for voting, elections and records | Townhall Records",
    h1a: "Colorado HOA software for", h1b: "voting, elections and records",
    desc: "Townhall Records is built to help Colorado unit owners' associations with the owner list, quorum, meetings and board elections. Not open to the public yet. When it opens: pay per use, from US$49, in US dollars.",
    kicker: "For unit owners' associations in Colorado",
    lead: "Townhall Records is built to help a Colorado association keep its owner list, take attendance, record votes and run board elections, with each step dated and timed. Colorado law calls these communities common interest communities.",
    lawName: "Colorado Common Interest Ownership Act",
    lawH2: "The law in Colorado: the Common Interest Ownership Act",
    lawIntro: "Colorado's law for HOAs is the Colorado Common Interest Ownership Act, in Colorado Revised Statutes title 38, article 33.3. Two plain points follow.",
    lawPoints: [
      "The Act speaks of unit owners' associations, and of the declaration, bylaws, and rules and regulations of a common interest community (as defined in section 38-33.3-103).",
      "Section 38-33.3-317 is headed Association records. It sets out records the association must maintain and speaks of an owner's inspection and copying of association records.",
    ],
    lawMore: "For meetings and elections, the declaration, bylaws and rules of the association, read together with the Act, set the process. The association's lawyer can say which sections apply.",
    softH2: "Software for a Colorado association",
    softIntro: "Four tools in three packages, and a Colorado association will be able to start with the Voter List and move to Meeting or Election Management at the difference. Meeting and Election Management include the voter list and attendance.",
    products: [
      "One owner list for the community, kept in a single place and shared by the board and the manager.",
      "Check owners in at a meeting and show the count of those present, so the quorum is plain to everybody in the room.",
      "Work through the agenda of an owners' meeting, vote on each item and keep the outcome dated and timed.",
      "Run an board election by the association's own rules, on paper, online or both.",
    ],
    voteH2: "Voting and board elections",
    vote: [
      "In Colorado, as elsewhere, an association's own documents carry much of the detail of an election. Townhall Records will let the association set its rules before the election opens, and will count the ballots by software.",
      "A home will be recorded as having voted and never what it voted. Owners who prefer paper will be able to vote on paper, and owners on phones will vote on phones, in the same election.",
    ],
    voteTicks: ["The association's own rules fixed before the vote.", "Paper and phone ballots on one record.", "A receipt code for online voters, and a published count."],
    recH2: "Association records, from the owner's side",
    rec: [
      "The Act has a section on association records, and an owner who wants to see them will look there. Townhall Records will not stand in for the association's records, but it will add its own dated record of each meeting and election.",
      "That record will show who was checked in, how each item was decided and the count, and will be published when the event ends so that any owner can download it.",
    ],
    meetH2: "Owners' meetings and board meetings",
    meet: [
      "A meeting of owners and a meeting of the board are both easier to follow with a clear agenda and a clear list of who attended. Townhall Records will help prepare both and will keep the votes in order.",
      "Owners who cannot come in person will be able to join from a phone on the same record.",
    ],
    faq: [
      ["What is the Colorado Common Interest Ownership Act?", "It is Colorado's law for common interest communities, in Colorado Revised Statutes title 38, article 33.3. It uses the term unit owners' association. This page names it and points to its section on association records, and does not summarise the rest."],
      ["Where do Colorado's rules on association records sit?", "Section 38-33.3-317 of the Act is headed Association records. It covers records the association must maintain and owners' inspection and copying of them. The association's lawyer can say how it applies."],
      ["Is Townhall Records open to Colorado associations yet?", "No. The three products are not open to the public yet, and there is nothing to buy today. This page describes how they will work when they open."],
      ["Does Townhall Records promise that a Colorado election meets the law?", "No. It is software only and does not promise that any meeting or election meets a particular state's law. Please ask the association's attorney."],
    ],
  },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s: string) => esc(s).replace(/"/g, "&quot;");

const index = readFileSync("site/hoa/index.html", "utf8");
const HEADER = index.slice(index.indexOf('<div class="mark139"'), index.indexOf("</header>") + 9); // the 139 mark, skip link and header with the Log in button
const FOOTER = index.slice(index.indexOf("<footer"));
const HEAD_ICON = '<link rel="icon" href="/logo-mark.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css?v=10"><script src="/theme.js?v=1"></script>';

const PRODUCT_LINKS: Array<[string, string, string, string]> = [
  ["Voter List", "/voter-list", "/logo-voter-list.svg", "p-voter"], ["Attendance and Quorum", "/attendance", "/logo-attendance.svg", "p-attend"],
  ["Meetings", "/meetings", "/logo-meetings.svg", "p-meet"], ["Elections", "/elections", "/logo-elections.svg", "p-elect"],
];

function render(s: State): string {
  const url = `${HOST}/${s.slug}`;
  const org = { "@context": "https://schema.org", "@type": "Organization", name: "Townhall Records", url: HOST + "/", logo: HOST + "/logo-mark.svg", parentOrganization: { "@type": "Organization", name: OWNER }, description: s.desc, areaServed: "US", contactPoint: { "@type": "ContactPoint", contactType: "customer support", telephone: "+91-9650397480", email: "grievance@townhall-records.com", availableLanguage: ["en"] } };
  const app = { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Townhall Records", url, applicationCategory: "BusinessApplication", operatingSystem: "Web", description: s.desc, areaServed: { "@type": "State", name: s.name }, publisher: { "@type": "Organization", name: OWNER } };
  const faq = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: s.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const ld = [org, app, faq].map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n");
  const cards = s.products.map((t, i) => { const [n, href, logo, cls] = PRODUCT_LINKS[i]!; return `<article class="card pcard ${cls}"><span class="ico ${cls}"><img src="${logo}" alt="" width="34" height="34"></span><span class="tag">Not open yet</span><h3>${n}</h3><p class="muted">${esc(t)}</p><a class="more" href="${href}" aria-label="Learn more about ${n}">Learn more &rarr;</a></article>`; }).join("");
  return `<!doctype html>
<html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(s.title)}</title>
<meta name="description" content="${attr(s.desc)}">
<meta name="theme-color" content="#F6F3EA" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0E1520" media="(prefers-color-scheme: dark)"><meta name="color-scheme" content="light dark">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Townhall Records"><meta property="og:title" content="${attr(s.title)}"><meta property="og:description" content="${attr(s.desc)}"><meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${attr(s.title)}"><meta name="twitter:description" content="${attr(s.desc)}">
${HEAD_ICON}
${ld}
</head><body>${HEADER}
<main id="main">
<section class="hero slim"><div class="wrap"><div><div class="kicker">${esc(s.kicker)}</div><p class="soon"><span><b>Not open to the public yet.</b> This page describes how it will work when it opens.</span></p>
<h1>${esc(s.h1a)} <em>${esc(s.h1b)}</em></h1>
<p class="lead">${esc(s.lead)}</p>
<p class="muted">${esc(LEGAL)}</p>
<div class="row"><a class="btn" href="/contact">Talk to us</a><a class="btn ghost" href="#law">The law in ${esc(s.name)}</a></div></div></div></section>
<section class="s" id="law"><div class="wrap"><div class="kicker">${esc(s.lawName)}</div><h2>${esc(s.lawH2)}</h2>
<p class="lede">${esc(s.lawIntro)}</p>
<div class="card"><ul class="tick">${s.lawPoints.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>
<p class="note">${esc(s.lawMore)} ${esc(LEGAL)} Townhall Records is software only; it does not promise that any meeting or election meets a particular state's law.</p></div></section>
<section class="s alt" id="software"><div class="wrap"><div class="kicker">Software</div><h2>${esc(s.softH2)}</h2>
<p class="lede">${esc(s.softIntro)}</p>
<div class="grid g4">${cards}</div>
<p class="note">Prices will be per use, in US dollars, from US$49. See the <a href="/pricing">pricing page</a>. ${esc(PAY)}</p></div></section>
<section class="s" id="voting"><div class="wrap"><div class="kicker">Voting and elections</div><h2>${esc(s.voteH2)}</h2>
<div class="grid g2"><div class="card">${s.vote.map((p) => `<p class="muted">${esc(p)}</p>`).join("")}</div>
<div class="card"><ul class="tick">${s.voteTicks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div></div></div></section>
<section class="s alt" id="records"><div class="wrap"><div class="kicker">Records</div><h2>${esc(s.recH2)}</h2>
<div class="grid g2">${s.rec.map((p) => `<div class="card"><p class="muted">${esc(p)}</p></div>`).join("")}</div></div></section>
<section class="s" id="meetings"><div class="wrap"><div class="kicker">Meetings</div><h2>${esc(s.meetH2)}</h2>
<div class="grid g2">${s.meet.map((p) => `<div class="card"><p class="muted">${esc(p)}</p></div>`).join("")}</div></div></section>
<section class="s alt" id="faq"><div class="wrap"><div class="kicker">Questions</div><h2>Plain answers for ${esc(s.name)}</h2>
<div class="faq">${s.faq.map(([q, a]) => `<details class="card"><summary>${esc(q)}</summary><p class="muted">${esc(a)}</p></details>`).join("")}</div></div></section>
<section class="band"><div class="wrap"><h2>Not open to the public yet. <em>Built to help the association.</em></h2><p>Talk to us about a first meeting or election for ${/^[AEIOU]/.test(s.name) ? "an" : "a"} ${esc(s.name)} association.</p>
<a class="tel" href="tel:+919650397480">(+91) 96503 97480</a><br><p><a class="mail" href="mailto:grievance@townhall-records.com">grievance@townhall-records.com</a></p>
<a class="btn" href="/contact">Talk to us</a></div></section>
</main>
${FOOTER}`;
}

for (const s of STATES) writeFileSync(`site/hoa/${s.slug}.html`, render(s));
console.log("wrote", STATES.length, "state pages");
