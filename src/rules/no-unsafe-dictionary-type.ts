import { defineRule } from "@oxlint/plugins";

import {
  classifyUnsafeDictionary,
  classifyUnsafeDictionaryValue,
} from "../shared/dictionary-types.ts";
import {
  typeAliasEnvironment,
  type TypeAliasEnvironment,
  visibleTypeAlias,
  typeReferenceName,
} from "../shared/type-alias-resolution.ts";

import type { ESTree } from "@oxlint/plugins";

function isDictionaryCandidate(node: ESTree.Node): node is ESTree.TSType {
  return (
    node.type === "TSTypeReference" ||
    node.type === "TSTypeLiteral" ||
    node.type === "TSMappedType" ||
    node.type === "TSTypeOperator" ||
    node.type === "TSParenthesizedType"
  );
}

function isInsideTypeAliasDeclaration(node: ESTree.Node): boolean {
  let current: ESTree.Node | null = node.parent;

  while (current !== null && current.type !== "Program") {
    if (current.type === "TSTypeAliasDeclaration") {
      return true;
    }

    current = current.parent;
  }

  return false;
}

function isPlainAliasConsumerUse(node: ESTree.TSType, environment: TypeAliasEnvironment): boolean {
  if (node.type !== "TSTypeReference" || node.typeArguments?.params.length) {
    return false;
  }

  const name = typeReferenceName(node);

  return (
    name !== null &&
    visibleTypeAlias(name, node, environment) !== null &&
    !isInsideTypeAliasDeclaration(node)
  );
}

function isInsideTypeParameterConstraint(node: ESTree.TSType): boolean {
  let child: ESTree.Node = node;
  let parent: ESTree.Node | null = child.parent;

  while (parent !== null && parent.type !== "Program") {
    if (parent.type === "TSTypeParameter" && parent.constraint === child) {
      return true;
    }

    child = parent;
    parent = child.parent;
  }

  return false;
}

function reportedValue(node: ESTree.TSType, environment: TypeAliasEnvironment): string | null {
  if (isInsideTypeParameterConstraint(node)) {
    return null;
  }

  if (isPlainAliasConsumerUse(node, environment)) {
    return null;
  }

  const value = classifyUnsafeDictionary(node, environment);

  if (value === null) {
    return null;
  }

  let current: ESTree.Node | null = node.parent;

  while (current !== null && current.type !== "Program") {
    if (isDictionaryCandidate(current) && classifyUnsafeDictionary(current, environment) !== null) {
      return null;
    }

    current = current.parent;
  }

  return value;
}

export const noUnsafeDictionaryTypeRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow object-dictionary contracts whose direct value type is unknown, any, object, {}, or a union/alias containing one of those escape hatches.",
    },
    messages: {
      unsafeDictionary:
        "This dictionary's {{value}} value type gives callers no concrete value contract. Use an owner/schema-derived value type; parse external payloads before insertion.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node, value: string) => {
      context.report({ node, messageId: "unsafeDictionary", data: { value } });
    };

    const reportIfUnsafe = (node: ESTree.TSType) => {
      const unsafe = reportedValue(node, typeAliasEnvironment(context.sourceCode));

      if (unsafe === null) {
        return;
      }

      report(node, unsafe);
    };

    return {
      TSTypeReference: reportIfUnsafe,
      TSTypeLiteral: reportIfUnsafe,
      TSMappedType: reportIfUnsafe,
      TSIndexSignature(node) {
        if (node.typeAnnotation === null || node.parent.type === "TSTypeLiteral") {
          return;
        }

        const unsafe = classifyUnsafeDictionaryValue(
          node.typeAnnotation.typeAnnotation,
          typeAliasEnvironment(context.sourceCode),
        );

        if (unsafe !== null) {
          report(node, unsafe);
        }
      },
    };
  },
});
