import { SyntaxKind } from 'typescript/ast';
import type { ClassLikeDeclaration, Node } from 'typescript/ast';
import { isExpressionWithTypeArguments } from 'typescript/ast/is';
import type { Checker, Type } from 'typescript/sync';

interface ExtendedTypes {
  instance: Type[];
  static: Type[];
}

export const extendedTypes = (node: ClassLikeDeclaration, checker: Checker): ExtendedTypes => {
  const extended = (node.heritageClauses ?? [])
    .filter(({ token }) => token === SyntaxKind.ExtendsKeyword)
    .flatMap(({ types }) => [...types]);
  const typesOf = (nodes: readonly Node[]) => nodes.flatMap((at) => checker.getTypeAtLocation(at) ?? []);
  return {
    instance: typesOf(extended),
    static: typesOf(extended.flatMap((type) => (isExpressionWithTypeArguments(type) ? type.expression : []))),
  };
};
