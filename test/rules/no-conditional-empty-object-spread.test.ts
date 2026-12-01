import { RuleTester } from "oxlint/plugins-dev";

import { noConditionalEmptyObjectSpreadRule } from "@/rules/no-conditional-empty-object-spread.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

const error = { messageId: "avoid" };

tester.run("anti-slop/no-conditional-empty-object-spread", noConditionalEmptyObjectSpreadRule, {
  valid: ["const result = { ...values };", "const result = condition ? { value } : {};"],
  invalid: [
    {
      code: "const result = { ...(value !== undefined ? { value } : {}) };",
      errors: [error],
      output: null,
    },
    {
      code: "const result = { ...(condition ? {} : { value }) };",
      errors: [error],
      output: null,
    },
  ],
});
