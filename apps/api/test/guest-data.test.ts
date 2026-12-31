// Owner's rule (29 Dec 2026): no guest sees another guest's data, and a secret paper vote cannot be traced to a flat.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const handler = readFileSync("apps/api/src/handler.ts", "utf8"), desk = readFileSync("apps/api/public/assets/desk-day.js", "utf8");

describe("the secret paper ballot", () => {
  test("the receipt of a counted paper comes from a random value, never from the printed serial", () => {
    expect(handler).not.toContain("receiptOf(m[2]!, bc.choices, tk.serial)");
    expect(handler).toContain("receiptOf(m[2]!, bc.choices, randomHex(16))");
  });
  test("the desk keeps no list pairing a flat with a paper code, and offers no scan from a flat's row", () => {
    expect(desk).not.toMatch(/flatNo: sel\.value, serial/); expect(desk).not.toContain("rec.token"); expect(desk).not.toContain('"data-test": "scan-" + p.pointId');
  });
});

describe("the public record", () => {
  test("carries no mobile digits, location flags, typed reasons or whose data was opened or erased", () => {
    const written = [...handler.matchAll(/tx\.add\("(mobile_confirmed|evidence_filed|subject_access|person_erased)"[^\n]*/g)].map((m) => m[0]).join("\n");
    expect(written.length).toBeGreaterThan(0);
    for (const word of ["maskedMobile:", "flags", "hasLocation", "subject:", "reason", "refs"]) expect(written.replace(/await tx\.commit[^\n]*/g, "")).not.toContain(word);
  });
});

describe("replacing the Monitor", () => {
  test("publishes no typed words", () => {
    expect(handler).not.toContain('"Replaced: " + swapReason');
    expect(handler).toContain('"Replaced: " + PRIVATE_NOTE');
  });
});
