// Project P06 (Townhall), app 0.3.9: a PDF may not unpack to more than a total budget (a small file that opens to gigabytes is refused).
import { expect, test } from "bun:test";
import { readPdfTable } from "../src";
import { excelLikePdf, sheet } from "./pdfmaker";

test("a PDF that unpacks past the total budget is refused with a clear reason; with the normal budget it reads", async () => {
  const rows = Array.from({ length: 40 }, (_, i) => ["A-" + (101 + i), "Owner " + i, "1", "yes", "x" + i + "@example.com", "9876543210"]);
  const pdf = await excelLikePdf([sheet(rows as any)]);
  const ok = await readPdfTable(pdf); expect(ok.ok).toBe(true);
  const tiny = await readPdfTable(pdf, { maxUnpacked: 50 }); expect(tiny.ok).toBe(false); if (!tiny.ok) expect(tiny.reason).toContain("too large once it is opened");
  const stream = await readPdfTable(pdf, { maxStream: 50 }); expect(stream.ok).toBe(false); if (!stream.ok) expect(stream.reason).toContain("too large once it is opened"); // one stream may not pass the per-stream cap (16 MB by default)
});
