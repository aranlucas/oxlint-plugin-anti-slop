---
name: verify
description: Verify oxlint-plugin-anti-slop the way a consumer gets it. Packs the tarball, installs it in a throwaway project, and runs Oxlint and ESLint with every rule on bad and good code. Use after changing a rule, a fixer, options, exports or the build. Skip for docs-only or test-only changes.
---

# Verify the anti-slop plugin

`pnpm ci:check` is the repo's own gate. This skill shows what a person sees when they lint their code with the installed package. It never publishes.

## Launch

Needs Node 26, pnpm 12, `jq` and the npm registry. No secrets, no ports. Run everything in one shell, from the repo root. The build happens in a copy under `$RUN`, so the checkout stays unchanged and two runs can go side by side.

`iso` gives a command a temporary home folder, so your own pnpm store and settings are neither read nor changed. `files` lists what is in the checkout, without ignored files.

```sh
REPO=$PWD; RUN=$(mktemp -d) && : > "$RUN/.verify-run" && EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)} && mkdir -p "$EVIDENCE" "$RUN/home" "$RUN/src" "$RUN/app" && echo "evidence: $EVIDENCE"
iso() { env -u PNPM_HOME -u XDG_CONFIG_HOME -u XDG_CACHE_HOME -u XDG_DATA_HOME -u XDG_STATE_HOME HOME="${RUN:?}/home" "$@" < /dev/null; }
files() { (cd "$REPO" && comm -23 <(git ls-files -co --exclude-standard | sort -u) <(git ls-files -d | sort -u)); }
sums() { files | (cd "$REPO" && tr '\n' '\0' | xargs -0 shasum 2>/dev/null); }
SUMS=$(sums); files | tar -C "$REPO" -cf - -T - | tar -xf - -C "$RUN/src"
(cd "$RUN/src" && iso pnpm install --frozen-lockfile && iso pnpm build && iso pnpm pack --pack-destination "$RUN") > "$EVIDENCE/pack.txt" 2>&1; echo "pack exit $?"
cd "$RUN/app" && echo '{"name":"app","private":true,"type":"module"}' > package.json &&
  iso pnpm add -D "$RUN"/aranlucas-oxlint-plugin-anti-slop-*.tgz oxlint eslint typescript@6 typescript-eslint && node --input-type=module -e '
import { writeFileSync } from "node:fs";
import plugin from "@aranlucas/oxlint-plugin-anti-slop";
const names = Object.keys(plugin.rules).sort();
writeFileSync("rules.txt", names.join("\n") + "\n");
writeFileSync(".oxlintrc.json", JSON.stringify({
  jsPlugins: [{ name: "anti-slop", specifier: "@aranlucas/oxlint-plugin-anti-slop" }],
  categories: { correctness: "off" },
  rules: Object.fromEntries(names.map((name) => [`anti-slop/${name}`, "error"])),
}));
console.log(`ready: ${names.length} rules`);'
```

Ready when it prints `pack exit 0`, then `ready` with the number of rules. If not, stop and read `$EVIDENCE/pack.txt`.

## Doctor

Read-only. Expect the commit you mean to test, the tool versions, then `build matches the checkout`, `installed files match` and `every rule file is exported`. Only then does it set `CHECKED`, which every step needs: without it a step stops before it writes or deletes anything.

```sh
AT="$RUN/app/node_modules/@aranlucas/oxlint-plugin-anti-slop" KEYS='{version,type,exports,dependencies,peerDependencies}'
checks() {
  git -C "$REPO" log -1 --format='%h %s'; git -C "$REPO" status --short
  node --version; iso pnpm --version; iso pnpm exec oxlint --version; iso pnpm exec eslint --version
  [ -n "$SUMS" ] && [ "$SUMS" = "$(sums)" ] && echo 'ok: build matches the checkout'
  (for d in dist README.md UPSTREAM.md LICENSE; do diff -r "$RUN/src/$d" "$AT/$d" || exit 1; done) &&
    diff <(jq "$KEYS" "$RUN/src/package.json") <(jq "$KEYS" "$AT/package.json") && echo 'ok: installed files match'
  diff <(cd "$REPO/src/rules" && ls | sed 's/\.ts$//' | sort) <(sort "$RUN/app/rules.txt") && echo 'ok: every rule file is exported'
}
doctor() { CHECKED=; checks 2>&1 | tee "$EVIDENCE/doctor.txt"; [ "$(grep -c '^ok: ' "$EVIDENCE/doctor.txt")" = 3 ] && CHECKED=$RUN || { echo 'STOP: Doctor failed'; return 1; }; }
doctor
```

## Drive

Run both, in this order. [features/README.md](features/README.md) holds the baseline and proof rules.

- [features/oxlint.md](features/oxlint.md): every rule on bad and good code, the fixer, and odd input.
- [features/eslint.md](features/eslint.md): the same rules in ESLint, and the types.

If you changed a rule, add code that should trip it to `bad.ts` and the closest code that should not to `good.ts`.

## Evidence

`$EVIDENCE` holds `pack.txt` (build and tarball contents), `oxlint.txt` and `eslint.txt` (findings and exit codes).

## Clean up

```sh
cd "$REPO" && [ "$SUMS" = "$(sums)" ] && echo 'checkout unchanged'
[ -f "${RUN:?}/.verify-run" ] && rm -rf "$RUN"; ls "$EVIDENCE"; echo "evidence kept: $EVIDENCE"
```

## Report

For each step give the exit code and the lines that matter. For a changed rule, quote the message a person sees and the code that triggers it. Say that nothing was published and which steps you skipped.
