import type { Expression, Node } from 'typescript/ast';
import { SyntaxKind } from 'typescript/ast';
import {
  isAwaitExpression,
  isBlock,
  isCallExpression,
  isExpressionStatement,
  isIdentifier,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isSpreadElement,
} from 'typescript/ast/is';

export const isPassedOn = (node: Node): boolean => {
  const { parent } = node;
  if (isShorthandPropertyAssignment(parent)) return true;
  if (isPropertyAssignment(parent)) return parent.initializer === node;
  return (
    isCallExpression(parent) && parent.expression === node && parent.arguments.every(isHeld) && isWholeBody(parent)
  );
};

const isHeld = (argument: Expression): boolean =>
  isIdentifier(argument) ||
  (isSpreadElement(argument) && isHeld(argument.expression)) ||
  (isPropertyAccessExpression(argument) && argument.expression.kind === SyntaxKind.ThisKeyword);

const isWholeBody = (call: Node): boolean => {
  const result = isAwaitExpression(call.parent) ? call.parent : call;
  const statement = isReturnStatement(result.parent) || isExpressionStatement(result.parent) ? result.parent : result;
  const { parent } = statement;
  const body = isBlock(parent) && parent.statements.length === 1 ? parent : statement;
  return isFunction(body.parent) && !isCallExpression(body.parent.parent);
};

const functions = new Set([
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.GetAccessor,
]);

const isFunction = (node: Node): boolean => functions.has(node.kind);
