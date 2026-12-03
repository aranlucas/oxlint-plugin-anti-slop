import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";

const baseline = "5d21ab133c77c8fcae0e9a072b03ba31ca24f960";

const historicalSources = [
  "src/shared/type-alias-resolution.ts",
  "src/shared/array-method.ts",
  "src/shared/dictionary-types.ts",
];

test("scope fixtures detect five pre-audit regressions and pass the four controls", (t) => {
  const checkout = mkdtempSync(join(tmpdir(), "anti-slop-baseline-"));
  t.onTestFinished(() => rmSync(checkout, { recursive: true, force: true }));

  const report = resolve("reliability-baseline.json");
  rmSync(report, { force: true });

  for (const path of ["src", "test", "package.json", "tsconfig.json", "vitest.config.ts"]) {
    cpSync(path, join(checkout, path), { recursive: true });
  }

  symlinkSync(resolve("node_modules"), join(checkout, "node_modules"), "junction");
  execFileSync("git", [
    "archive",
    "--output",
    join(checkout, "baseline.tar"),
    baseline,
    ...historicalSources,
  ]);
  execFileSync("tar", ["-xf", "baseline.tar"], { cwd: checkout });

  const result = spawnSync(
    "pnpm",
    [
      "exec",
      "vitest",
      "run",
      "--project",
      "unit",
      "test/rules/reliability-scope.test.ts",
      "--reporter=json",
      `--outputFile=${report}`,
    ],
    { cwd: checkout, encoding: "utf8" },
  );

  assert.ifError(result.error);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);

  // SAFETY: The pinned Vitest JSON reporter produced this file in the child process above.
  const findings = /** @type {import("vitest/node").JsonTestResults} */ (
    JSON.parse(readFileSync(report, "utf8"))
  );

  expect(findings).toMatchObject({ numFailedTests: 5, numPassedTests: 4, numTotalTests: 9 });

  const cases = findings.testResults.flatMap((suite) => suite.assertionResults);
  expect(cases).toHaveLength(9);

  const failures = cases.filter((entry) => entry.status === "failed");
  expect(failures).toHaveLength(5);

  for (const entry of failures) {
    expect(entry.failureMessages, entry.fullName).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^AssertionError \[ERR_ASSERTION\]: Should have/u),
      ]),
    );
  }
});
