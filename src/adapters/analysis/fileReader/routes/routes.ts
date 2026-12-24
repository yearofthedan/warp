import type { Node } from 'typescript/ast';
import type { Type } from 'typescript/sync';
import type { Declared, Route } from '../../../../domain/facts/facts.ts';
import { type Resolver, type Source } from '../source/source.ts';
import { walksIn } from './steps.ts';
import { typeNames } from './typeNames.ts';

export const fileRoutes = (source: Source, resolver: Resolver): Route[] => {
  const walks = walksIn(source).filter(({ steps }) => steps.length > 1);
  if (walks.length === 0) return [];
  const typeOf = typesOf(resolver, new Set(walks.flatMap(({ steps }) => steps.map((step) => step.from))));
  const typeName = typeNames(source, resolver);
  return walks.flatMap(({ end, steps }) => {
    const members = steps.flatMap(({ from, member }): Declared[] => {
      const type = typeName(typeOf.get(from)!);
      return type ? [{ ...type, member }] : [];
    });
    return members.length > 1 ? [{ line: source.line(end), members }] : [];
  });
};

const typesOf = ({ checker }: Resolver, nodes: ReadonlySet<Node>): Map<Node, Type> => {
  const asked = [...nodes];
  const types = checker.getTypeAtLocation(asked);
  return new Map(asked.map((node, at) => [node, types[at]!]));
};
