import { RuleTester } from "oxlint/plugins-dev";

import { noModuleMockingRule } from "@/rules/no-module-mocking.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

const error = { messageId: "moduleMock" };

tester.run("anti-slop/no-module-mocking", noModuleMockingRule, {
  valid: [
    "import { vitest } from 'other'; vitest.mock('./module');",
    "vi.spyOn(store, 'save');",
    "const vi = { mock() {} }; vi.mock();",
    "function test(jest: { mock(): void }) { jest.mock(); }",
    "import { vi as localVi } from '@test/rules/helpers'; localVi.mock('./module');",
  ],
  invalid: [
    { code: "vitest.mock('./module');", errors: [error] },
    { code: "import { vitest } from 'vitest'; vitest.mock('./module');", errors: [error] },
    { code: "import { vitest as api } from 'vitest'; api.doMock('./module');", errors: [error] },
    { code: "vi.mock('./user-store');", errors: [error] },
    { code: "jest.mock('./user-store');", errors: [error] },
    { code: "vi['doMock']('./user-store');", errors: [error] },
    { code: "jest.unstable_mockModule('./user-store');", errors: [error] },
    {
      code: "import { vi as testApi } from 'vitest'; testApi.mock('./user-store');",
      errors: [error],
    },
    {
      code: "import { jest } from '@jest/globals'; jest.mock('./user-store');",
      errors: [error],
    },
  ],
});
