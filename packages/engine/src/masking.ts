// Masking of personal data (Amendment A6) and a best-effort backstop scanner that catches the common ways a complete email or phone number could reach public output. It is NOT a proof: the real protection is masking at the source (see docs/KNOWN_ISSUES.md).
const stars = (n: number) => "*".repeat(Math.max(1, n));

/** The owner's rules for what anyone but the Organizer/Hosts may see. The number of stars never depends on the real length, so the length leaks nothing. */
const STARS = "*".repeat(6);

/** raman.kapoor@example.com -> ********poor@*****.com (the last 4 letters of the part before @, stars for the domain name, only the ending kept). Short names show fewer letters. It has no domain-looking part, so the scanner needs no exemption for it. */
export function maskEmail(email: string): string {
  const e = email.trim();
  const at = e.lastIndexOf("@");
  if (at < 1 || at === e.length - 1 || /\s/.test(e)) return "********@****";
  const local = Array.from(e.slice(0, at)), domain = e.slice(at + 1);
  const show = Math.min(4, Math.max(1, Math.floor(local.length / 2)));
  const tld = (domain.split(".").pop() ?? "").replace(/[^A-Za-z0-9]/g, "");
  return "********" + (local.length === 1 ? "*" : local.slice(local.length - show).join("")) + "@*****" + (domain.includes(".") && tld ? "." + tld : "");
}

/** 9876543210 -> ******3210 (only the last 4 digits; a leading 91 on a 12-digit number is dropped) */
export function maskPhone(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length < 6) return "******";
  return "*".repeat(d.length - 4) + d.slice(-4);
}

/** Rajat Agarwal -> Raj****** Aga****** (first 3 letters of the first name, of the middle name if any, and of the last name; a part of 3 letters or fewer shows 1 letter). */
export function maskName(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "*";
  const pick = w.length <= 2 ? w : [w[0]!, w[1]!, w[w.length - 1]!]; // first, middle (the second word), last
  return pick.map((x) => { if (/[0-9]/.test(foldText(x))) return "*" + STARS; const c = Array.from(x); return c.slice(0, c.length <= 3 ? 1 : 3).join("") + STARS; }).join(" ");
}

export interface ScanOptions {
  /** Known private values (full emails, phones, names). None of them may appear, case-insensitively. */
  forbidden?: string[];
}
export interface ScanFinding { kind: "email" | "phone" | "forbidden"; sample: string }

const EMAIL = /[\p{L}\p{N}._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/gu;
const SPACED_NUMBER = /(?<![A-Za-z0-9])\+?[\d(][\d\s()./-]{7,}\d(?![A-Za-z0-9])/g;
// audit AI: the mobile-number test is run on the raw digit run first. There is no date cut any more: a date such as 14-12-2026 10:30 starts with 1 or 2 (or 0), so it is never a 6-to-9 mobile number, and a grouped number such as 98 12 12 34 56 is no longer mistaken for a date.
const PHONE_SHAPES: RegExp[] = [
  /(?<![A-Za-z0-9])\+?91[\s-]?[6-9]\d{4}[\s-]?\d{5}(?![A-Za-z0-9])/g, // +91 98765 43210
  /(?<![A-Za-z0-9])[6-9]\d{4}[\s-]\d{5}(?![A-Za-z0-9-])/g, // 98765 43210
  /(?<![A-Za-z0-9-])\d{3}[\s-]\d{3}[\s-]\d{4}(?![A-Za-z0-9-])/g, // 987-654-3210
  /(?<!\d)0{1,2}91[6-9]\d{9}(?!\d)/g, // 0919876543210, 00919876543210 (dialling prefixes)
  /(?<!\d)[6-9]\d{4}\s*[,|_+:;*~]\s*\d{5}(?!\d)/g, // 98765,43210, 98765 | 43210, 98765, 43210
  /(?<!\d)91[6-9]\d{9}(?!\d)/g, // 919876543210 (a mobile number after 91 starts with 6 to 9)
  /(?<!\d)0\d{10}(?!\d)/g, // 09876543210 (trunk prefix)
  /(?<!\d)[6-9]\d{9}(?!\d)/gi, // 9876543210 (an Indian mobile number starts with 6 to 9, whatever word comes before it; a plain number such as Plot 1000000001 is not flagged)
];
/** Hashes, signatures and ids are long opaque tokens; they can contain runs of digits by chance, so they are not phone numbers. */
const OPAQUE = /[A-Za-z0-9_-]{14,}/g;
/** A run of 11+ hex characters / digits that includes at least one hex LETTER (an id or hash fragment). Real phone numbers have no letters. */
const HEXID = /(?<![A-Za-z0-9_-])(?=[0-9a-fA-F_-]*[a-fA-F])[0-9a-fA-F_-]{11,}(?![A-Za-z0-9_-])/g;

/** audit AJ: before any scan, every Unicode decimal digit (Devanagari, Arabic-Indic, fullwidth ...) becomes its ASCII digit and invisible format characters (zero-width, bidi marks, soft hyphen, BOM) are removed, so a number cannot hide behind other digits or invisible characters. */
const isNd = (cp: number) => cp >= 0 && /^\p{Nd}$/u.test(String.fromCodePoint(cp));
export function foldText(s: string): string {
  // audit AM: compatibility forms first (full-width and mathematical letters, superscript and circled digits become plain ones), then the invisible characters and fillers go,
  // then marks, then the look-alike dots, dashes and brackets become the plain sign. A backslash between a name and a domain is an @; between digits it is a slash.
  return s.normalize("NFKC").replace(/[\p{Cf}\u200B-\u200F\u2060\uFEFF\u00AD\u3164\u115F\u1160]/gu, "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\p{Nd}/gu, (ch) => { const cp = ch.codePointAt(0)!; let n = 0; while (isNd(cp - 1 - n)) n++; return String(n % 10); })
    .replace(/[\u3002\uFF0E\uFF61\uFE52\u00B7\u2027\u22C5\u2E33]/g, ".").replace(/\[\.\]|\(\.\)|\{\.\}/g, ".").replace(/\uFF20/g, "@")
    .replace(/[\p{Pd}\u2212\uFE63\uFF0D\u2011\u2022\u2219\u30FB]/gu, "-")
    .replace(/([A-Za-z0-9._%+-]+)\\([A-Za-z0-9-]+\.(?:com|in|org|net|co|edu|gov|io|info|me|biz|xyz)\b)/gi, "$1@$2")
    .replace(/[\u2044\u2215\u29F8]/g, "/").replace(/\\/g, "/").replace(/\p{Zs}/gu, " ");
}
export function scanPublic(text: string, opt: ScanOptions = {}): ScanFinding[] {
  const out: ScanFinding[] = [];
  const folded = foldText(text); let t = folded;
  // audit AL: no exemption at all. The masked form of an address ("********poor@*****.com") has no domain-looking part, so nothing in it matches.
  for (const m of t.matchAll(EMAIL)) out.push({ kind: "email", sample: m[0] });
  // audit AP: an underscore is a separator too ("Mobile_98765 43210", "Mobile_98765-43210"): the formatted shapes are read again with underscores as spaces (the bare 10-digit shapes are not, so ids such as p_ plus hex stay safe)
  if (t.includes("_")) { const u = t.replace(/_/g, " "); for (const re of [PHONE_SHAPES[0]!, PHONE_SHAPES[1]!, PHONE_SHAPES[2]!, PHONE_SHAPES[4]!]) for (const m of u.match(re) ?? []) out.push({ kind: "phone", sample: m }); for (const m of u.matchAll(SPACED_NUMBER)) { const d = m[0].replace(/\D/g, ""); if (/[\s()./-]/.test(m[0]) && /^[6-9]\d{9}$/.test(d)) out.push({ kind: "phone", sample: m[0] }); } }
  // opaque tokens that contain a letter are ids/hashes; pure digit tokens (13-digit timestamps) are numbers, kept visible only if exactly 10 or 12 digits
  // a hyphen between letters and a mobile number ("Mob-9876543210", "Phone-98765-43210") is a separator, not part of an id: the label is split off before the opaque-token strip below. Only a 10-digit mobile run (6-9 first) that ends the token is split, so hashes and ids stay untouched.
  const labelled = t.replace(/(?<=(?<![A-Za-z])(?:mob|mobile|phone|ph|tel|cell|whatsapp|contact|call))-+(?=(?:\+?91-?)?[6-9]\d{4}-?\d{5}(?![A-Za-z0-9]))/gi, " ");
  const stripped = labelled.replace(OPAQUE, (tok) => (/[A-Za-z]/.test(tok) || /^1[5-9]\d{11}$/.test(tok) ? " " : tok));
  // audit AK: only a 13-digit run that looks like a time in milliseconds (1.5 to 2.0 trillion) is blanked; a longer digit run is read for a mobile number at its start or end ("9876543210120", "1009876543210", "98765432101201")
  for (const m of stripped.matchAll(/(?<![A-Za-z0-9_+\/=:,\[-])(?<!\d\.)\d{13,}(?![A-Za-z0-9_+\/=-])/g)) { const r = m[0]; if (/^1[5-9]\d{11}$/.test(r)) continue; /* a time in milliseconds */ if (/^[6-9]\d{9}/.test(r) || /[6-9]\d{9}$/.test(r) || /^0{1,2}91[6-9]\d{9}$/.test(r)) out.push({ kind: "phone", sample: r }); }
  const strippedHex = stripped.replace(HEXID, " "); // short id fragments such as 9761113379ed (digits then hex letters) are ids, not phone numbers
  for (const re of PHONE_SHAPES) for (const m of strippedHex.match(re) ?? []) out.push({ kind: "phone", sample: m });
  // audit AE2: numbers typed with odd spacing or brackets ("9876 543210", "(98765) 43210", "98 76 54 32 10"). After the strips above, a run of digits joined by spaces, hyphens, dots or brackets is a phone number when it holds exactly 10 digits (or 11 with a leading 0, 12 with 91, 13 with 091), unless it is a date such as 2026-12-14. Runs without a separator were already judged by the patterns above.
  const seen = new Set(out.filter((f) => f.kind === "phone").map((f) => f.sample.replace(/\D/g, "")));
  for (const m of strippedHex.matchAll(SPACED_NUMBER)) { const s = m[0]; if (!/[\s()./-]/.test(s)) continue; const d = s.replace(/\D/g, ""); const core = d.length === 10 ? d : d.length === 11 && d[0] === "0" ? d.slice(1) : d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 13 && d.startsWith("091") ? d.slice(3) : d.length === 14 && d.startsWith("0091") ? d.slice(4) : ""; const ok = /^[6-9]\d{9}$/.test(core); /* an Indian mobile number starts with 6, 7, 8 or 9: 12-2026-0045 or flat 1201-1202-12 are not phone numbers */ if (ok && !seen.has(d)) { out.push({ kind: "phone", sample: s }); seen.add(d); } }
  // audit AJ/AM: addresses written to dodge the scan. A space or a comma next to the dot of a domain belongs to the address when the ending is a known LOWERCASE one (a sentence that ends in a dot before a capitalised word, "Hall. In the evening", is not a domain).
  const TLDS = ["com", "in", "org", "net", "co", "edu", "gov", "io", "info", "me", "biz", "xyz"];
  const ci = (w: string) => w.split("").map((ch) => `[${ch}${ch.toUpperCase()}]`).join("");
  const TLD = "(?:" + TLDS.join("|") + ")", TLDI = "(?:" + TLDS.map(ci).join("|") + ")", AT = "[aA][tT]", DOTW = "[dD][oO][tT]";
  const mailText = t.replace(/\s*[\[({]\s*(?:at|a|@)\s*[\])}]\s*/gi, "@").replace(/\s*[\[({]\s*dot\s*[\])}]\s*/gi, ".")
    .replace(new RegExp("(?<![A-Za-z0-9])([A-Za-z0-9._-]+?)[_-]" + AT + "[_-]([A-Za-z0-9]+)(?:[_-]" + DOTW + "[_-]|[_.-])(" + TLDI + ")\\b", "g"), "$1@$2.$3")
    .replace(new RegExp("(?<![A-Za-z0-9._%+-])([A-Za-z0-9][A-Za-z0-9._-]+)\\s+" + AT + "\\s+([A-Za-z0-9-]{2,})(?:(?:\\.|\\s+\\.\\s*|,|\\s+" + DOTW + "\\s+)(" + TLDI + ")|\\s*\\.\\s+(" + TLD + "))\\b", "g"), (_m, a, b, c, d) => a + "@" + b + "." + (c ?? d))
    .replace(/\s*@\s*/g, "@")
    .replace(new RegExp("(?<=@[A-Za-z0-9-]+)(?:\\s+\\.\\s*|,|\\s+" + DOTW + "\\s+)(?=" + TLDI + "\\b)", "g"), ".")
    .replace(new RegExp("(?<=@[A-Za-z0-9-]+)\\s*\\.\\s+(?=" + TLD + "\\b)", "g"), ".");
  if (mailText !== t) for (const m of mailText.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z]{2,})+/g)) if (!t.includes(m[0])) out.push({ kind: "email", sample: m[0] });
  // a number joined to a word by an underscore ("Mobile_9876543210") is still a number
  for (const m of t.matchAll(/(?<=_)[6-9]\d{9}(?![A-Za-z0-9])|(?<![A-Za-z0-9])[6-9]\d{9}(?=_)/g)) out.push({ kind: "phone", sample: m[0] });
  // the text and each forbidden name get the same light fold (NFKC and invisible characters removed): full-width letters and zero-width characters cannot hide a name. Accents are NOT stripped: an accent-free copy of a name such as "Nehá" would be "neha" and would match inside random base64 or hex (scan-canary.test.ts)
  const lightFold = (x: string) => x.normalize("NFKC").replace(/[\p{Cf}\u200B-\u200F\u2060\uFEFF\u00AD\u3164\u115F\u1160]/gu, "").toLowerCase(); const low = lightFold(text); const lowRaw = text.toLowerCase();
  for (const f of opt.forbidden ?? []) { const lf = f ? lightFold(f).trim() : ""; if (lf !== "" && (low.includes(lf) || lowRaw.includes(f.toLowerCase()))) out.push({ kind: "forbidden", sample: f }); }
  return out;
}
