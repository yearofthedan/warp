import type { ClassElement, ClassLikeDeclaration, MethodDeclaration, PropertyDeclaration } from 'typescript/ast';
import {
  isArrowFunction,
  isFunctionExpression,
  isIdentifier,
  isMethodDeclaration,
  isPropertyDeclaration,
} from 'typescript/ast/is';
import { getCombinedModifierFlags } from 'typescript/ast/utils';
import { ModifierFlags, SymbolFlags, type Type } from 'typescript/sync';
import type { Method } from '../../../../domain/facts/facts.ts';
import type { Resolver, Source } from '../source/source.ts';
import { decoratorsOf } from './decorators.ts';
import { extendedTypes } from './extendedTypes.ts';

export const publicMethods = (node: ClassLikeDeclaration, source: Source, resolver: Resolver): Method[] => {
  const heritage = (node.heritageClauses ?? []).flatMap((clause) => [...clause.types]);
  const instanceTypes = heritage.flatMap((at) => resolver.checker.getTypeAtLocation(at) ?? []);
  const staticTypes = extendedTypes(node, resolver.checker).static;
  return node.members.flatMap((element): Method[] => {
    if (!isMethod(element) || !isIdentifier(element.name) || isHidden(element)) return [];
    const name = element.name.text;
    const isStatic = (getCombinedModifierFlags(element) & ModifierFlags.Static) !== 0;
    const decorators = decoratorsOf(element, source, resolver);
    return [
      {
        name,
        line: source.line(element),
        ...inherited(name, isStatic ? staticTypes : instanceTypes, resolver),
        ...(decorators.length > 0 ? { decorators } : {}),
      },
    ];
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

const inherited = (
  name: string,
  supertypes: readonly Type[],
  { checker, relative }: Resolver,
): Pick<Method, 'declaredBy' | 'overrides'> => {
  const symbols = supertypes.flatMap((type) => checker.getPropertyOfType(type, name) ?? []);
  const declarations = symbols.flatMap((symbol) => [...symbol.declarations]);
  if (declarations.length === 0) return {};
  if (!declarations.every(({ path }) => relative(path))) return { declaredBy: 'library' };
  const overridden = symbols.find((symbol) => ((symbol.getParent()?.flags ?? 0) & SymbolFlags.Class) !== 0);
  const file = overridden && relative(overridden.declarations[0]!.path);
  return {
    declaredBy: 'project',
    ...(file ? { overrides: { file, name: overridden.getParent()!.name, member: name } } : {}),
  };
};
