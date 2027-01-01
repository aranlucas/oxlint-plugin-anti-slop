import { RuleTester } from "oxlint/plugins-dev";

import { noForbiddenTermInSymbolNamesRule } from "@/rules/no-shape-in-symbol-names.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "tsx" } } });

const error = { messageId: "forbiddenSymbolName" };

tester.run("anti-slop/no-shape-in-symbol-names", noForbiddenTermInSymbolNamesRule, {
  valid: [
    "import { Shape as Figure } from 'geometry';",
    "export { Figure as Shape } from 'geometry';",
    "const { shape: figure } = payload;",
    "function read({ shape: { id } }) { return id; }",
    "const icon = <svg shapeRendering='auto' />;",
    "send({ shape: figure });",
    "declare const outer: External; const value = outer.inner.shape;",
    "declare const schema: ExternalSchema; schema.shape.id.parse('x');",
    "declare const schema: ExternalSchema; type Id = typeof schema.shape.id;",
    "import type * as z from 'zod'; type Fields = z.ZodRawShape;",
    "type Fields = import('zod').ZodRawShape;",
    "const icon = <Geometry.Shape />;",
  ],
  invalid: [
    { code: "const { figure: shape } = payload;", errors: [error] },
    { code: "send({ figure: shape });", errors: [error] },
    { code: "send({ [shape]: figure });", errors: [error] },
    { code: "type PayloadShape = { id: string };", errors: [error] },
    { code: "type Payload = { shape: string };", errors: [error] },
    { code: "type Id = Shape.Id;", errors: [error] },
    { code: "declare namespace Geometry.Shape { type Id = string; }", errors: [error] },
    { code: "declare namespace Geometry.Shape.Icon { type Id = string; }", errors: [error] },
    { code: "const icon = <Shape.Icon />;", errors: [error] },
    {
      code: "declare const owner: External; const shape = 'field'; const value = owner[shape];",
      errors: 2,
    },
  ],
});
