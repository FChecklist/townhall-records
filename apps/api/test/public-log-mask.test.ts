// Version 0.3.9 (13 Dec 2026): officials' names masked on the public routes (DEC-P06-001, option A);
// the stored signed log is not changed. Covers every route that exposes the log, the embedded aoa-data,
// the notice text, and the constant-time INTERNAL_SECRET compare (M7).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maskOfficialEntries, officialNames, maskOfficialNamesInHtml, maskOfficialNamesInModel, PUBLIC_OFFICIAL_NOTICE, sameSecret } from "../src/public-mask";
import { maskName } from "../../../packages/engine/src/masking";

const RAW = "Anand Kumar Verma";
const RAW2 = "O'Brien Ana";
const entry = (name: string, seq = 1) => ({ entry: { v: 1, eid: "e1", seq, ts: 1, type: "official_set", actor: { system: true }, payload: { id: "of_abcdef", name, group: "officer" } }, hash: "h" + seq, sig: "s" + seq }) as any;
const other = { entry: { v: 1, eid: "e1", seq: 2, ts: 2, type: "basics_set", actor: { system: true }, payload: { title: "Annual" } }, hash: "h2", sig: "s2" } as any;

describe("public log: officials masked on output, stored chain unchanged (0.3.9)", () => {
  test("official_set names are masked in a copy; the input entries are not changed", () => {
    const input = [entry(RAW), other];
    const out = maskOfficialEntries(input);
    expect(out[0]!.entry.payload.name).toBe(maskName(RAW));
    expect(out[0]!.entry.payload.name).not.toContain("Kumar");
    expect(input[0]!.entry.payload.name).toBe(RAW);
  });

  test("hash and signature are kept as stored (no re-seal)", () => {
    const out = maskOfficialEntries([entry(RAW)]);
    expect(out[0]!.hash).toBe("h1");
    expect(out[0]!.sig).toBe("s1");
    expect(out[0]!.entry.seq).toBe(1);
  });

  test("other entries are returned as they are", () => {
    const out = maskOfficialEntries([other]);
    expect(out[0]).toBe(other);
  });

  test("officialNames lists the raw names from the log, longest first, without duplicates", () => {
    expect(officialNames([entry(RAW), entry(RAW), entry("Li"), other])).toEqual([RAW, "Li"]);
  });

  test("a page with raw names (plain and HTML-escaped, and the embedded JSON) shows only masked names", () => {
    const html = `<html><body><h1>x</h1><p>${RAW}</p><p>${RAW2.replace(/'/g, "&#39;")}</p><script type="application/json" id="aoa-data">{"name":"${RAW}"}</script></body></html>`;
    const out = maskOfficialNamesInHtml(html, officialNames([entry(RAW), entry(RAW2)]));
    expect(out).not.toContain(RAW);
    expect(out).not.toContain(RAW2.replace(/'/g, "&#39;"));
    expect(out).toContain(maskName(RAW));
    expect(out).toContain(`"name":"${maskName(RAW)}"`);
  });

  test("the notice is added once after <body> and says the names are masked and the signed record keeps the originals", () => {
    const out = maskOfficialNamesInHtml("<html><body><p>x</p></body></html>", []);
    expect(out.split('data-testid="official-mask-notice"').length - 1).toBe(1);
    expect(PUBLIC_OFFICIAL_NOTICE).toContain("masked");
    expect(PUBLIC_OFFICIAL_NOTICE).toContain("signed record keeps the original names");
    expect(PUBLIC_OFFICIAL_NOTICE).toContain("recomputing its fingerprint"); // true wording: a person with a candidate list can still confirm a name
    expect(PUBLIC_OFFICIAL_NOTICE).not.toContain("cannot match");
  });

  test("report model officials are masked in a copy", () => {
    const model = { title: "t", officials: [{ name: RAW, group: "officer" }] };
    const out = maskOfficialNamesInModel(model);
    expect(out.officials[0]!.name).toBe(maskName(RAW));
    expect(model.officials[0]!.name).toBe(RAW);
  });
});

describe("constant-time INTERNAL_SECRET compare (M7)", () => {
  test("equal secrets match; different, missing or empty ones do not", () => {
    expect(sameSecret("abc123", "abc123")).toBe(true);
    expect(sameSecret("abc12", "abc123")).toBe(false);
    expect(sameSecret("abc1234", "abc123")).toBe(false);
    expect(sameSecret(null, "abc123")).toBe(false);
    expect(sameSecret("", "")).toBe(false);
    expect(sameSecret("x", undefined)).toBe(false);
  });
});

describe("names with special characters and very short names (audit M4 and minor)", () => {
  // the embedded JSON of a report page writes < > & as \\uXXXX and quotes and backslashes with a backslash
  const inScript = (x: string) => JSON.stringify(x).slice(1, -1).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const htmlEsc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  for (const nm of ["Ravi & Sons Verma", "Anil <Kumar> Verma", 'Anil "Bunty" Verma', "Anil \\ Kumar Verma", "O'Brien Ana"]) {
    test(`${nm}: the visible and the embedded forms are all masked`, () => {
      const html = `<html><body><p>${htmlEsc(nm)}</p><script type="application/json" id="aoa-data">{"name":"${inScript(nm)}"}</script></body></html>`;
      const out = maskOfficialNamesInHtml(html, [nm]);
      expect(out).not.toContain(htmlEsc(nm)); expect(out).not.toContain(inScript(nm)); expect(out).toContain(maskName(nm));
    });
  }
  test("a two-letter name is replaced only where it stands alone, never inside other words or scripts", () => {
    const html = `<body><p>Lisbon Liberty Li</p><td>Li</td><script>var Link = 1;</script><script type="application/json" id="aoa-data">{"name":"Li","x":"Link"}</script></body>`;
    const out = maskOfficialNamesInHtml(html, ["Li"]);
    expect(out).toContain("Lisbon Liberty Li"); expect(out).toContain("var Link = 1;"); expect(out).toContain('"x":"Link"');
    expect(out).toContain(">" + maskName("Li") + "<"); expect(out).toContain('"name":"' + maskName("Li") + '"');
  });
});
