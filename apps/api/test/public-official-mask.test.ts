// Project: TOWNHALL (in-app product, apps/api public routes)
// Version: 0.3.8 (change id CHG-TOWNHALL-20261213-004)
// Date: 2026-12-13
// Purpose: DEC-P06-017. Public routes show committee, officer and observer names masked: the public event JSON
//          (model and chronology), the public template and the officials table of the public report page.
//          The staff-only full read (GET /api/events/:id/officials/full, DEC-P06-002) still shows the full names.
//          Not checked here, by owner decision (DEC-P06-001, DEC-P06-003): the signed log and the report's embedded
//          signed data keep the original entries.
// Run: bun test --isolate apps/api/test/public-official-mask.test.ts
import { describe, expect, test } from "bun:test";
import { H } from "./harness";
import { build } from "./states";
import { maskName } from "../../../packages/engine/src/masking";
import { describeAction } from "../../../packages/engine/src/lifecycle";

// Seven representative official names: two, three and four words, one with a middle name, one short.
const NAMES = ["Anand Kumar Verma", "Lakshmi Iyer", "Om Rao", "Ruth Jo Lee", "Mohammed Ali Khan", "Priya Sharma", "Devika Menon"];

/** A published meeting with the seven officials added by the Organizer. */
async function withOfficials() {
  const w = await build(await H.make(), "published", "meeting", false);
  for (const name of NAMES) {
    const r = await w.h.call("POST", `/api/events/${w.ctx.eid}/officials`, { group: "committee", groupLabel: "Meeting Conduct Committee", name, designation: "Member", authority: "Helps conduct the meeting", note: "" }, w.tokens.organizer);
    expect(r.status).toBeLessThan(300);
  }
  return w;
}

/** The report page without its embedded signed-data block (the signed log keeps the original entries by owner decision). */
const visibleOf = (html: string) => html.replace(/<script type="application\/json" id="aoa-data">[\s\S]*?<\/script>/, "");

describe("unauthenticated routes show masked official names", () => {
  test("public JSON GET /api/events/:id: the officials list and the whole body are masked", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}`);
    expect(r.status).toBe(200);
    expect(r.body.model.officials.map((o: any) => o.name)).toEqual(NAMES.map((n) => maskName(n)));
    for (const name of NAMES) {
      expect(r.text).not.toContain(name);
      expect(r.text).toContain(maskName(name));
    }
  });

  test("public template GET /api/events/:id/template carries no official names", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/template`);
    expect(r.status).toBe(200);
    // Officials are copied into a template only for the verified Organizer of the source event (clone.ts), so an anonymous read gets none.
    expect(r.body.officials).toEqual([]);
    for (const name of NAMES) expect(r.text).not.toContain(name);
  });

  test("public report page GET /api/r/:id: the officials table shows masked names", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/r/${w.ctx.eid}`);
    expect(r.status).toBe(200);
    const visible = visibleOf(r.text);
    const start = visible.indexOf("Committee, officers and observers");
    expect(start).toBeGreaterThan(-1);
    const table = visible.slice(start, visible.indexOf("</table>", start));
    for (const name of NAMES) {
      expect(table).not.toContain(name);
      expect(table).toContain(maskName(name));
    }
  });

  test("the chronology line for an added official is masked", () => {
    const line = describeAction("official_set", { name: "Lakshmi Iyer", designation: "Member", group: "committee" });
    expect(line).not.toContain("Lakshmi Iyer");
    expect(line).toContain(maskName("Lakshmi Iyer"));
  });
});

describe("the staff-only full read keeps the full names", () => {
  test("GET /api/events/:id/officials/full with the Organizer's token shows every full name", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/officials/full`, undefined, w.tokens.organizer);
    expect(r.status).toBe(200);
    for (const name of NAMES) expect(r.text).toContain(name);
  });
});
