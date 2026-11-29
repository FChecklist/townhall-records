import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isQualified, isRealDate, plainText, loadRegistry, resolvePack, resolveValue, type RegistryPack, type RegistryValue } from "../src/registry";

const root = join(import.meta.dir, "..", "..", "..");
const packsDir = join(root, "packs");
const all: RegistryPack[] = [];
for (const d of readdirSync(packsDir, { withFileTypes: true })) if (d.isDirectory()) for (const f of readdirSync(join(packsDir, d.name)).sort()) all.push(JSON.parse(readFileSync(join(packsDir, d.name, f), "utf8")));
const byId = (id: string) => all.find((p) => p.id === id)!;
const pick = (id: string, field: string, mt: string | null = null): RegistryValue => byId(id).values.find((v) => v.field === field && v.meeting_type === mt)!;

describe("B1: a typed reading never drops a condition (real audit cases)", () => {
  const cases: Array<[string, string, string | null, RegExp]> = [
    ["us-sd-nonprofit-corp-act", "notice", "annual", /unless articles or bylaws provide otherwise/],
    ["us-ut-community-association", "notice", "board", /48 hours by email/],
    ["in-mh-coop-society", "minutes_deadline_days", null, /No hard statutory deadline/i],
    ["co-ley-675-2001", "minutes_deadline_days", null, /non-presential/i],
    ["in-wb-coop-society", "minutes_deadline_days", null, /working/i],
    ["us-nh-condominium-act", "minutes_deadline_days", null, /15 days/],
    ["us-mo-nonprofit-hoa", "notice", "annual", /first-class or registered mail/],
    ["au-act-unit-titles", "notice", "general-meeting-other", /21 days/],
  ];
  for (const [id, field, mt, cond] of cases) {
    test(`${id} ${field}${mt ? "/" + mt : ""}: typed is null, the condition stays visible, the resolver asks to confirm`, () => {
      const v = pick(id, field, mt);
      expect(v).toBeDefined();
      expect(v.typed).toBeNull();
      expect(`${v.text} ${v.note}`).toMatch(cond);
      const p = byId(id);
      const reg = loadRegistry([{ ...p, country: "ZZ", states: [] }]);
      const r = resolveValue(reg, { country: "ZZ", date: "2026-01-01" }, field, mt);
      expect(r.status).toBe("value");
      if (r.status === "value") {
        expect(r.confirm).not.toBeNull();
        expect(r.confirm!).toContain("ask the Organizer to confirm");
        expect(r.confirm!).toMatch(cond);
      }
    });
  }
  test("hours never become days: us-ut board notice has no typed days", () => {
    const v = pick("us-ut-community-association", "notice", "board");
    expect(v.typed).toBeNull();
    expect(v.text).toContain("48 hours");
  });
  test("no line A value has a typed reading; the only typed readings are CSV Yes/No at high confidence", () => {
    let typed = 0;
    for (const p of all) for (const v of p.values) {
      if (p.origin.kind === "line-a") expect(v.typed).toBeNull();
      if (v.typed) {
        typed++;
        expect(p.origin.kind).not.toBe("line-a");
        expect(v.typed.kind).toBe("boolean");
        expect(["Yes", "No"]).toContain(v.text!);
        expect(v.confidence).toBe("high");
        expect(v.flags).not.toContain("gap_marker");
      }
    }
    expect(typed).toBe(0); // the 5 CSV "Yes" cells are all low or medium confidence
  });
});

describe("audit round 2: sibling-field caveats and doubts always reach the Organizer", () => {
  const ask = (id: string, field: string, mt: string | null) => {
    const reg = loadRegistry([{ ...byId(id), country: "ZZ", states: [] }]);
    return resolveValue(reg, { country: "ZZ", date: "2026-01-01" }, field, mt);
  };
  const cases: Array<[string, string, string | null]> = [
    ["in-mh-coop-society", "notice", "first-statutory-general-meeting"],
    ["in-dl-apartment-ownership-act", "notice", "board-special-meeting"],
    ["us-fl", "notice", "annual"],
    ["us-fl", "notice", "special"],
    ["us-nv-nrs-116", "notice", "special"],
  ];
  for (const [id, field, mt] of cases) {
    test(`${id} ${field}/${mt}: no typed reading, confirm is returned in plain words`, () => {
      const v = pick(id, field, mt);
      expect(v).toBeDefined();
      expect(v.typed).toBeNull();
      const r = ask(id, field, mt);
      expect(r.status).toBe("value");
      if (r.status === "value") { expect(r.confirm).not.toBeNull(); expect(r.confirm!).toContain("ask the Organizer to confirm"); expect(r.confirm!).not.toMatch(/[{}]/); }
    });
  }
  test("a low-confidence CSV Yes is not typed and asks for confirmation", () => {
    const low = all.find((p) => p.origin.kind !== "line-a" && p.values.some((v) => v.status === "value" && v.text === "Yes" && v.confidence === "low"))!;
    expect(low).toBeDefined();
    const v = low.values.find((x) => x.status === "value" && x.text === "Yes" && x.confidence === "low")!;
    expect(v.typed).toBeNull();
    expect(isQualified(v)).toBe(true);
  });
  test("a pack-level note forces confirm even when every value is high confidence and typed", () => {
    const v = (over: Partial<RegistryValue>): RegistryValue => ({ ...pick("us-fl", "notice", "annual"), field: "proxy", meeting_type: null, text: "Yes", typed: { kind: "boolean", value: true }, confidence: "high", verify_with_local_lawyer: false, note: null, ...over });
    const base = { ...byId("us-fl"), country: "ZZ", states: [], values: [v({})] };
    const run = (notes: string | null) => resolveValue(loadRegistry([{ ...base, notes }]), { country: "ZZ", date: "2026-01-01" }, "proxy");
    const clean = run(null); expect(clean.status === "value" && clean.confirm).toBeNull();
    const noted = run("inference; verify"); expect(noted.status === "value" && noted.confirm).toContain("Pack note: inference; verify");
    const flagged = resolveValue(loadRegistry([{ ...base, notes: null, values: [v({ verify_with_local_lawyer: true })] }]), { country: "ZZ", date: "2026-01-01" }, "proxy");
    expect(flagged.status === "value" && flagged.confirm).not.toBeNull();
  });
  test("plainText turns JSON into words", () => {
    expect(plainText('{"max":50,"min":10}')).toBe("max 50, min 10");
    expect(plainText("true")).toBe("yes");
    expect(plainText("48 hours by email")).toBe("48 hours by email");
  });
});

describe("S2: a country with state packs asked without a state asks which state", () => {
  test("US without a state is a question, not the generic pack; with a state it resolves or is ambiguous", () => {
    const reg = loadRegistry(all);
    const r = resolvePack(reg, { country: "US", date: "2026-01-01" });
    expect(r.status).toBe("no_pack");
    if (r.status === "no_pack") expect(r.question).toContain("Which state");
    const v = resolveValue(reg, { country: "US", date: "2026-01-01" }, "notice");
    expect(v.status).toBe("ask_organizer");
    expect(resolvePack(reg, { country: "US", state: "TX", date: "2026-01-01" }).status).not.toBe("no_pack");
  });
});

describe("S3: impossible dates are refused", () => {
  test("isRealDate", () => {
    for (const d of ["2026-13-45", "2026-02-30", "2026-00-10", "2026-04-31", "2025-02-29", "26-01-01", "", "2026-1-1"]) expect(isRealDate(d)).toBe(false);
    for (const d of ["2026-01-31", "2024-02-29", "2026-12-31"]) expect(isRealDate(d)).toBe(true);
  });
  test("resolvePack with 2026-13-45 asks for the date", () => {
    const reg = loadRegistry(all);
    const r = resolvePack(reg, { country: "US", state: "TX", date: "2026-13-45" });
    expect(r.status).toBe("no_pack");
    if (r.status === "no_pack") expect(r.question).toContain("Which date");
  });
});
