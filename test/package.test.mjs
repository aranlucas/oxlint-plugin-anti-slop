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
