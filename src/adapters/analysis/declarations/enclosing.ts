import type { Node } from 'typescript/ast';
import { SyntaxKind } from 'typescript/ast';
import { isCallExpression } from 'typescript/ast/is';

const functions = new Set([
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.Constructor,
  SyntaxKind.GetAccessor,
  SyntaxKind.SetAccessor,
]);

export const enclosingFunction = (node: Node): Node | undefined => {
  let callback: Node | undefined;
  for (let at = node.parent; at; at = at.parent) {
    if (!functions.has(at.kind)) continue;
    if (!isCallExpression(at.parent)) return at;
    callback = at;
  }
  return callback;
};
