import type { ClassElement, ClassLikeDeclaration, MethodDeclaration, PropertyDeclaration } from 'typescript/ast';
import {
  isArrowFunction,
  isFunctionExpression,
  isIdentifier,
  isMethodDeclaration,
  isPropertyDeclaration,
} from 'typescript/ast/is';
import { getCombinedModifierFlags } from 'typescript/ast/utils';
import { ModifierFlags, type Type } from 'typescript/sync';
import type { Method } from '../../../../domain/facts/facts.ts';
import type { Resolver, Source } from '../source/source.ts';

export const publicMethods = (node: ClassLikeDeclaration, source: Source, resolver: Resolver): Method[] => {
  const supertypes = (node.heritageClauses ?? []).flatMap((clause) =>
    [...clause.types].flatMap((type) => resolver.checker.getTypeAtLocation(type) ?? []),
  );
  return node.members.flatMap((element): Method[] => {
    if (!isMethod(element) || !isIdentifier(element.name) || isHidden(element)) return [];
    const name = element.name.text;
    const declaredBy = declarerOf(name, supertypes, resolver);
    return [{ name, line: source.line(element), ...(declaredBy ? { declaredBy } : {}) }];
  });
};

const isMethod = (element: ClassElement): element is MethodDeclaration | PropertyDeclaration =>
  isMethodDeclaration(element)
    ? element.body !== undefined
    : isPropertyDeclaration(element) &&
      element.initializer !== undefined &&
      (isArrowFunction(element.initializer) || isFunctionExpression(element.initializer));

const isHidden = (element: MethodDeclaration | PropertyDeclaration): boolean =>
  (getCombinedModifierFlags(element) & (ModifierFlags.Private | ModifierFlags.Protected)) !== 0;

const declarerOf = (
  name: string,
  supertypes: readonly Type[],
  { checker, relative }: Resolver,
): Method['declaredBy'] => {
  const declarations = supertypes.flatMap((type) => checker.getPropertyOfType(type, name)?.declarations ?? []);
  if (declarations.length === 0) return undefined;
  return declarations.every(({ path }) => relative(path)) ? 'project' : 'library';
};
