import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { lineATyped } from "../src/registry-build";
import { isRealDate, loadRegistry, resolvePack, resolveValue, type RegistryPack, type RegistryValue } from "../src/registry";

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
  test("lineATyped: only plain boolean, plain number, or exactly {min,max}, and never with a note", () => {
    expect(lineATyped("notice", { min: 10, max: 50 }, null, "")).toEqual({ kind: "days", min: 10, max: 50 });
    expect(lineATyped("notice", { min: 14 }, null, "")).toEqual({ kind: "days", min: 14, max: null });
    expect(lineATyped("notice", { min: 10, max: 50, note: "unless bylaws say otherwise" }, null, "")).toBeNull();
    expect(lineATyped("notice", { min: 10, max: 50, delivery: "x" }, null, "")).toBeNull();
    expect(lineATyped("notice", { max: 50 }, null, "")).toBeNull();
    expect(lineATyped("notice", { min: 10, max: 50 }, "a note", "")).toBeNull();
    expect(lineATyped("notice", "48 hours by email", null, "")).toBeNull();
    expect(lineATyped("minutes_deadline_days", 90, "draft only", "")).toBeNull();
    expect(lineATyped("proxy", false, "a society may appoint a representative", "")).toBeNull();
    expect(lineATyped("special_meeting_caller", 2000, null, "")).toBeNull(); // no unit
    expect(lineATyped("proxy", true, null, "")).toEqual({ kind: "boolean", value: true });
  });
  test("every typed line A reading in the committed packs comes from a plain value with no note and no extra key", () => {
    const src: any[] = [JSON.parse(readFileSync(join(root, "docs/research/rule-packs.json"), "utf8"))];
    for (const f of readdirSync(join(root, "docs/research/extra")).filter((f) => f.endsWith(".json"))) src.push(JSON.parse(readFileSync(join(root, "docs/research/extra", f), "utf8")));
    const leaves = new Map<string, any>();
    for (const j of src) for (const e of j.packs) { const r = e.research ?? e; for (const [k, l] of Object.entries<any>(r)) if (l && typeof l === "object" && "value" in l) leaves.set(`${r.id}|${k}`, l); }
    let typedCount = 0;
    for (const p of all.filter((p) => p.origin.kind === "line-a")) for (const v of p.values) if (v.typed) {
      typedCount++;
      expect(v.note).toBeNull();
      const parsed = (() => { try { return JSON.parse(v.text!); } catch { return v.text; } })();
      if (parsed && typeof parsed === "object") expect(Object.keys(parsed).every((k) => k === "min" || k === "max")).toBe(true);
      expect(typeof v.text === "string" && /hour|whichever|unless|working/i.test(v.text)).toBe(false);
    }
    expect(typedCount).toBe(21);
    expect(leaves.size).toBeGreaterThan(0);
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
