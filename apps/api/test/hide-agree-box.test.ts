// Project: TOWNHALL (Townhall Records app)
// Version: 0.3.3 (change id CHG-TOWNHALL-20261210-002)
// Date: 10 Dec 2026
// Purpose: owner order (10 Dec 2026): the "I agree to these terms" tick box is HIDDEN
// and pre-ticked; the button press is the acceptance. The server keeps its terms record.
// This guard fails if the box is shown again, or if it is no longer pre-ticked.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const desk = readFileSync("apps/api/public/assets/desk.js", "utf8");
const end = readFileSync("apps/api/public/assets/desk-end.js", "utf8");

describe("terms tick box is hidden by owner order", () => {
  test("first sign-in terms label is hidden and the box is pre-ticked", () => {
    expect(desk).toContain('{ class: "choice", style: "display:none" }, agree');
    expect(desk).toContain('"data-test": "agree", checked: true');
  });
  test("VARIANT (Recreate): the box is visible and NOT pre-ticked; acceptance is the tick", () => {
    expect(end).not.toContain('{ class: "choice", style: "display:none" }, agree');
    expect(end).toContain('"data-test": "rc-agree" }');
    expect(end).not.toContain('"data-test": "rc-agree", checked: true');
    expect(end).toContain("acceptTerms: agree.checked");
    expect(end).toContain("Tick the box to agree to the terms.");
  });
  test("the hidden-by-owner-order comment is present", () => {
    expect(desk).toContain("Do not unhide until the owner approves");
    expect(end).toContain("Do not unhide until the owner approves");
  });
});
