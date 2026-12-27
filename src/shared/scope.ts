import type { ESTree, Scope, SourceCode, Variable } from "@oxlint/plugins";

type IdentifierKind = { readonly type: "Identifier" };

export function resolveVariable(
  sourceCode: SourceCode,
  identifier: Extract<ESTree.Node, IdentifierKind>,
): Variable | null {
  let scope: Scope | null = sourceCode.getScope(identifier);

  while (scope !== null) {
    const variable = scope.set.get(identifier.name);

    if (variable !== undefined) {
      return variable;
    }

    scope = scope.upper;
  }

  return null;
}

export function constInitializer(variable: Variable): ESTree.Expression | null {
  for (const definition of variable.defs) {
    if (
      definition.type === "Variable" &&
      definition.node.type === "VariableDeclarator" &&
      definition.node.id.type === "Identifier" &&
      definition.node.init !== null &&
      definition.node.parent.type === "VariableDeclaration" &&
      definition.node.parent.kind === "const"
    ) {
      return definition.node.init;
    }
  }

  return null;
}

export function isGlobalIdentifier(sourceCode: SourceCode, node: ESTree.Node, name: string) {
  if (node.type !== "Identifier" || node.name !== name) {
    return false;
  }

  const variable = resolveVariable(sourceCode, node);

  return variable === null || variable.defs.length === 0;
}
