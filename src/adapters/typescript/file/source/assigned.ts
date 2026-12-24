import { type Node, SyntaxKind } from 'typescript/ast';
import {
  isBinaryExpression,
  isBindingElement,
  isElementAccessExpression,
  isForInStatement,
  isForOfStatement,
  isIdentifier,
  isParameterDeclaration,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isVariableDeclaration,
  isVariableDeclarationList,
} from 'typescript/ast/is';
import { walk } from './source.ts';

export const assignedNames = (node: Node): string[] => {
  const bound = new Set<string>();
  const assigned = new Set<string>();
  walk(node, (inner) => {
    if (isVariableDeclaration(inner) || isParameterDeclaration(inner))
      for (const name of boundNames(inner.name)) bound.add(name);
    for (const target of assignmentTargets(inner))
      walk(target, (part) => {
        if (isIdentifier(part)) assigned.add(part.text);
        return !isPropertyAccessExpression(part) && !isElementAccessExpression(part);
      });
  });
  return [...assigned].filter((name) => !bound.has(name)).sort();
};

const assignmentTargets = (node: Node): Node[] => {
  if (isBinaryExpression(node)) return isAssignment(node.operatorToken.kind) ? [node.left] : [];
  if (isPrefixUnaryExpression(node) || isPostfixUnaryExpression(node))
    return node.operator === SyntaxKind.PlusPlusToken || node.operator === SyntaxKind.MinusMinusToken
      ? [node.operand]
      : [];
  if (isForInStatement(node) || isForOfStatement(node))
    return isVariableDeclarationList(node.initializer) ? [] : [node.initializer];
  return [];
};

const isAssignment = (kind: SyntaxKind): boolean =>
  kind >= SyntaxKind.FirstAssignment && kind <= SyntaxKind.LastAssignment;

export const boundNames = (name: Node | undefined): string[] => {
  if (!name) return [];
  if (isIdentifier(name)) return [name.text];
  const names: string[] = [];
  name.forEachChild((element) => {
    if (isBindingElement(element)) names.push(...boundNames(element.name));
  });
  return names;
};
