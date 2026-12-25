# Rules in Oxlint

A project adds the plugin to `jsPlugins` and turns on the rules it wants. Oxlint then reports low-evidence code, and can add missing blank lines.

## Sub-features

- Every rule reports the code it is for
- The closest acceptable code passes
- `--fix` adds blank lines only, and a second run changes nothing
- Empty files, CRLF line endings and JSX do not crash a rule
- A wrong rule name is an error, not a rule that is silently off

## How to get to it (user POV)

Install the package, add it to `.oxlintrc.json` as the README shows, and run `pnpm exec oxlint`.

## Driving it with oxlint

Preconditions: the shell and baseline from [README.md](README.md).

1. Lint bad code. Expect `exit 1` and `every rule fired`. A line with `<` names a rule that stayed silent.

   ```sh
   lint() { { iso pnpm exec oxlint --format unix "$@"; echo "exit $?"; } 2>&1 | tee -a "$EVIDENCE/oxlint.txt"; }
   (cd "${CHECKED:?run Doctor first}/app" || exit
   cat > bad.ts <<'TS'
   import { pathToFileURL } from "node:url";
   import { vi } from "vitest";
   vi.mock("./database");
   type Anything = unknown;
   type Bag = Record<string, unknown>;
   const users = [];
   export const emails = users.filter(isActive).map(toEmail);
   export const byId = users.reduce((all, user) => Object.assign({}, all, { [user.id]: user }), {});
   export const options = { ...(debug ? { debug } : {}) };
   export const settings: object = { port: 3000 };
   export function size(value: object): number { return count(value); }
   export const highest = Reflect.apply(Math.max, null, [1, 2]);
   export const isText = typeof highest === "string";
   export const userShape = 1;
   export function read(input: unknown): unknown {
     return Reflect.get(globalThis, "x") as unknown as string;
   }
   export function parse(): string {
     const widened: unknown = { id: "1" };
     return (widened as { id: string }).id;
   }
   save().catch(() => undefined);
   export const isMain = import.meta.url === pathToFileURL(process.argv[1]).href;
   TS
   lint bad.ts > bad.txt; cat bad.txt
   diff rules.txt <(sed -n 's/.*anti-slop(\([a-z-]*\)).*/\1/p' bad.txt | sort -u) && echo 'every rule fired'
   )
   ```

2. Lint the closest code that is fine. Expect only `exit 0`.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   cat > good.ts <<'TS'
   const users = [];

   export const emails = users.values().filter(isActive).map(toEmail);

   export const byId = users.reduce((all, user) => {
     all[user.id] = user;

     return all;
   }, {});

   export function size<Value extends object>(value: Value): number {
     return count(value);
   }

   export const inBrowser = typeof document !== "undefined";
   export const modes = ["light", "dark"] as const;

   save().catch(handleError);

   save().catch(() => {
     // The caller already reported this failure.
   });
   TS
   printf '// SAFETY: the parser checked this value.\nexport const id = value as UserId;\n' > safety.ts
   lint good.ts safety.ts
   )
   ```

3. Fix, then fix again. Expect `blank lines only` and `second run changed nothing`.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   cp bad.ts fixed.ts; lint --fix fixed.ts > /dev/null; cp fixed.ts again.ts; lint --fix again.ts > /dev/null
   ! cmp -s bad.ts fixed.ts && diff <(grep -v '^$' bad.ts) <(grep -v '^$' fixed.ts) && echo 'blank lines only'
   cmp fixed.ts again.ts && echo 'second run changed nothing'
   )
   ```

4. Try odd input. Expect `exit 1`, `same findings with CRLF`, and no line with `Error running JS plugin`.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   : > empty.ts; sed "s/\$/$(printf '\r')/" bad.ts > crlf.ts; echo 'export const View = () => <p>{String(1)}</p>;' > view.tsx
   lint empty.ts crlf.ts view.tsx > odd.txt; tail -1 odd.txt; grep 'Error running' odd.txt
   file crlf.ts; diff <(grep '^bad' bad.txt | cut -d: -f2-) <(grep '^crlf' odd.txt | cut -d: -f2-) && echo 'same findings with CRLF'
   )
   ```

5. Misspell a rule. Expect `Rule 'no-such-rule' not found in plugin 'anti-slop'` and `exit 1`.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   sed 's/no-reflect-get/no-such-rule/' .oxlintrc.json > wrong.json; lint -c wrong.json good.ts
   )
   ```

## Gotchas

- `unix` output names each rule as `anti-slop(rule)`, while configs and disable comments use `anti-slop/rule`.
- The rules read syntax. Undefined names such as `save` are fine in samples.
