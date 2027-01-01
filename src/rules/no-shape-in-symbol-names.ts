import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const FORBIDDEN_SYMBOL_NAME = "shape";

type NamedNode = ESTree.Node & { name: string };

function containsForbiddenSymbolName(name: string): boolean {
  return name.toLowerCase().includes(FORBIDDEN_SYMBOL_NAME);
}

// `namespace Geometry.Shape {}` declares its dotted name instead of referring to one.
function isNamespaceDeclarationName(name: ESTree.TSQualifiedName): boolean {
  let current: ESTree.Node = name;

  while (current.parent?.type === "TSQualifiedName") {
    current = current.parent;
  }

  return current.parent?.type === "TSModuleDeclaration";
}

function isBorrowedName(node: ESTree.Node): boolean {
  const parent = node.parent;

  return (
    parent?.type === "ImportSpecifier" ||
    parent?.type === "ExportSpecifier" ||
    parent?.type === "TSImportType" ||
    (parent?.type === "TSQualifiedName" &&
      parent.right === node &&
      !isNamespaceDeclarationName(parent)) ||
    (parent?.type === "JSXMemberExpression" && parent.property === node) ||
    (parent?.type === "JSXAttribute" && parent.name === node) ||
    (parent?.type === "Property" && !parent.computed && parent.key === node) ||
    (parent?.type === "MemberExpression" && !parent.computed && parent.property === node)
  );
}

export const noForbiddenTermInSymbolNamesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow the case-insensitive substring "shape" in JavaScript, TypeScript, private, and JSX symbol names.',
    },
    messages: {
      forbiddenSymbolName:
        'Rename symbol "{{name}}" for its domain role; "shape" describes structure rather than ownership.',
    },
  },
  createOnce(context) {
    const reportForbiddenSymbolName = (node: NamedNode) => {
      if (!containsForbiddenSymbolName(node.name) || isBorrowedName(node)) {
        return;
      }

      context.report({
        node,
        messageId: "forbiddenSymbolName",
        data: { name: node.name },
      });
    };

    return {
      Identifier: reportForbiddenSymbolName,
      PrivateIdentifier: reportForbiddenSymbolName,
      JSXIdentifier: reportForbiddenSymbolName,
    };
  },
});
