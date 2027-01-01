import { RuleTester } from "oxlint/plugins-dev";

import { noWidenThenAssertRule } from "@/rules/no-widen-then-assert.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

const error = { messageId: "widenThenAssert" };

tester.run("anti-slop/no-widen-then-assert", noWidenThenAssertRule, {
  valid: [
    "function read() { type Record<K, V> = { k: K; v: V }; const local: Record<string, unknown> = { k: 'id', v: 1 }; return local as { k: string; v: number }; }",
    "type PropertyKey = 'id'; const item: Record<PropertyKey, unknown> = { id: 1 }; const result = item as { id: number };",
    "type Readonly<T> = { item: T }; const data: Readonly<Record<string, unknown>> = { item: {} }; const x = data as { item: { id: number } };",
    "const widened: unknown = {}; function read(widened: unknown) { return widened as { id: string }; }",
    "const widened: unknown = {}; function read() { return widened as { id: string }; }",
    "const source = { id: 'first' }; const widened: unknown = source;",
    "declare const input: unknown; const parsed = input as { readonly id: string };",
    "const { data } = new MessageEvent('message'); const widened: unknown = data; const parsed = widened as { id: string };",
  ],
  invalid: [
    {
      code: "function nested() { type Record<K, V> = { k: K; v: V }; } const widened: Record<string, unknown> = { a: 1 }; const copy = widened as { a: number };",
      errors: [error],
    },
    {
      code: "const widened: Readonly<Record<PropertyKey, unknown>> = { a: 1 }; const copy = widened as { a: number };",
      errors: [error],
    },
    {
      code: "function read() { const widened: unknown = {}; return widened as { id: string }; }",
      errors: [error],
    },
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened as { readonly id: string };",
      errors: [error],
    },
  ],
});
