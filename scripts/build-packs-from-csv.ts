// Builds the registry pack JSON files (packs/) from the research CSVs and the line A research JSON.
// Usage: bun scripts/build-packs-from-csv.ts [--lawdata <folder>] [--out <folder>] [--check]
//   --lawdata  folder with MASTER-countries.csv and MASTER-us-states.csv (default: lawdata/). The raw folder is research input and is NOT committed.
//   --out      repository root to write packs/ into (default: the repository root)
//   --check    write nothing; exit 1 if the files on disk differ from what the build would write
// Deterministic: same input -> same bytes (LF). No clock, no absolute paths in the output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildAll } from "../packages/engine/src/registry-build";

const argv = process.argv.slice(2);
const opt = (n: string, d: string) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1]! : d; };
const root = resolve(import.meta.dir, "..");
const lawdata = resolve(opt("--lawdata", join(root, "lawdata")));
const outRoot = resolve(opt("--out", root));
const check = argv.includes("--check");

const read = (p: string) => { if (!existsSync(p)) { console.error(`missing input: ${p.split(/[\/]/).slice(-2).join("/")}`); process.exit(2); } return readFileSync(p, "utf8"); };
const extraDir = join(root, "docs", "research", "extra");
const lineA = [
  { file: "rule-packs.json", json: JSON.parse(read(join(root, "docs", "research", "rule-packs.json"))) },
  ...readdirSync(extraDir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: `extra/${f}`, json: JSON.parse(read(join(extraDir, f))) })),
];
const out = buildAll({ countriesCsv: read(join(lawdata, "MASTER-countries.csv")), countriesFile: "MASTER-countries.csv", usCsv: read(join(lawdata, "MASTER-us-states.csv")), usFile: "MASTER-us-states.csv", lineA });

if (check) {
  let bad = 0;
  for (const [p, text] of out.files) { const f = join(outRoot, p); if (!existsSync(f) || readFileSync(f, "utf8") !== text) { console.error(`differs: ${p}`); bad++; } }
  console.log(bad ? `${bad} file(s) differ` : `packs/ matches the build (${out.files.size} files)`);
  process.exit(bad ? 1 : 0);
}
for (const [p, text] of out.files) { const f = join(outRoot, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text, { encoding: "utf8" }); }
const c = out.coverage;
console.log(`wrote ${out.files.size} files: ${c.packs} packs, ${c.values} entries`);
console.log("by confidence:", JSON.stringify(c.by_confidence));
