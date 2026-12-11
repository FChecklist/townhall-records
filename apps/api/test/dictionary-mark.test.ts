// Project: TOWNHALL (Townhall Records app)
// Version: 0.3.5 (change id CHG-TOWNHALL-20261211-001)
// Date: 11 Dec 2026
// Purpose: guard the translation files (the dictionaries) against the 139 mark being typed with
// ordinary Latin digits "139". The mark is the Hindi form १३९ (Devanagari digits 1, 3, 9).
//
// Plain English: the dictionary files hold the words shown on screen in each language. The mark is
// not a word in them, so this test does not ask for the mark to appear in them. The mark has to be
// on every page and on every outgoing mail; those are checked by mark139.test.ts and mail-mark.test.ts.
// What this test does stop is someone pasting "139" with Latin digits into a dictionary, which would
// show a different mark from the approved one.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
// The dictionary files: the language catalogue in the engine, and every Hindi UI string file in the app's assets.
const assetsDir = join(root, "apps", "api", "public", "assets");
const DICTIONARY_FILES = [
  join(root, "packages", "engine", "src", "i18n.ts"),
  ...readdirSync(assetsDir).filter((f) => /^ui-.*\.json$/.test(f)).map((f) => join(assetsDir, f)),
];

// Latin digits 1, 3, 9 as a whole number (not part of a longer number).
const LATIN_139 = /(?<![0-9])139(?![0-9])/;
// The approved mark: Devanagari digits written as code points U+0967 U+0969 U+096F.
const MARK = "१३९";

describe("dictionary files and the 139 mark", () => {
  test("every dictionary file exists and is not empty", () => {
    expect(DICTIONARY_FILES.length).toBeGreaterThanOrEqual(2);
    for (const f of DICTIONARY_FILES) {
      expect(existsSync(f)).toBe(true);
      expect(readFileSync(f, "utf8").length).toBeGreaterThan(0);
    }
  });

  test("no dictionary file uses Latin digits 139 for the mark", () => {
    for (const f of DICTIONARY_FILES) {
      const text = readFileSync(f, "utf8");
      const hit = LATIN_139.exec(text);
      // Show the file and a short piece of text around the first hit, so the failure is easy to find.
      if (hit) expect(`${f} contains Latin 139 near: ${text.slice(Math.max(0, hit.index - 30), hit.index + 33)}`).toBe("no Latin 139");
    }
  });

  test("where a dictionary carries the mark, it uses the approved code points", () => {
    // The mark is spelled with Devanagari digits. If a file has any Devanagari digit 1, 3 or 9 in a
    // row, the row must be the approved mark, not a near copy.
    for (const f of DICTIONARY_FILES) {
      const text = readFileSync(f, "utf8");
      const near = /[१३९]{2,}/.exec(text);
      if (near) expect(near[0]).toBe(MARK);
    }
  });
});
