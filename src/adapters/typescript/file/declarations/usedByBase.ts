import type {
  AccessorDeclaration,
  ClassLikeDeclaration,
  MethodDeclaration,
  Node,
  PropertyAccessExpression,
  PropertyDeclaration,
} from 'typescript/ast';
import {
  isGetAccessorDeclaration,
  isMethodDeclaration,
  isPrivateIdentifier,
  isPropertyAccessExpression,
  isPropertyDeclaration,
  isSetAccessorDeclaration,
  isThisExpression,
} from 'typescript/ast/is';
import { getCombinedModifierFlags } from 'typescript/ast/utils';
import { ModifierFlags, type Type } from 'typescript/sync';
import type { Resolver } from '../source/source.ts';
import { extendedTypes } from './extendedTypes.ts';
import { walkOwnScope } from './ownScope.ts';

type NamedElement = MethodDeclaration | PropertyDeclaration | AccessorDeclaration;

interface UsedTogether {
  isStatic: boolean;
  names: string[];
}

export const usedByBase = (node: ClassLikeDeclaration, resolver: Resolver): UsedTogether[] => {
  const extended = extendedTypes(node, resolver.checker);
  return [false, true].flatMap((isStatic) => {
    const own = new Set(
      node.members
        .filter(isNamedElement)
        .filter((element) => isStaticElement(element) === isStatic)
        .map(nameOf),
    );
    const inherited = inheritedElements(isStatic ? extended.static : extended.instance, own, resolver);
    return [...inherited.values()].map((elements) => ({ isStatic, names: [...reached(elements, inherited)] }));
  });
};

const isStaticElement = (element: NamedElement): boolean =>
  (getCombinedModifierFlags(element) & ModifierFlags.Static) !== 0;

const nameOf = (element: NamedElement): string => element.name.getText();

const inheritedElements = (
  types: readonly Type[],
  own: ReadonlySet<string>,
  { checker, relative, syntaxOf }: Resolver,
): Map<string, NamedElement[]> =>
  new Map(
    types
      .flatMap((type) => [...checker.getPropertiesOfType(type)])
      .filter(({ name }) => !own.has(name))
      .map(({ name, declarations }) => [
        name,
        declarations
          .filter(({ path }) => relative(path))
          .flatMap((declaration) => syntaxOf(declaration) ?? [])
          .filter(isNamedElement),
      ]),
  );

const isNamedElement = (node: Node): node is NamedElement =>
  isMethodDeclaration(node) ||
  isPropertyDeclaration(node) ||
  isGetAccessorDeclaration(node) ||
  isSetAccessorDeclaration(node);

const reached = (elements: NamedElement[], inherited: ReadonlyMap<string, NamedElement[]>): Set<string> => {
  const names = new Set<string>();
  const visited = new Set(elements);
  for (const element of visited) {
    for (const name of namesOnThis(element)) {
      const next = isPrivateIdentifier(name) ? siblings(element, name.text) : inherited.get(name.text);
      if (next) next.forEach((target) => visited.add(target));
      else names.add(name.text);
    }
  }
  return names;
};

const namesOnThis = (element: NamedElement): PropertyAccessExpression['name'][] => {
  const names: PropertyAccessExpression['name'][] = [];
  const body = isPropertyDeclaration(element) ? element.initializer : element.body;
  if (!body) return names;
  walkOwnScope(body, (node) => {
    if (isPropertyAccessExpression(node) && isThisExpression(node.expression)) names.push(node.name);
  });
  return names;
};

const siblings = (element: NamedElement, name: string): NamedElement[] =>
  (element.parent as ClassLikeDeclaration).members.filter(isNamedElement).filter((other) => nameOf(other) === name);
