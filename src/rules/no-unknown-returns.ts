import { defineRule } from "@oxlint/plugins";

import { functionContractVisitors, type FunctionContract } from "../shared/function-contracts.ts";

import type { ESTree } from "@oxlint/plugins";

import {
  typeAliasEnvironment,
  hasVisibleTypeBinding,
  resolvedTypeMatches,
} from "../shared/type-alias-resolution.ts";

export const noUnknownReturnsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow functions whose explicit return contract is unknown or Promise<unknown>.",
    },
    messages: {
      unknownReturn:
        "This function exposes `unknown` to its caller. Parse the value at its boundary and return a named domain type.",
    },
  },
  createOnce(context) {
    const resolvesToUnknown = (type: ESTree.TSType): boolean =>
      resolvedTypeMatches(type, typeAliasEnvironment(context.sourceCode), (resolved, matches) => {
        if (resolved.type === "TSUnknownKeyword") {
          return true;
        }

        if (resolved.type === "TSUnionType") {
          return resolved.types.some(matches);
        }

        if (
          resolved.type !== "TSTypeReference" ||
          resolved.typeName.type !== "Identifier" ||
          (resolved.typeName.name !== "Promise" && resolved.typeName.name !== "PromiseLike")
        ) {
          return false;
        }

        if (
          hasVisibleTypeBinding(
            resolved.typeName.name,
            resolved,
            typeAliasEnvironment(context.sourceCode),
          )
        ) {
          return false;
        }

        const value = resolved.typeArguments?.params[0];

        return value !== undefined && matches(value);
      });

    const checkReturnType = (node: FunctionContract) => {
      const annotation = node.returnType;

      if (annotation === null || annotation === undefined) {
        return;
      }

      if (!resolvesToUnknown(annotation.typeAnnotation)) {
        return;
      }

      context.report({ node: annotation.typeAnnotation, messageId: "unknownReturn" });
    };

    return functionContractVisitors(checkReturnType);
  },
});
