// Proves the privacy scans are not vacuous: every secret (full name, first name, surname of all three people, plus e-mails and phones where the output can carry them) is PLANTED into each output kind the scans read, and the very same scan call must report it. A scan blinded by an encoding step (e.g. the PDF writer turning letters above U+00FF into "?") fails here.
import { describe, expect, test } from "bun:test";
import { buildReportModel, extractData, extractSeal } from "../src/model";
import { renderReportHtml, sealReport } from "../src/render";
import { renderReportPdf } from "../src/pdf";
import { cloneTemplate } from "../src/clone";
import { maskName, scanPublic } from "../src/masking";
import { HOST, OFFICER, ORG, PRIVATE_STRINGS, Scenario, testKey } from "./helpers";

const PEOPLE = [ORG, HOST, OFFICER];
const NAME_PARTS = PEOPLE.flatMap((p) => [p.name, ...p.name.split(" ")]);
const scan = (text: string) => scanPublic(text, { allow: ["REG/2020/118"], forbidden: PRIVATE_STRINGS });
const reports = (text: string, secret: string) => scan(text).some((f) => f.kind === "forbidden" && f.sample === secret);

// exactly how pdf.test.ts reads a PDF: latin-1 bytes, then the printed strings
const raw = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
const pdfText = (b: Uint8Array) => [...raw(b).matchAll(/\((.*)\) Tj ET/g)].map((m) => m[1]!.replace(/\\([()\\])/g, "$1")).join("\n");

async function base() {
  const s = await Scenario.fullMeeting(true); const k = await testKey(); const st = await s.state();
  return { s, k, st, model: buildReportModel(st) };
}

describe("secret names are safe test data", () => {
  test("every name part holds a Latin-1 accented letter (0x80-0xFF) and nothing above 0xFF: invisible to random base64/hex, intact in the PDF", () => {
    for (const part of NAME_PARTS) {
      const codes = [...part].map((c) => c.codePointAt(0)!);
      expect(codes.some((c) => c >= 0x80 && c <= 0xff)).toBe(true);
      expect(codes.every((c) => c <= 0xff)).toBe(true);
      expect(part).toBe(part.normalize("NFC"));
    }
  });
  test("the accent sits after the 3 shown letters: masked output is unchanged", () => {
    expect(maskName(ORG.name)).toBe("Raj****** Aga******"); expect(maskName(HOST.name)).toBe("Neh****** Gup******"); expect(maskName(OFFICER.name)).toBe("Sun****** Ver******");
  });
  test("the original flake cannot return: no secret is found in a large amount of random base64, base64url and hex", () => {
    const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
    for (let i = 0; i < 300; i++) { // many short blobs: signatures/keys/hashes are a few dozen to a few hundred characters
      const bytes = rnd(96); const b64 = btoa(String.fromCharCode(...bytes)); const hex = [...bytes].map((x) => x.toString(16).padStart(2, "0")).join("");
      expect(scanPublic(b64 + " " + b64.replaceAll("+", "-").replaceAll("/", "_") + " " + hex, { forbidden: NAME_PARTS })).toEqual([]);
    }
  });
});

describe("the scans can see a leak in every output they read", () => {
  test("HTML page, sealed HTML and JSON model: each planted secret is reported", async () => {
    const { s, k, model } = await base();
    for (const secret of PRIVATE_STRINGS) {
      const m = structuredClone(model); m.title = secret;
      const page = renderReportHtml(m, s.entries, k.publicKeyRaw, k.kid);
      const sealed = (await sealReport(page, m, k.privateKeyPkcs8, k.kid)).html;
      for (const [kind, text] of [["html", page], ["sealed html", sealed], ["json model", JSON.stringify(m)]] as const) expect([kind, reports(text, secret)]).toEqual([kind, true]);
    }
  });
  test("PDF: each planted secret survives the PDF encoding and is reported", async () => {
    const { s, k, model } = await base();
    const m0 = structuredClone(model);
    const { html } = await sealReport(renderReportHtml(m0, s.entries, k.publicKeyRaw, k.kid), m0, k.privateKeyPkcs8, k.kid);
    const data = extractData(html)!, seal = extractSeal(html)!;
    for (const secret of PRIVATE_STRINGS) {
      data.model.title = secret;
      const t = pdfText(await renderReportPdf(data, seal));
      expect([secret, reports(t, secret)]).toEqual([secret, true]);
    }
  });
  test("signed log entries (JSON) and the clone template: each planted name is reported", async () => {
    for (const secret of NAME_PARTS) {
      const s = await Scenario.create(); await s.addPoint("pt_1", "1", { title: secret });
      expect([secret, reports(JSON.stringify(s.entries), secret)]).toEqual([secret, true]);
      const dump = JSON.stringify(cloneTemplate(await s.state(), { cloneIsVerifiedOrganizerOfSource: false }));
      expect([secret, dump.toLowerCase().includes(secret.toLowerCase())]).toEqual([secret, true]); // the exact check log-report.test.ts uses on the clone
    }
  });
  test("an e-mail or phone cannot be written into a log entry at all (the append guard refuses it)", async () => {
    const s = await Scenario.create();
    for (const secret of [ORG.email, HOST.phone]) await expect(s.addPoint("pt_x", "9", { title: secret })).rejects.toThrow();
  });
});
