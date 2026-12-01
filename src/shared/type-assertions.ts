import type { ESTree } from "@oxlint/plugins";

export type TypeAssertionExpression = ESTree.TSAsExpression | ESTree.TSTypeAssertion;

export function isConstAssertion(node: TypeAssertionExpression): boolean {
  const { typeAnnotation } = node;

  return (
    typeAnnotation.type === "TSTypeReference" &&
    typeAnnotation.typeName.type === "Identifier" &&
    typeAnnotation.typeName.name === "const"
  );
}
