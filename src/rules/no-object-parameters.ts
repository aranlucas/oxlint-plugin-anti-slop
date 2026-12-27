import { defineRule } from "@oxlint/plugins";

import { functionContractVisitors, type FunctionContract } from "../shared/function-contracts.ts";

import type { ESTree } from "@oxlint/plugins";

import {
  functionParameterBindingName,
  functionParameterTypeAnnotation,
} from "../shared/function-parameters.ts";
import { typeAliasEnvironment, resolvedTypeMatches } from "../shared/type-alias-resolution.ts";

export const noObjectParametersRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow object function parameters; inputs must use an owner-provided type and be parsed at their boundary.",
    },
    messages: {
      objectParameter:
        "Parameter `{{parameter}}` uses the broad `object` type. Accept a named owner type; parse external input at its boundary before calling this function.",
    },
  },
  createOnce(context) {
    const resolvesToObject = (type: ESTree.TSType): boolean =>
      resolvedTypeMatches(type, typeAliasEnvironment(context.sourceCode), (resolved, matches) => {
        if (resolved.type === "TSObjectKeyword") {
          return true;
        }

        return resolved.type === "TSUnionType" && resolved.types.some(matches);
      });

    const checkParameters = (node: FunctionContract) => {
      for (const parameter of node.params) {
        const annotation = functionParameterTypeAnnotation(parameter);

        if (annotation === null || annotation === undefined) {
          continue;
        }

        if (!resolvesToObject(annotation.typeAnnotation)) {
          continue;
        }

        context.report({
          node: annotation.typeAnnotation,
          messageId: "objectParameter",
          data: { parameter: functionParameterBindingName(parameter, context.sourceCode) },
        });
      }
    };

    return functionContractVisitors(checkParameters);
  },
});
