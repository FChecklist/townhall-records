// Project: TOWNHALL (Townhall Records app)
// VARIANT (not merged): the "I agree to these terms" box is VISIBLE and NOT ticked on the first sign-in and on Recreate; the tick is the acceptance.
// This replaces the guard of 10 Dec 2026 (hidden and pre-ticked) for the owner to choose between the two.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const desk = readFileSync("apps/api/public/assets/desk.js", "utf8");
const end = readFileSync("apps/api/public/assets/desk-end.js", "utf8");

describe("VARIANT: terms tick box is visible and not ticked", () => {
  test("first sign-in: visible, unticked; the button needs the tick and sends what was ticked", () => {
    expect(desk).not.toContain('{ class: "choice", style: "display:none" }, agree');
    expect(desk).toContain('"data-test": "agree" }');
    expect(desk).not.toContain('"data-test": "agree", checked: true');
    expect(desk).toContain("signIn(eid, pid, code, agree.checked,");
    expect(desk).toContain("go.disabled = true");
  });
  test("Recreate: visible, unticked; acceptance is the tick", () => {
    expect(end).not.toContain('{ class: "choice", style: "display:none" }, agree');
    expect(end).toContain('"data-test": "rc-agree" }');
    expect(end).not.toContain('"data-test": "rc-agree", checked: true');
    expect(end).toContain("acceptTerms: agree.checked");
    expect(end).toContain("Tick the box to agree to the terms.");
  });
});
