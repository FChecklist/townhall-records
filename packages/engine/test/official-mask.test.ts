// Project: TOWNHALL (in-app product, apps/api and packages/engine)
// Version: 0.3.6 (change id CHG-TOWNHALL-20261211-002)
// Date: 2026-12-11
// Purpose: owner ruling (a) of 11 Dec 2026. The public report shows committee, officer and observer
//          names masked with the same maskName helper used for people. This test proves that a full
//          official name does not appear in the visible public page or in the PDF, and that the masked form does.
import { describe, expect, test } from "bun:test";
import { buildReportModel } from "../src/model";
import { renderReportHtml } from "../src/render";
import { renderReportPdf } from "../src/pdf";
import { maskName } from "../src/masking";
import { ORG, Scenario, testKey } from "./helpers";

const OFFICIAL_NAME = "Anand Kumar Verma";

/** Builds a meeting with one committee member added before the start (the same order the API uses). */
async function scenarioWithOfficial() {
  const s = await Scenario.create();
  await s.add("official_set", { pid: ORG.pid, role: "organizer" }, { id: "of_a1b2c3d4", group: "committee", groupLabel: "Election Conduct Committee", name: OFFICIAL_NAME, designation: "Chairperson", authority: "Presides over the vote", note: "" });
  await s.addPoint("pt_1", "1", {});
  await s.pay(); await s.publish(); await s.start();
  for (let i = 0; i < 4; i++) await s.attend(`A-${101 + i}`);
  await s.open("pt_1");
  for (let i = 0; i < 4; i++) await s.voteOpen(`A-${101 + i}`, "pt_1", ["yes"]);
  await s.close("pt_1"); await s.closeEvent();
  return s;
}

/** The visible page: everything except the script blocks (the embedded data and the translations). */
const visibleText = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "");

describe("officials are masked on the public report (owner ruling (a))", () => {
  test("the masked form is what maskName returns for the official, and the full name is not on the visible public page", async () => {
    const s = await scenarioWithOfficial();
    const k = await testKey();
    const html = renderReportHtml(buildReportModel(await s.state()), s.entries, k.publicKeyRaw, k.kid);
    const masked = maskName(OFFICIAL_NAME);
    expect(masked).toBe("Ana****** Kum****** Ver******");
    expect(visibleText(html)).toContain(masked);
    expect(visibleText(html)).not.toContain(OFFICIAL_NAME);
  });

  test("the PDF shows the masked form and never the full official name", async () => {
    const s = await scenarioWithOfficial();
    const k = await testKey();
    const model = buildReportModel(await s.state());
    const data = { model, log: s.entries, publicKey: k.publicKeyRaw, kid: k.kid };
    const pdf = new TextDecoder("latin1").decode(await renderReportPdf(data as any, null, { reportUrl: "https://example.test/r/abc" }));
    expect(pdf).toContain(maskName(OFFICIAL_NAME));
    expect(pdf).not.toContain(OFFICIAL_NAME);
  });
});
