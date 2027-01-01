import { defineRule } from "@oxlint/plugins";

import type { Context, ESTree, SourceCode, Token } from "@oxlint/plugins";

import { isConstAssertion, type TypeAssertionExpression } from "../shared/type-assertions.ts";

const DEFAULT_SAFETY_MARKERS = ["SAFETY"] as const;

function configuredSafetyMarkers(
  option: Context["options"][number] | undefined,
): readonly string[] {
  if (typeof option !== "object" || option === null || !("markers" in option)) {
    return DEFAULT_SAFETY_MARKERS;
  }

  const configured = option.markers;

  if (!Array.isArray(configured)) {
    return DEFAULT_SAFETY_MARKERS;
  }

  const markers = configured.flatMap((marker) =>
    typeof marker === "string" && marker.trim().length > 0 ? [marker.trim()] : [],
  );

  return markers.length > 0 ? markers : DEFAULT_SAFETY_MARKERS;
}

function markerPattern(markers: readonly string[]): RegExp {
  const alternation = markers
    .map((marker) => marker.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`))
    .join("|");

  return new RegExp(String.raw`(?:^|[^\p{L}\p{N}_])(?:${alternation})\s*:[\s*]*[^\s*]`, "u");
}

function hasSafetyJustificationBefore(
  sourceCode: SourceCode,
  owner: ESTree.Node,
  assertion: TypeAssertionExpression,
  pattern: RegExp,
): boolean {
  const hasJustification = (target: ESTree.Node | Token) =>
    sourceCode
      .getCommentsBefore(target)
      .some((comment) => comment.range[1] <= assertion.range[0] && pattern.test(comment.value));

  if (hasJustification(owner)) {
    return true;
  }

  // Oxlint omits parentheses from the AST, so a comment before them precedes no node.
  let before = sourceCode.getTokenBefore(owner);
  let after = sourceCode.getTokenAfter(owner);

  while (before?.value === "(" && after?.value === ")") {
    if (hasJustification(before)) {
      return true;
    }

    before = sourceCode.getTokenBefore(before);
    after = sourceCode.getTokenAfter(after);
  }

  return false;
}

function hasSafetyComment(
  sourceCode: SourceCode,
  node: TypeAssertionExpression,
  pattern: RegExp,
): boolean {
  let current: ESTree.Node = node;

  while (true) {
    if (hasSafetyJustificationBefore(sourceCode, current, node, pattern)) {
      return true;
    }

    if (
      current.type.endsWith("Statement") ||
      current.type === "SwitchCase" ||
      current.type === "PropertyDefinition" ||
      current.type === "AccessorProperty" ||
      current.type === "VariableDeclaration"
    ) {
      const exportDeclaration = current.parent;

      return (
        exportDeclaration.type === "ExportNamedDeclaration" &&
        exportDeclaration.declaration === current &&
        hasSafetyJustificationBefore(sourceCode, exportDeclaration, node, pattern)
      );
    }

    if (current.parent.type === "Program") {
      return false;
    }

    current = current.parent;
  }
}

export const requireSafetyCommentForTypeAssertionRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a nearby SAFETY comment for every TypeScript type assertion except const assertions.",
    },
    messages: {
      missingSafetyComment:
        "This type assertion has no `{{marker}}:` justification. State the checked invariant immediately before the assertion or its containing statement.",
    },
    schema: [
      {
        type: "object",
        properties: {
          markers: {
            type: "array",
            items: { type: "string", minLength: 1 },
            minItems: 1,
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ markers: ["SAFETY"] }],
  },
  createOnce(context) {
    const patterns = new Map<string, RegExp>();

    const checkAssertion = (node: TypeAssertionExpression) => {
      if (isConstAssertion(node)) {
        return;
      }

      const markers = configuredSafetyMarkers(context.options?.[0]);
      const patternKey = markers.join("\u0000");
      const pattern = patterns.get(patternKey) ?? markerPattern(markers);
      patterns.set(patternKey, pattern);

      if (hasSafetyComment(context.sourceCode, node, pattern)) {
        return;
      }

      context.report({
        node,
        messageId: "missingSafetyComment",
        data: { marker: markers[0] ?? DEFAULT_SAFETY_MARKERS[0] },
      });
    };

    return {
      TSAsExpression: checkAssertion,
      TSTypeAssertion: checkAssertion,
    };
  },
});
