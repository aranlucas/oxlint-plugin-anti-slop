import type { ESTree, SourceCode, Variable } from "@oxlint/plugins";

import { typeAliasEnvironment, hasVisibleTypeBinding } from "./type-alias-resolution.ts";

import { resolveVariable, constInitializer } from "./scope.ts";

type ArrayMethodTarget = { readonly name: string; readonly object: ESTree.Node };

import { unwrapExpression } from "./expressions.ts";

export function resolveArrayBinding(sourceCode: SourceCode, node: ESTree.Node): Variable | null {
  node = unwrapExpression(node);

  if (node.type !== "Identifier") {
    return null;
  }

  return resolveVariable(sourceCode, node);
}

export function arrayMethodTarget(node: ESTree.Node): ArrayMethodTarget | null {
  node = unwrapExpression(node);

  if (node.type !== "MemberExpression") {
    return null;
  }

  const property = node.property;

  if (!node.computed && property.type === "Identifier") {
    return { name: property.name, object: node.object };
  }

  if (node.computed && property.type === "Literal" && typeof property.value === "string") {
    return { name: property.value, object: node.object };
  }

  return null;
}

function isArrayAnnotation(sourceCode: SourceCode, type: ESTree.TSType): boolean {
  if (type.type === "TSArrayType" || type.type === "TSTupleType") {
    return true;
  }

  if (type.type === "TSParenthesizedType") {
    return isArrayAnnotation(sourceCode, type.typeAnnotation);
  }

  if (type.type === "TSTypeOperator" && type.operator === "readonly") {
    return isArrayAnnotation(sourceCode, type.typeAnnotation);
  }

  return (
    type.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    (type.typeName.name === "Array" || type.typeName.name === "ReadonlyArray") &&
    !hasVisibleTypeBinding(type.typeName.name, type, typeAliasEnvironment(sourceCode))
  );
}

export function isKnownArrayExpression(
  sourceCode: SourceCode,
  node: ESTree.Node,
  visited = new Set<Variable>(),
): boolean {
  node = unwrapExpression(node);

  if (node.type === "ArrayExpression") {
    return true;
  }

  if (node.type === "CallExpression") {
    const method = arrayMethodTarget(node.callee);

    return (
      method !== null &&
      [
        "map",
        "filter",
        "flatMap",
        "slice",
        "concat",

        "toSorted",
        "toReversed",
        "toSpliced",
      ].includes(method.name) &&
      isKnownArrayExpression(sourceCode, method.object, visited)
    );
  }

  if (node.type !== "Identifier") {
    return false;
  }

  const variable = resolveArrayBinding(sourceCode, node);

  if (variable === null || visited.has(variable)) {
    return false;
  }

  visited.add(variable);

  if (variable.references.some((reference) => reference.isWrite() && !reference.init)) {
    return false;
  }

  for (const identifier of variable.identifiers) {
    const annotation = identifier.typeAnnotation?.typeAnnotation;

    if (annotation !== undefined) {
      return isArrayAnnotation(sourceCode, annotation);
    }
  }

  const init = constInitializer(variable);

  return init !== null && isKnownArrayExpression(sourceCode, init, visited);
}
