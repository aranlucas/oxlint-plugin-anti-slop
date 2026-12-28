import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

import { unwrapExpression } from "../shared/expressions.ts";
import { enclosingFunction } from "../shared/function-contracts.ts";

function isInsideTypeGuard(node: ESTree.Node): boolean {
  return enclosingFunction(node)?.returnType?.typeAnnotation.type === "TSTypePredicate";
}

function isExistenceProbe(node: ESTree.UnaryExpression): boolean {
  let operand: ESTree.Node = node;

  while (operand.parent !== null && unwrapExpression(operand.parent) === node) {
    operand = operand.parent;
  }

  const parent = operand.parent;

  if (
    parent?.type !== "BinaryExpression" ||
    !["===", "!==", "==", "!="].includes(parent.operator)
  ) {
    return false;
  }

  const other = unwrapExpression(parent.left === operand ? parent.right : parent.left);

  if (other.type === "TemplateLiteral") {
    return other.expressions.length === 0 && other.quasis[0].value.cooked === "undefined";
  }

  return other.type === "Literal" && other.value === "undefined";
}

export const noRuntimeTypeofRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow runtime typeof checks; external values must be decoded into meaningful types at their I/O boundary.",
    },
    messages: {
      runtimeTypeof:
        "A `typeof` check narrows a representation without establishing its contract. Parse input at its I/O boundary, then branch on the domain value.",
    },
    schema: [
      {
        type: "object",
        properties: {
          allowInTypeGuards: { type: "boolean" },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ allowInTypeGuards: false }],
  },
  createOnce(context) {
    return {
      UnaryExpression(node) {
        const option = context.options?.[0];

        const allowInTypeGuards =
          typeof option === "object" &&
          option !== null &&
          !Array.isArray(option) &&
          option.allowInTypeGuards === true;

        if (
          node.operator === "typeof" &&
          !isExistenceProbe(node) &&
          (!allowInTypeGuards || !isInsideTypeGuard(node))
        ) {
          context.report({ node, messageId: "runtimeTypeof" });
        }
      },
    };
  },
});
