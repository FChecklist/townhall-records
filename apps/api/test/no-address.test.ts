// Owner rule (X8, 2 Dec 2026): no address anywhere a customer can read it: no town, street, society, flat, postal code or state of the owner's address.
// This test reads every text file under apps/api/public (the in-app product) and site (the website) and fails if any of the owner's address words appears.
// The words are written below as pieces that are joined when the test runs, so the words themselves never appear in plain text in the repository.
// ("Uttar Pradesh" is deliberately not scanned: it is a legitimate state-law pack name in rules and docs, and only these two folders are scanned.)
// Run: bun test --isolate apps/api/test/no-address.test.ts
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const DIRS = ["apps/api/public", "site"];

// Each entry is the word split in two or three pieces, plus how it must be bounded (numbers and short codes must stand alone).
const PIECES: Array<{ parts: string[]; bounded?: boolean }> = [
  { parts: ["Gha", "zia", "bad"] },
  { parts: ["Shi", "pra"] },
  { parts: ["Krishna", " ", "Vista"] },
  { parts: ["Indira", "puram"] },
  { parts: ["B-", "11", "05"], bounded: true },
  { parts: ["20", "10", "14"], bounded: true },
  { parts: ["Sector", " ", "14"], bounded: true },
  { parts: ["Guru", "gram"] },
  { parts: ["Gur", "gaon"] },
];
const WORDS = PIECES.map((p) => p.parts.join(""));
// Plain-English note for the owner: the tsconfig is strict about list lookups (a position might be empty), so every
// lookup goes through this helper. The list is fixed in this file, so an empty position is a bug in the test itself and
// the test stops with a clear message instead of quietly using a blank word.
function wordAt(i: number): string {
  const w = WORDS[i];
  if (w === undefined) throw new Error("no address word at position " + i);
  return w;
}
const PATTERNS = PIECES.map((p) => new RegExp((p.bounded ? "(?<![A-Za-z0-9])" : "") + p.parts.join("").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + (p.bounded ? "(?![A-Za-z0-9])" : ""), "i"));

/** Returns every address word found in `text` (empty list = clean). */
export function findAddressWords(text: string): string[] {
  const hits: string[] = [];
  // Same position in both lists, so the word for a matching pattern is looked up with the checked helper above.
  PATTERNS.forEach((re, i) => { if (re.test(text)) hits.push(wordAt(i)); });
  return hits;
}

const BINARY = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".ttf", ".otf", ".pdf", ".zip", ".gz", ".mp3", ".mp4"]);
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (!BINARY.has(extname(name).toLowerCase())) out.push(p);
  }
  return out;
}
/** Text files only: a file with a NUL byte is binary and skipped. */
function textFiles(): string[] {
  return DIRS.flatMap((d) => walk(join(ROOT, d))).filter((f) => !readFileSync(f).includes(0));
}

describe("no address words in anything a customer can read (apps/api/public and site)", () => {
  test("the scan really visits both folders and many files (it cannot pass by scanning nothing)", () => {
    const files = textFiles().map((f) => relative(ROOT, f).replace(/\\/g, "/"));
    expect(files.length).toBeGreaterThan(40);
    expect(files.some((f) => f === "apps/api/public/assets/core.js")).toBe(true);
    expect(files.some((f) => f === "apps/api/public/assets/start.js")).toBe(true);
    expect(files.some((f) => f === "site/index.html")).toBe(true);
    expect(files.some((f) => f === "apps/api/public/assets/ui-hi.json")).toBe(true);
  });

  test("self-test: every one of the nine words is found when planted, in any letter case, and clean text is not flagged", () => {
    for (const w of WORDS) {
      expect(findAddressWords("A product of IT Services, " + w + ", India."), w).toContain(w);
      expect(findAddressWords("x " + w.toUpperCase() + " y"), "upper " + w).toContain(w);
      expect(findAddressWords("x " + w.toLowerCase() + " y"), "lower " + w).toContain(w);
    }
    expect(findAddressWords(wordAt(3) + ", " + wordAt(0))).toEqual([wordAt(0), wordAt(3)]);
    // clean footer text, and numbers that merely contain the digits, are not flagged
    expect(findAddressWords("A product of IT Services by Rajat Agarwal, India. GST is not charged.")).toEqual([]);
    // Plain English: these reads also go through the checked wordAt helper, so a bad position stops the test with a clear message instead of a blank word.
    expect(findAddressWords("Uttar Pradesh pack, order 1" + wordAt(5) + "x, " + wordAt(6) + "0, id " + wordAt(4) + "5")).toEqual([]);
  });

  test("none of the address words appears in any text file of apps/api/public or site", () => {
    const found: string[] = [];
    for (const f of textFiles()) {
      const hits = findAddressWords(readFileSync(f, "utf8"));
      if (hits.length) found.push(relative(ROOT, f).replace(/\\/g, "/") + ": " + hits.join(", "));
    }
    expect(found).toEqual([]);
  });

  test("this test file itself never writes any of the words in one piece", () => {
    const me = readFileSync(join(import.meta.dir, "no-address.test.ts"), "utf8");
    expect(findAddressWords(me)).toEqual([]);
  });
});
