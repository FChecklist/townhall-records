// Project: TOWNHALL (Townhall Records app)
// Change id CHG-TOWNHALL-20261227-003, 27 Dec 2026 (app not deployed)
// Purpose: owner order (27 Dec 2026): no hidden or pre-ticked consent box. This guard fails if one comes back.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const desk = readFileSync("apps/api/public/assets/desk.js", "utf8");
const end = readFileSync("apps/api/public/assets/desk-end.js", "utf8");

describe("no hidden terms tick box", () => {
  test("first sign-in has no box; the terms are shown and the button says I agree", () => {
    expect(desk).not.toContain('"data-test": "agree"');
    expect(desk).toContain('"data-test": "terms-text"');
    expect(desk).toContain('t("I agree. Sign me in")');
  });
  test("recreate screen box is visible, unticked and sent as ticked or not", () => {
    expect(end).toContain('h("label", { class: "choice" }, agree,');
    expect(end).toContain('"data-test": "rc-agree" })');
    expect(end).toContain("acceptTerms: agree.checked");
  });
});

describe("private names and contacts box", () => {
  test("starts unticked (owner order 28 Dec 2026)", () => {
    expect(end).toContain('priv = h("input", { type: "checkbox", "data-test": "rc-private" })');
    expect(end).toContain("privateRoll: priv.checked");
  });
});

describe("messages do not ask for a tick in a hidden box", () => {
  test("the three terms_required messages", () => {
    for (const f of ["apps/api/src/handler.ts", "apps/api/public/assets/core.js", "apps/api/public/assets/fixes.js"]) {
      const lines = readFileSync(f, "utf8").split("\n").filter((l) => l.includes("terms_required") && l.includes(" "));
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(l).not.toMatch(/read and tick|box is not ticked|Tick .{0,4}I agree/);
    }
  });
});
