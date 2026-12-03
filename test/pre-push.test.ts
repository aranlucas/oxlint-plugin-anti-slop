import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { expect, test } from "vitest";

test("pre-push checks the outgoing commit even with a fixed working tree", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "anti-slop-pre-push-"));
  t.onTestFinished(() => rmSync(directory, { recursive: true, force: true }));

  const hooks = join(directory, "hooks");
  const bin = join(directory, "bin");
  const remote = join(directory, "remote.git");
  const status = join(directory, "status.txt");

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();

  mkdirSync(hooks);
  mkdirSync(bin);
  copyFileSync(resolve(".husky/pre-push"), join(hooks, "pre-push"));
  writeFileSync(
    join(bin, "pnpm"),
    `#!/bin/sh
case "$*" in
  "install --frozen-lockfile --prefer-offline") exit 0 ;;
  "ci:check") cat status.txt; test "$(cat status.txt)" = passing ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o755 },
  );

  git("init", "-q");
  git("init", "--bare", "-q", remote);
  git("config", "user.name", "Test fixture");
  git("config", "user.email", "fixture@example.com");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", hooks);
  writeFileSync(status, "failing\n");
  git("add", "status.txt");
  git("commit", "-qm", "Failing commit");
  writeFileSync(status, "passing\n");

  const push = () =>
    spawnSync("git", ["push", remote, "HEAD:refs/heads/main"], {
      cwd: directory,
      encoding: "utf8",
      env: { ...process.env, PATH: bin + delimiter + (process.env.PATH ?? "") },
    });

  const rejected = push();
  expect(rejected.status, rejected.stderr).toBe(1);
  expect(rejected.stdout).toMatch(/^failing$/mu);
  expect(git("ls-remote", remote, "refs/heads/main")).toBe("");

  git("add", "status.txt");
  git("commit", "-qm", "Passing commit");

  const accepted = push();
  expect(accepted.status, accepted.stderr).toBe(0);
  expect(accepted.stdout).toMatch(/^passing$/mu);
  expect(git("ls-remote", remote, "refs/heads/main")).toBe(
    `${git("rev-parse", "HEAD")}\trefs/heads/main`,
  );
});
