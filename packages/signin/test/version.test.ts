import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (name: string) => readFileSync(join(import.meta.dir, "..", name), "utf8");

test("version.json, package.json and CHANGELOG name the same version", () => {
  const v = JSON.parse(read("version.json"));
  expect(v.version).toBe(JSON.parse(read("package.json")).version);
  expect(v.changes[0].version).toBe(v.version);
  expect(read("CHANGELOG.md")).toContain(`## ${v.version}`);
  expect(read("CHANGELOG.md")).toContain(v.commit);
});
