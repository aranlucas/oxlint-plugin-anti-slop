import type { ESTree } from "@oxlint/plugins";

export function unwrapParentheses(node: ESTree.Expression): ESTree.Expression {
  let current = node;

  while (current.type === "ParenthesizedExpression") {
    current = current.expression;
  }

  return current;
}

export function unwrapExpression(node: ESTree.Node): ESTree.Node {
  while (
    node.type === "ParenthesizedExpression" ||
    node.type === "ChainExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSTypeAssertion" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSSatisfiesExpression"
  ) {
    node = node.expression;
  }

  return node;
}
