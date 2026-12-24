import type { Node } from 'typescript/ast';
import { isClassLikeDeclaration, isFunctionDeclaration, isFunctionExpression } from 'typescript/ast/is';
import { walk } from '../source/source.ts';

export const walkOwnScope = (body: Node, visit: (node: Node) => void): void => {
  walk(body, (node) => {
    if (node !== body && rebindsThis(node)) return false;
    visit(node);
  });
};

const rebindsThis = (node: Node): boolean =>
  isFunctionDeclaration(node) || isFunctionExpression(node) || isClassLikeDeclaration(node);
