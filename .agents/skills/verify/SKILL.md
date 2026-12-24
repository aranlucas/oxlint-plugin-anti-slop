---
name: verify
description: Verify oxlint-plugin-anti-slop the way a consumer gets it. Packs the tarball, installs it in a throwaway project, and runs Oxlint with every rule on bad and good code. Use after changing a rule, a fixer, options, exports or the build. Skip for docs-only or test-only changes.
---

# Verify the anti-slop plugin

`pnpm ci:check` is the repo's own gate. This skill shows what a person sees when they lint their code with the published package.

## Launch

Needs Node 26, pnpm, and the npm registry or a warm pnpm store. No secrets, no ports. Run everything in one shell, from the repo root.

```sh
pnpm install --frozen-lockfile && pnpm build
OUT=$(mktemp -d)
pnpm pack --pack-destination "$OUT"
mkdir "$OUT/app" && cd "$OUT/app"
echo '{"name":"app","private":true,"type":"module"}' > package.json
pnpm add -D "$OUT"/aranlucas-oxlint-plugin-anti-slop-*.tgz oxlint
node --input-type=module -e '
import { writeFileSync } from "node:fs";
import plugin from "@aranlucas/oxlint-plugin-anti-slop";
const names = Object.keys(plugin.rules);
writeFileSync(".oxlintrc.json", JSON.stringify({
  jsPlugins: [{ name: "anti-slop", specifier: "@aranlucas/oxlint-plugin-anti-slop" }],
  rules: Object.fromEntries(names.map((name) => [`anti-slop/${name}`, "error"])),
}));
console.log(`${names.length} rules`);'
```

Ready when the last command prints the rule count (20 when this was written).

## Drive

1. Bad code. Exit 1. Expect `no-unknown-parameters`, `no-unknown-returns`, `no-chained-type-assertions`, `require-safety-comment-for-type-assertion`, `no-reflect-get`, `no-silent-promise-catch` and `require-readable-spacing`.

```sh
cat > bad.ts <<'TS'
export function read(input: unknown): unknown {
  return Reflect.get(globalThis, "x") as unknown as string;
}
save().catch(() => undefined);
const ready = check();
if (ready) {
  run();
}
TS
pnpm exec oxlint --format unix bad.ts
```

2. Good code. No output about `good.ts`, exit 0.

```sh
cat > good.ts <<'TS'
export function shout(text: string): string {
  return text.toUpperCase();
}
TS
pnpm exec oxlint --format unix good.ts
```

If you changed a rule, add code that should trip it to `bad.ts` and the closest code that should not to `good.ts`.

Then try to break it:

```sh
cp bad.ts fixed.ts; pnpm exec oxlint --fix fixed.ts > /dev/null; diff bad.ts fixed.ts          # 3
cp fixed.ts again.ts; pnpm exec oxlint --fix again.ts > /dev/null; cmp fixed.ts again.ts
: > empty.ts; sed 's/$/\r/' bad.ts > crlf.ts                                                   # 4
echo 'export const View = () => <p>{String(1)}</p>;' > view.tsx
pnpm exec oxlint --format unix empty.ts crlf.ts view.tsx
sed 's/no-reflect-get/no-such-rule/' .oxlintrc.json > wrong.json                               # 5
pnpm exec oxlint -c wrong.json good.ts
```

3. The fixer only adds blank lines, and a second run changes nothing: `diff` shows added empty lines, `cmp` is silent.
4. An empty file, CRLF line endings and JSX do not crash a rule. `crlf.ts` gets the same findings as `bad.ts`, and nothing says `Error running JS plugin`.
5. A wrong rule name exits 1 with `Rule 'no-such-rule' not found in plugin 'anti-slop'`.

## Clean up

```sh
cd - && rm -rf "$OUT"
```

## Report

For each step give the command, exit code and the lines that matter. For a changed rule, quote the message a person sees and the code that triggers it. Say which steps you skipped.
