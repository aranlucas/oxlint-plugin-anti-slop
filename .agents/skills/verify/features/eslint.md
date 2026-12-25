# Rules in ESLint

The same package loads in an ESLint flat config, for projects that do not use Oxlint. It also ships types.

## Sub-features

- ESLint reports the same rules on the same lines as Oxlint
- The plugin type-checks in a strict TypeScript project

## How to get to it (user POV)

Import the plugin in `eslint.config.js` as the README shows, and run `pnpm exec eslint`.

## Driving it with eslint and tsc

Preconditions: the shell and baseline from [README.md](README.md), and steps 1 and 2 of [oxlint.md](oxlint.md) done.

1. Lint the bad file with every rule. Expect `exit 1` and `same findings as Oxlint`.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   cat > eslint.config.js <<'JS'
   import antiSlop from "@aranlucas/oxlint-plugin-anti-slop";
   import tseslint from "typescript-eslint";

   const rules = Object.fromEntries(Object.keys(antiSlop.rules).map((name) => [`anti-slop/${name}`, "error"]));

   export default [{ files: ["**/*.ts"], languageOptions: { parser: tseslint.parser }, plugins: { "anti-slop": antiSlop }, rules }];
   JS
   iso pnpm exec eslint --format json bad.ts > eslint.json; echo "exit $?"
   jq -r '.[].messages[] | "\(.line) \(.ruleId)"' eslint.json | sort | tee "$EVIDENCE/eslint.txt"
   diff "$EVIDENCE/eslint.txt" <(sed -n 's/^bad.ts:\([0-9]*\):.*anti-slop(\([a-z-]*\)).*/\1 anti-slop\/\2/p' bad.txt | sort) && echo 'same findings as Oxlint'
   )
   ```

2. Lint the good files. Expect only `exit 0`. A finding in `safety.ts` means that a rule does not see the comment in ESLint.

   ```sh
   (cd "${CHECKED:?run Doctor first}/app" || exit
   iso pnpm exec eslint good.ts safety.ts; echo "exit $?"
   )
   ```

3. Type-check a config, then one with a wrong member. Expect `exit 0`, then an error for `nope` and `exit 2`.

   ```sh
   types() { iso pnpm exec tsc --strict --noEmit --module nodenext "$1"; echo "exit $?"; }
   (cd "${CHECKED:?run Doctor first}/app" || exit
   echo 'import plugin from "@aranlucas/oxlint-plugin-anti-slop"; console.log(plugin.rules);' > types.mts; types types.mts
   sed 's/plugin.rules/plugin.nope/' types.mts > wrong.mts; types wrong.mts
   )
   ```

## Gotchas

- `typescript-eslint` stops with an error on TypeScript 7, so Launch installs TypeScript 6 in the app.
- ESLint needs a TypeScript parser to read `.ts` files. A parser error has no rule name and shows as `null`.
