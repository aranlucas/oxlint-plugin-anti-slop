import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import plugin from "../src/index.ts";

test("the README catalog lists every exported rule once with its automatic fix status", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const catalog = readme.split("## Rule catalog")[1]?.split("\n#")[0] ?? "";

  const rows = catalog
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2);

  const documented = rows.map((line) => {
    const [, name, , fix] = line.split("|");

    return [name.trim(), fix.trim()];
  });

  const expected = Object.entries(plugin.rules ?? {}).map(([name, rule]) => [
    `\`${name}\``,
    rule.meta?.fixable ? "Yes" : "No",
  ]);

  expect(documented).toHaveLength(expected.length);
  expect(documented).toEqual(expect.arrayContaining(expected));
});
