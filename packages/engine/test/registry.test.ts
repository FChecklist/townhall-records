import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildAll, parseCsv, sha256, strictTyped, urlsOfCell, type BuildInput } from "../src/registry-build";
import { PACK_JSON_SCHEMA, RegistryError, loadRegistry, resolvePack, resolveValue, validatePack, type RegistryPack, type RegistryValue } from "../src/registry";
import { loadAllPacks } from "../src/packs";
import rulePacks from "../../../docs/research/rule-packs.json";

const root = join(import.meta.dir, "..", "..", "..");
const packsDir = join(root, "packs");
const fixture = (f: string) => readFileSync(join(import.meta.dir, "fixtures", "lawdata-mini", f), "utf8");
const miniInput = (): BuildInput => ({ countriesCsv: fixture("countries.csv"), countriesFile: "countries.csv", usCsv: fixture("us.csv"), usFile: "us.csv", lineA: [{ file: "rule-packs.json", json: rulePacks }] });

function committedPacks(): RegistryPack[] {
  const out: RegistryPack[] = [];
  for (const d of readdirSync(packsDir, { withFileTypes: true })) if (d.isDirectory()) for (const f of readdirSync(join(packsDir, d.name)).sort()) out.push(JSON.parse(readFileSync(join(packsDir, d.name, f), "utf8")));
  return out;
}

const val = (over: Partial<RegistryValue> = {}): RegistryValue => ({ field: "notice", meeting_type: null, status: "value", text: "Fourteen days.", typed: null, source_urls: ["https://example.test/a"], citation: null, source_year: null, verified_how: null, confidence: "high", confidence_original: "high", verify_with_local_lawyer: false, source_scope: "cell", reason: null, flags: [], note: null, ...over });
const pack = (over: Partial<RegistryPack> = {}): RegistryPack => ({ schema_version: 1, id: "xx-test", pack_version: 1, country: "XX", country_name: "Testland", states: [], state_name: null, body_type: "any", body_type_label: null, effective_from: null, effective_to: null, origin: { kind: "line-a", file: "t.json", records: [], line_a_id: "xx-test" }, notes: null, disclaimer: "Research data, not legal advice.", values: [val()], ...over });

describe("registry: schema validation of all committed packs", () => {
  test("every pack in packs/ passes the schema, ids are unique, and there are packs for the ten countries", () => {
    const all = committedPacks();
    expect(all.length).toBeGreaterThan(300);
    const reg = loadRegistry(all);
    expect(reg.packs.length).toBe(all.length);
    const countries = new Set(all.map((p) => p.country));
    for (const c of ["US", "CA", "AU", "GB", "IN", "NZ", "IE", "ZA", "SG", "MY"]) expect(countries.has(c)).toBe(true);
    expect(all.some((p) => p.origin.kind === "line-a")).toBe(true);
  });
  test("line A: all 165 research packs are migrated into the registry (7 + 158) and the line A loader still loads its packs", () => {
    expect(committedPacks().filter((p) => p.origin.kind === "line-a").length).toBe(165);
    expect(loadAllPacks(rulePacks).size).toBe(8);
  });
  test("a damaged pack is refused with a precise reason", () => {
    expect(validatePack(pack({ schema_version: 2 }))).toEqual(expect.arrayContaining(["pack xx-test: schema_version must be 1"]));
    expect(validatePack(pack({ country: "xx" })).join()).toContain("country");
    expect(() => loadRegistry([pack(), pack()])).toThrow(/duplicate pack/);
    expect(() => loadRegistry([pack({ effective_from: "2024-01-01", effective_to: "2020-01-01" })])).toThrow(RegistryError);
    expect(PACK_JSON_SCHEMA.required).toContain("values");
  });
});

describe("registry: no value without a source", () => {
  test("every status=value entry in every committed pack has at least one http(s) source URL; no ask_organizer entry carries text", () => {
    let values = 0, asks = 0;
    for (const p of committedPacks()) for (const v of p.values) {
      if (v.status === "value") { values++; expect(v.source_urls.length).toBeGreaterThan(0); for (const u of v.source_urls) expect(u).toMatch(/^https?:\/\//); expect(typeof v.verify_with_local_lawyer).toBe("boolean"); expect(v.text).toBeTruthy(); if (v.confidence !== "high") expect(v.verify_with_local_lawyer).toBe(true); }
      else { asks++; expect(v.text).toBeNull(); expect(v.typed).toBeNull(); expect(v.source_urls).toEqual([]); expect(v.verify_with_local_lawyer).toBe(true); expect(v.confidence).toBe("not_found"); }
    }
    expect(values).toBeGreaterThan(1000); expect(asks).toBeGreaterThan(100);
  });
  test("the validator refuses a value with no source URL, and an ask entry that carries text", () => {
    expect(validatePack(pack({ values: [val({ source_urls: [] })] })).join()).toContain("VALUE WITHOUT SOURCE URL");
    expect(validatePack(pack({ values: [val({ source_urls: ["not a url"] })] })).length).toBeGreaterThan(0);
    expect(validatePack(pack({ values: [val({ status: "ask_organizer", reason: "no_source_url", confidence: "not_found", verify_with_local_lawyer: true, source_urls: [], text: "x" })] })).join()).toContain("ask_organizer entry must carry no text");
    expect(validatePack(pack({ values: [val({ confidence: "low", verify_with_local_lawyer: false })] })).join()).toContain("non-high value");
  });
  test("builder: a cell with no source URL becomes ask_organizer; its text is not written; not_found and draft_unverified likewise", () => {
    const out = buildAll(miniInput());
    const al = out.packs.find((p) => p.id === "us-al-any")!;
    const by = (f: string) => al.values.find((v) => v.field === f)!;
    expect(by("quorum")).toMatchObject({ status: "ask_organizer", reason: "no_source_url", text: null });
    expect(by("proxy")).toMatchObject({ status: "ask_organizer", reason: "draft_unverified", text: null });
    expect(by("secret_ballot")).toMatchObject({ status: "ask_organizer", reason: "not_found" });
    expect(by("notice")).toMatchObject({ status: "value", text: "10 days", typed: null });
    expect(JSON.stringify(out.files.get("packs/us/us-al-any.v1.json"))).not.toContain("No source here");
    expect(JSON.stringify(out.files.get("packs/us/us-al-any.v1.json"))).not.toContain("From model memory");
    // countries: the Alberta row has source_url "not found": every cell is ask_organizer
    const ab = out.packs.find((p) => p.states.includes("AB"))!;
    expect(ab.values.every((v) => v.status === "ask_organizer")).toBe(true);
    // the Ontario row: two URLs, quoted multi-line text kept, "Not found" cell is ask_organizer, typed only on strict patterns
    const on = out.packs.find((p) => p.states.includes("ON"))!;
    const q = on.values.find((v) => v.field === "quorum")!;
    expect(q.text).toBe("A quarter of the owners present,\nin person or by proxy");
    expect(q.typed).toBeNull();
    expect(q.source_urls).toEqual(["https://example.test/ca-on", "https://example.test/ca-on-2"]);
    expect(on.values.find((v) => v.field === "proxy")).toMatchObject({ status: "ask_organizer", reason: "not_found" });
    expect(on.values.find((v) => v.field === "notice")!.typed).toBeNull();
    expect(on.values.find((v) => v.field === "general_meeting_required")!.typed).toEqual({ kind: "boolean", value: true });
  });
  test("strict typing: free text is never turned into a number", () => {
    expect(strictTyped("notice", "14 days")).toBeNull();
    expect(strictTyped("proxy", "Yes")).toEqual({ kind: "boolean", value: true });
    expect(strictTyped("proxy", "Yes.")).toBeNull();
    expect(strictTyped("proxy", "no")).toBeNull();
    expect(strictTyped("notice", "At least 14 days, or 7 if the bye-laws say so")).toBeNull();
    expect(strictTyped("notice", "14 days before, plus a 20 day preliminary notice")).toBeNull();
    expect(strictTyped("proxy", "Yes, with written form")).toBeNull();
    expect(strictTyped("quorum", "Yes")).toBeNull();
    expect(parseCsv('a,b\r\n"x, ""y""",z\r\n')).toEqual([["a", "b"], ['x, "y"', "z"]]);
    expect(urlsOfCell("https://a.test/x | not found; https://b.test/y z")).toEqual(["https://a.test/x", "https://b.test/y%20z"]);
  });
  test("low confidence, unverified and not-found values are flagged and land in the generated lawyer-review list", () => {
    const out = buildAll(miniInput());
    const csv = out.files.get("packs/lawyer-review.csv")!;
    expect(csv).toContain("us-al-any,US,AL,any,quorum,,ask_organizer,not_found,not_found:no_source_url");
    expect(csv).toContain("us-al-any,US,AL,any,proxy,,ask_organizer,not_found,not_found:draft_unverified");
    // India row confidence is "low-medium": the lower grade (low) is kept and listed
    const mh = out.packs.find((p) => p.states.includes("MH"))!;
    expect(mh.values.filter((v) => v.status === "value").every((v) => v.confidence === "low" && v.verify_with_local_lawyer && v.flags.includes("low_confidence"))).toBe(true);
    expect(csv).toMatch(/in-maharashtra-co-operative-housing-society,IN,MH,co-operative-housing-society,quorum,,value,low,low_confidence/);
    // every low / unverified / not_found entry of every pack is a row of the list
    let expected = 0; for (const p of out.packs) for (const v of p.values) if (v.status === "ask_organizer" || v.confidence === "low" || v.confidence === "unverified" || v.flags.includes("gap_marker")) expected++;
    expect(csv.trimEnd().split("\n").length - 1).toBe(expected);
  });
  test("committed lawyer-review list covers every low / unverified / not_found entry of the committed packs", () => {
    let expected = 0; for (const p of committedPacks()) for (const v of p.values) if (v.status === "ask_organizer" || v.confidence === "low" || v.confidence === "unverified" || v.flags.includes("gap_marker")) expected++;
    const csv = readFileSync(join(packsDir, "lawyer-review.csv"), "utf8");
    expect(csv.trimEnd().split("\n").length - 1).toBe(expected);
  });
});

describe("registry: resolver", () => {
  const v1 = pack({ id: "xx-a", pack_version: 1, effective_from: "2020-01-01", effective_to: "2023-12-31", values: [val({ text: "Old: 7 days.", typed: { kind: "days", min: 7, max: null } })] });
  const v2 = pack({ id: "xx-a", pack_version: 2, effective_from: "2024-01-01", effective_to: null, values: [val({ text: "New: 14 days.", typed: { kind: "days", min: 14, max: null } })] });
  const reg = loadRegistry([v1, v2]);
  const q = (date: string) => ({ country: "XX", date });
  test("picks the pack version in force on the date, and none outside every range", () => {
    for (const [d, want] of [["2020-01-01", 1], ["2023-12-31", 1], ["2024-01-01", 2], ["2030-06-01", 2]] as const) {
      const r = resolvePack(reg, q(d)); expect(r.status).toBe("ok"); if (r.status === "ok") expect(r.pack.pack_version).toBe(want);
    }
    const before = resolvePack(reg, q("2019-12-31")); expect(before.status).toBe("no_pack");
    const val1 = resolveValue(reg, q("2022-05-05"), "notice"); expect(val1.status === "value" && val1.values[0]!.text).toBe("Old: 7 days.");
    const val2 = resolveValue(reg, q("2025-05-05"), "notice"); expect(val2.status === "value" && val2.values[0]!.text).toBe("New: 14 days.");
  });
  test("a dated pack beats an undated one; an undated pack says the date was not checked", () => {
    const undated = pack({ id: "xx-a", pack_version: 9, effective_from: null });
    const r = resolvePack(loadRegistry([undated, v2]), q("2025-01-01")); expect(r.status === "ok" && r.pack.pack_version).toBe(2);
    const u = resolvePack(loadRegistry([undated]), q("2025-01-01")); expect(u.status === "ok" && u.dateNote).toContain("does not state");
  });
  test("country + state + body type: a state pack beats the national one, another state's pack is never used, equal fits are never guessed", () => {
    const nat = pack({ id: "yy-nat", country: "YY", country_name: "Yland" });
    const st = pack({ id: "yy-st", country: "YY", country_name: "Yland", states: ["ST"], state_name: "Stateland", body_type: "condo" });
    const other = pack({ id: "yy-ot", country: "YY", country_name: "Yland", states: ["OT"], state_name: "Otherland" });
    const r = loadRegistry([nat, st, other]);
    const at = (state: string | null, body: string | null) => resolvePack(r, { country: "yy", state, bodyType: body, date: "2025-01-01" });
    expect(at("st", "condo")).toMatchObject({ status: "ok", pack: { id: "yy-st" } });
    expect(at("Stateland", null)).toMatchObject({ status: "ok", pack: { id: "yy-st" } });
    expect(at("st", "hoa")).toMatchObject({ status: "ok", pack: { id: "yy-nat" } });
    expect(at("zz", null)).toMatchObject({ status: "ok", pack: { id: "yy-nat" } });
    expect(at(null, null)).toMatchObject({ status: "no_pack", question: expect.stringContaining("Which state") });
    const dup = loadRegistry([st, pack({ id: "yy-st2", country: "YY", country_name: "Yland", states: ["ST"], state_name: "Stateland", body_type: "condo" })]);
    const amb = resolvePack(dup, { country: "YY", state: "ST", bodyType: "condo", date: "2025-01-01" });
    expect(amb.status).toBe("ambiguous"); if (amb.status === "ambiguous") expect(amb.candidates.map((c) => c.id)).toEqual(["yy-st", "yy-st2"]);
    expect(resolvePack(loadRegistry([st]), { country: "YY", date: "2025-01-01" }).status).toBe("no_pack");
  });
  test("a missing value returns a question for the Organizer, not a number", () => {
    const withAsk = pack({ values: [val(), val({ field: "quorum", status: "ask_organizer", text: null, source_urls: [], confidence: "not_found", verify_with_local_lawyer: true, reason: "no_source_url", flags: ["ask_organizer"] })] });
    const r = loadRegistry([withAsk]);
    const a = resolveValue(r, q("2025-01-01"), "quorum");
    expect(a.status).toBe("ask_organizer");
    if (a.status === "ask_organizer") { expect(a.reason).toBe("no_source_url"); expect(a.question).toContain("the quorum"); expect(a.question).toContain("Organizer"); expect(a.packId).toBe("xx-test"); }
    const never = resolveValue(r, q("2025-01-01"), "proxy");
    expect(never).toMatchObject({ status: "ask_organizer", reason: "no_value_in_research" });
    const nopack = resolveValue(r, { country: "QQ", date: "2025-01-01" }, "notice");
    expect(nopack).toMatchObject({ status: "ask_organizer", reason: "no_pack" });
  });
  test("real registry: a place with data resolves; a field the research could not find asks the Organizer", () => {
    const reg2 = loadRegistry(committedPacks());
    const r = resolvePack(reg2, { country: "US", state: "Alabama", bodyType: "any", date: "2026-01-01" });
    // csv pack "us-al-any" and the line A packs for Alabama both fit: the resolver does not choose between them
    expect(["ok", "ambiguous"]).toContain(r.status);
    const missing = resolveValue(reg2, { country: "India", state: "Tamil Nadu", bodyType: "registered-society-e-g-residents-welfare-association", date: "2026-01-01" }, "quorum");
    expect(missing.status).toBe("ask_organizer");
  });
});

describe("registry: the build is deterministic", () => {
  test("building twice from the same input gives identical bytes, LF only, no absolute paths", () => {
    const a = buildAll(miniInput()), b = buildAll(miniInput());
    expect([...a.files.keys()]).toEqual([...b.files.keys()]);
    for (const [k, t] of a.files) { expect(b.files.get(k)).toBe(t); expect(t).not.toContain("\r"); expect(t).not.toMatch(/[A-Za-z]:\\|\/Users\/|\/home\//); expect(t.endsWith("\n")).toBe(true); }
  });
  test("the manifest hash of every pack equals the SHA-256 of the file bytes, and the pack order does not matter", () => {
    const a = buildAll(miniInput());
    const man = JSON.parse(a.files.get("packs/manifest.json")!);
    for (const h of man.packs) expect(h.sha256).toBe(sha256(a.files.get(h.file)!));
    const rev = miniInput(); rev.lineA = [...rev.lineA].reverse();
    expect(buildAll(rev).files.get("packs/manifest.json")).toBe(a.files.get("packs/manifest.json")!);
  });
  test("a changed input byte changes that pack's hash and only that pack's", () => {
    const a = buildAll(miniInput()); const changed = miniInput(); changed.usCsv = changed.usCsv.replace("Example Act text", "Example Act text!");
    const b = buildAll(changed);
    const diff = [...a.files.keys()].filter((k) => a.files.get(k) !== b.files.get(k) && k.startsWith("packs/us/"));
    expect(diff).toEqual(["packs/us/us-al-any.v1.json"]);
  });
  test("committed packs/ equals a fresh build from the research folder (runs when lawdata/ is present)", () => {
    const law = join(root, "lawdata");
    if (!existsSync(join(law, "MASTER-countries.csv"))) { console.log("lawdata/ not present: committed-vs-rebuild check skipped (the fixture determinism tests above ran)"); return; }
    const extraDir = join(root, "docs", "research", "extra");
    const lineA = [{ file: "rule-packs.json", json: rulePacks as unknown }, ...readdirSync(extraDir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: `extra/${f}`, json: JSON.parse(readFileSync(join(extraDir, f), "utf8")) as unknown }))];
    const out = buildAll({ countriesCsv: readFileSync(join(law, "MASTER-countries.csv"), "utf8"), countriesFile: "MASTER-countries.csv", usCsv: readFileSync(join(law, "MASTER-us-states.csv"), "utf8"), usFile: "MASTER-us-states.csv", lineA });
    for (const [p, t] of out.files) expect(readFileSync(join(root, p), "utf8")).toBe(t);
  });
});
