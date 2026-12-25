import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import plugin from "../src/index.ts";

test("a consumer can typecheck the packed plugin and lint with every public rule", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "anti-slop-consumer-"));
  t.onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));

  const name = "@aranlucas/oxlint-plugin-anti-slop";
  const rules = Object.keys(plugin.rules).toSorted();
  const options = /** @type {const} */ ({ cwd, encoding: "utf8", timeout: 30_000 });

  execFileSync("pnpm", ["pack", "--out", join(cwd, "plugin.tgz")], { timeout: 15_000 });
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: { [name]: "file:plugin.tgz" },
    }),
  );
  execFileSync(
    "pnpm",
    ["install", "--no-frozen-lockfile", "--ignore-scripts", "--prefer-offline"],
    options,
  );

  const source = `import plugin from "${name}";\nconsole.log(JSON.stringify(Object.keys(plugin.rules ?? {}).toSorted()));`;
  writeFileSync(join(cwd, "consumer.mts"), source);
  const exported = execFileSync(process.execPath, ["consumer.mts"], options);
  assert.deepEqual(JSON.parse(exported), rules);

  const types = spawnSync(
    "tsc",
    [
      "--strict",
      "--noEmit",
      "--module",
      "nodenext",
      "consumer.mts",
      realpathSync(
        join(
          cwd,
          `node_modules/${name}/dist/vendor/eslint-stylistic/padding-line-between-statements.d.ts`,
        ),
      ),
    ],
    options,
  );

  assert.ifError(types.error);
  assert.equal(types.status, 0, types.stdout + types.stderr);

  writeFileSync(
    join(cwd, ".oxlintrc.json"),
    JSON.stringify({
      jsPlugins: [{ name: "anti-slop", specifier: name }],
      rules: Object.fromEntries(rules.map((rule) => [`anti-slop/${rule}`, "error"])),
    }),
  );
  writeFileSync(join(cwd, "probe.js"), "export const value = Reflect.get(globalThis, 'x');\n");
  const result = spawnSync("oxlint", ["probe.js"], options);
  const output = result.stdout + result.stderr;

  assert.ifError(result.error);
  assert.equal(result.status, 1, output);
  assert.match(output, /anti-slop\(no-reflect-get\)/, output);
}, 90_000);

test("rules that compare source positions also work for an ESLint consumer", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "anti-slop-eslint-"));
  t.onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));

  const name = "@aranlucas/oxlint-plugin-anti-slop";

  const rules = [
    "no-object-parameters",
    "no-reduce-accumulator-copy",
    "no-widen-then-assert",
    "require-safety-comment-for-type-assertion",
  ];

  const options = /** @type {const} */ ({ cwd, encoding: "utf8", timeout: 60_000 });

  execFileSync("pnpm", ["pack", "--out", join(cwd, "plugin.tgz")], { timeout: 15_000 });
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: {
        [name]: "file:plugin.tgz",
        eslint: "10.17.0",
        // typescript-eslint does not load with TypeScript 7.
        typescript: "6.0.2",
        "typescript-eslint": "8.77.0",
      },
    }),
  );
  execFileSync(
    "pnpm",
    ["install", "--no-frozen-lockfile", "--ignore-scripts", "--prefer-offline"],
    options,
  );

  writeFileSync(
    join(cwd, "eslint.config.js"),
    `import antiSlop from "${name}";
import tseslint from "typescript-eslint";

export default [{
  files: ["**/*.ts"],
  languageOptions: { parser: tseslint.parser },
  plugins: { "anti-slop": antiSlop },
  rules: ${JSON.stringify(Object.fromEntries(rules.map((rule) => [`anti-slop/${rule}`, "error"])))},
}];
`,
  );
  writeFileSync(
    join(cwd, "probe.ts"),
    [
      "// SAFETY: The parser checked this value.",
      "export const justified = value as UserId;",
      "export const missing = value as UserId;",
      "export const late = value as UserId; // SAFETY: Too late.",
      "export const all = rows.reduce(function merge(acc, row) { return Object.assign({}, acc, row); }, {});",
      "export function convert(user: User) { const wide: object = user; /* SAFETY: Members are users. */ return wide as Member; }",
      "export function restore(user: User) { const wide: object = user; /* SAFETY: It was a user. */ return wide as User; }",
      "export function pick({ id }: object) { return id; }",
      "export function early(user: User) { /* SAFETY: It was a user. */ const seen = wide as User; const wide: object = user; return seen; }",
      "",
    ].join("\n"),
  );

  const result = spawnSync("pnpm", ["exec", "eslint", "probe.ts"], options);

  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stdout + result.stderr);

  const findings = result.stdout.matchAll(/^ +(\d+):\d+ .* anti-slop\/([a-z-]+)$/gmu);
  assert.deepEqual(
    Array.from(findings, ([, line, rule]) => `${line} ${rule}`),
    [
      "3 require-safety-comment-for-type-assertion",
      "4 require-safety-comment-for-type-assertion",
      "5 no-reduce-accumulator-copy",
      "7 no-widen-then-assert",
      "8 no-object-parameters",
    ],
  );
  assert.match(result.stdout, /Parameter `\{ id \}` uses/u);
}, 120_000);
