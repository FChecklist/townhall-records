// Project: TOWNHALL (in-app product, apps/api public routes)
// Version: 0.3.8 (change id CHG-TOWNHALL-20261213-004)
// Date: 2026-12-13
// Purpose: DEC-P06-017. Public routes (public JSON, public template, the officials table of the public report page)
//          show committee, officer and observer names masked. The Organizer's private view keeps the full name.
//          Not checked here, by earlier owner decisions (DEC-P06-001, DEC-P06-003, DEC-P06-018): the signed log, the
//          report's embedded signed data and the chronology "Listed ..." lines keep the original text.
// Run: bun test --isolate apps/api/test/public-official-mask.test.ts
import { describe, expect, test } from "bun:test";
import { H } from "./harness";
import { build } from "./states";
import { maskName } from "../../../packages/engine/src/masking";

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
  test("public JSON GET /api/events/:id: the officials list is masked", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}`);
    expect(r.status).toBe(200);
    expect(r.body.model.officials.map((o: any) => o.name)).toEqual(NAMES.map((n) => maskName(n)));
    // Chronology and accountability keep their "Listed ..." lines (DEC-P06-018), so they are left out of this check.
    const text = JSON.stringify({ ...r.body.model, chronology: null, accountability: null });
    for (const name of NAMES) expect(text).not.toContain(name);
  });

  test("public template GET /api/events/:id/template shows the masked names only", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/template`);
    expect(r.status).toBe(200);
    for (const name of NAMES) {
      expect(r.text).not.toContain(name);
      expect(r.text).toContain(maskName(name));
    }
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
});

describe("the Organizer's private view keeps the full names", () => {
  test("GET /api/events/:id/private with the Organizer's token shows every full name", async () => {
    const w = await withOfficials();
    const r = await w.h.call("GET", `/api/events/${w.ctx.eid}/private`, undefined, w.tokens.organizer);
    expect(r.status).toBe(200);
    for (const name of NAMES) expect(r.text).toContain(name);
  });
});
