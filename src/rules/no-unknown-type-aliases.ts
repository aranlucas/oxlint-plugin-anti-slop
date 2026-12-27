import { defineRule } from "@oxlint/plugins";

import type { ESTree } from "@oxlint/plugins";

import { typeAliasEnvironment, resolvedTypeMatches } from "../shared/type-alias-resolution.ts";

export const noUnknownTypeAliasesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow type aliases whose resolved type is unknown; unknown must remain visible at an allowed boundary.",
    },
    messages: {
      unknownAlias:
        "Type alias `{{alias}}` hides `unknown`. Keep `unknown` explicit at the parsing boundary or on an allowed `cause` field; otherwise use the parsed owner type.",
    },
  },
  createOnce(context) {
    const resolvesToUnknown = (type: ESTree.TSType): boolean =>
      resolvedTypeMatches(type, typeAliasEnvironment(context.sourceCode), (resolved, matches) => {
        if (resolved.type === "TSUnknownKeyword") {
          return true;
        }

        return resolved.type === "TSUnionType" && resolved.types.some(matches);
      });

    return {
      TSTypeAliasDeclaration(node) {
        if (!resolvesToUnknown(node.typeAnnotation)) {
          return;
        }

        context.report({
          node: node.id,
          messageId: "unknownAlias",
          data: { alias: node.id.name },
        });
      },
    };
  },
});
