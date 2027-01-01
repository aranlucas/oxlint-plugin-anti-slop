import type { TypeAssertionExpression } from "../shared/type-assertions.ts";
import { defineRule } from "@oxlint/plugins";

import {
  typeAliasEnvironment,
  type TypeAliasEnvironment,
} from "../shared/type-alias-resolution.ts";

import {
  classifyUnsafeDictionaryValue,
  classifyWideningTarget,
  isKnownEvidenceExpression,
  type WideningTarget,
} from "../shared/dictionary-types.ts";
import {
  containsUnknownType,
  functionParameterBindingName,
  functionParameterTypeAnnotation,
} from "../shared/function-parameters.ts";
import { resolveVariable } from "../shared/scope.ts";

import type { ESTree, SourceCode, Variable } from "@oxlint/plugins";

import {
  isFunctionExpression,
  enclosingFunction,
  type FunctionExpression,
} from "../shared/function-contracts.ts";
import { unwrapExpression } from "../shared/expressions.ts";

// Types and values can share a name. Only the value binding can supply evidence.
function valueDefinition(variable: Variable) {
  const definitions = variable.defs.filter(
    ({ node }) => node.type !== "TSTypeAliasDeclaration" && node.type !== "TSInterfaceDeclaration",
  );

  return definitions.length === 1 ? definitions[0] : undefined;
}

// A destructured binding holds part of its initializer, so the initializer is not its evidence.
function variableDeclarator(variable: Variable): ESTree.VariableDeclarator | null {
  const definition = valueDefinition(variable);

  return definition?.type === "Variable" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id.type === "Identifier"
    ? definition.node
    : null;
}

function isStableConstVariable(variable: Variable, declarator: ESTree.VariableDeclarator): boolean {
  return (
    declarator.parent.type === "VariableDeclaration" &&
    declarator.parent.kind === "const" &&
    variable.references.every((reference) => reference.init || !reference.isWrite())
  );
}

function hasKnownEvidence(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  visitedVariables = new Set<Variable>(),
): boolean {
  if (isKnownEvidenceExpression(expression)) {
    return true;
  }

  const unwrapped = unwrapExpression(expression);

  if (unwrapped.type !== "Identifier") {
    return false;
  }

  const variable = resolveVariable(sourceCode, unwrapped);

  if (variable === null || visitedVariables.has(variable)) {
    return false;
  }

  const declarator = variableDeclarator(variable);

  if (
    declarator?.init === null ||
    declarator?.init === undefined ||
    !isStableConstVariable(variable, declarator)
  ) {
    return false;
  }

  visitedVariables.add(variable);

  return hasKnownEvidence(sourceCode, declarator.init, visitedVariables);
}

function localFunctionForCall(
  sourceCode: SourceCode,
  callee: ESTree.Expression,
): FunctionExpression | null {
  const unwrapped = unwrapExpression(callee);

  if (isFunctionExpression(unwrapped)) {
    return unwrapped;
  }

  if (unwrapped.type !== "Identifier") {
    return null;
  }

  const variable = resolveVariable(sourceCode, unwrapped);

  const definition = variable === null ? undefined : valueDefinition(variable);

  if (definition === undefined) {
    return null;
  }

  if (definition.type === "FunctionName" && isFunctionExpression(definition.node)) {
    return definition.node;
  }

  if (definition.type !== "Variable" || definition.node.type !== "VariableDeclarator") {
    return null;
  }

  const initializer = definition.node.init;

  if (initializer === null) {
    return null;
  }

  const unwrappedInitializer = unwrapExpression(initializer);

  return isFunctionExpression(unwrappedInitializer) ? unwrappedInitializer : null;
}

function variableTypeAnnotation(
  sourceCode: SourceCode,
  variable: Variable,
): ESTree.TSTypeAnnotation | null {
  const definition = valueDefinition(variable);

  if (definition === undefined) {
    return null;
  }

  if (
    definition.type === "Variable" &&
    definition.node.type === "VariableDeclarator" &&
    definition.node.id.type === "Identifier"
  ) {
    return definition.node.id.typeAnnotation ?? null;
  }

  if (definition.type !== "Parameter" || !isFunctionExpression(definition.node)) {
    return null;
  }

  const parameter = definition.node.params.find(
    (candidate) => functionParameterBindingName(candidate, sourceCode) === variable.name,
  );

  return parameter === undefined ? null : (functionParameterTypeAnnotation(parameter) ?? null);
}

function hasInformativeType(type: ESTree.TSType, environment: TypeAliasEnvironment): boolean {
  return classifyUnsafeDictionaryValue(type, environment) === null;
}

function hasKnownCallArgumentEvidence(
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  environment: TypeAliasEnvironment,
  visitedVariables = new Set<Variable>(),
): boolean {
  if (expression.type === "ParenthesizedExpression" || expression.type === "TSNonNullExpression") {
    return hasKnownCallArgumentEvidence(
      sourceCode,
      expression.expression,
      environment,
      visitedVariables,
    );
  }

  if (expression.type === "TSAsExpression" || expression.type === "TSTypeAssertion") {
    return hasInformativeType(expression.typeAnnotation, environment);
  }

  if (expression.type === "TSSatisfiesExpression") {
    return hasKnownCallArgumentEvidence(
      sourceCode,
      expression.expression,
      environment,
      visitedVariables,
    );
  }

  if (expression.type === "CallExpression") {
    const owner = localFunctionForCall(sourceCode, expression.callee);
    const returnType = owner?.returnType?.typeAnnotation;

    return returnType !== undefined && hasInformativeType(returnType, environment);
  }

  if (expression.type !== "Identifier") {
    return isKnownEvidenceExpression(expression);
  }

  const variable = resolveVariable(sourceCode, expression);

  if (variable === null || visitedVariables.has(variable)) {
    return false;
  }

  const annotation = variableTypeAnnotation(sourceCode, variable);

  if (annotation !== null) {
    return hasInformativeType(annotation.typeAnnotation, environment);
  }

  const declarator = variableDeclarator(variable);

  if (
    declarator?.init === null ||
    declarator?.init === undefined ||
    !isStableConstVariable(variable, declarator)
  ) {
    return false;
  }

  visitedVariables.add(variable);

  return hasKnownCallArgumentEvidence(sourceCode, declarator.init, environment, visitedVariables);
}

function typePredicateSubjectIndex(
  sourceCode: SourceCode,
  owner: FunctionExpression,
): number | null {
  const predicate = owner.returnType?.typeAnnotation;

  if (predicate?.type !== "TSTypePredicate" || predicate.parameterName.type !== "Identifier") {
    return null;
  }

  const predicateParameterName = predicate.parameterName.name;

  const index = owner.params.findIndex(
    (parameter) => functionParameterBindingName(parameter, sourceCode) === predicateParameterName,
  );

  return index === -1 ? null : index;
}

function sourceKeyName(sourceCode: SourceCode, key: ESTree.PropertyKey): string {
  if (key.type === "Identifier" || key.type === "PrivateIdentifier") {
    return key.name;
  }

  if (key.type === "Literal") {
    return String(key.value);
  }

  return sourceCode.getText(key);
}

function functionName(sourceCode: SourceCode, owner: FunctionExpression | null): string {
  if (owner === null) {
    return "anonymous function";
  }

  if (owner.id !== null) {
    return owner.id.name;
  }

  const parent = owner.parent;

  if (parent.type === "VariableDeclarator" && parent.id.type === "Identifier") {
    return parent.id.name;
  }

  if (parent.type === "MethodDefinition") {
    return sourceKeyName(sourceCode, parent.key);
  }

  return "anonymous function";
}

function isEmptyObjectExpression(expression: ESTree.Expression): boolean {
  const unwrapped = unwrapExpression(expression);

  return unwrapped.type === "ObjectExpression" && unwrapped.properties.length === 0;
}

function isDictionaryAccumulatorTarget(destination: WideningTarget): boolean {
  return destination === "open dictionary" || destination === "generic container";
}

function hasParentAssertion(node: ESTree.Node): boolean {
  return node.parent?.type === "TSAsExpression" || node.parent?.type === "TSTypeAssertion";
}

export const noKnownValueWideningRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow syntactically established values from flowing into explicitly broad or anonymous target types that discard useful evidence.",
    },
    messages: {
      widening:
        "The explicit {{target}} type on {{subject}} discards known type evidence. Keep inference, validate with `satisfies`, or use a named owner contract.",
    },
  },
  createOnce(context) {
    const reportFlow = (
      expression: ESTree.Expression,
      destination: WideningTarget | null,
      subject: string,
    ) => {
      if (destination === null) {
        return;
      }

      if (isDictionaryAccumulatorTarget(destination) && isEmptyObjectExpression(expression)) {
        return;
      }

      if (!hasKnownEvidence(context.sourceCode, expression)) {
        return;
      }

      context.report({
        node: expression,
        messageId: "widening",
        data: { subject, target: destination },
      });
    };

    const targetFromAnnotation = (annotation: ESTree.TSTypeAnnotation | null | undefined) =>
      annotation === null || annotation === undefined
        ? null
        : classifyWideningTarget(
            annotation.typeAnnotation,
            typeAliasEnvironment(context.sourceCode),
          );

    const checkProperty = (node: ESTree.PropertyDefinition | ESTree.AccessorProperty) => {
      if (node.value === null) {
        return;
      }

      reportFlow(
        node.value,
        targetFromAnnotation(node.typeAnnotation),
        `property \`${sourceKeyName(context.sourceCode, node.key)}\``,
      );
    };

    const checkAssertion = (node: TypeAssertionExpression) => {
      if (!hasParentAssertion(node)) {
        reportFlow(
          node.expression,
          classifyWideningTarget(node.typeAnnotation, typeAliasEnvironment(context.sourceCode)),
          "assertion",
        );
      }
    };

    return {
      VariableDeclarator(node) {
        if (node.init === null || node.id.type !== "Identifier") {
          return;
        }

        reportFlow(
          node.init,
          targetFromAnnotation(node.id.typeAnnotation),
          `binding \`${node.id.name}\``,
        );
      },
      PropertyDefinition: checkProperty,
      AccessorProperty: checkProperty,
      AssignmentExpression(node) {
        if (node.operator !== "=" || node.left.type !== "Identifier") {
          return;
        }

        const variable = resolveVariable(context.sourceCode, node.left);

        if (variable === null) {
          return;
        }

        const declarator = variableDeclarator(variable);

        if (declarator?.id.type !== "Identifier") {
          return;
        }

        reportFlow(
          node.right,
          targetFromAnnotation(declarator.id.typeAnnotation),
          `binding \`${declarator.id.name}\``,
        );
      },
      CallExpression(node) {
        const owner = localFunctionForCall(context.sourceCode, node.callee);

        if (owner === null) {
          return;
        }

        const parameterIndex = typePredicateSubjectIndex(context.sourceCode, owner);

        if (parameterIndex === null) {
          return;
        }

        const parameter = owner.params[parameterIndex];
        const argument = node.arguments[parameterIndex];

        if (
          parameter === undefined ||
          argument === undefined ||
          argument.type === "SpreadElement"
        ) {
          return;
        }

        const parameterAnnotation = functionParameterTypeAnnotation(parameter);

        if (
          parameterAnnotation === null ||
          parameterAnnotation === undefined ||
          !containsUnknownType(parameterAnnotation.typeAnnotation)
        ) {
          return;
        }

        if (
          !hasKnownCallArgumentEvidence(
            context.sourceCode,
            argument,
            typeAliasEnvironment(context.sourceCode),
          )
        ) {
          return;
        }

        context.report({
          node: argument,
          messageId: "widening",
          data: {
            subject: `argument for parameter \`${functionParameterBindingName(parameter, context.sourceCode)}\` of \`${functionName(context.sourceCode, owner)}\``,
            target: "unknown",
          },
        });
      },
      ReturnStatement(node) {
        if (node.argument === null) {
          return;
        }

        const owner = enclosingFunction(node);
        reportFlow(
          node.argument,
          targetFromAnnotation(owner?.returnType),
          `return value of \`${functionName(context.sourceCode, owner)}\``,
        );
      },
      ArrowFunctionExpression(node) {
        if (node.body.type === "BlockStatement") {
          return;
        }

        reportFlow(
          node.body,
          targetFromAnnotation(node.returnType),
          `return value of \`${functionName(context.sourceCode, node)}\``,
        );
      },
      TSAsExpression: checkAssertion,
      TSTypeAssertion: checkAssertion,
    };
  },
});
