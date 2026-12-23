import { SyntaxKind } from 'typescript/ast';
import { isIntersectionType, isUnionType, type Symbol, SymbolFlags, type Type } from 'typescript/sync';
import type { Declared } from '../../../../domain/facts/facts.ts';
import type { Resolver, Source } from '../source/source.ts';

type NamedType = Pick<Declared, 'file' | 'name'>;

export const typeNames = (source: Source, resolver: Resolver) => {
  const names = new Map<number, NamedType | undefined>();
  const named = (type: Type): NamedType | undefined => {
    const present = type.getNonNullableType();
    const symbol = present.getAliasSymbol() ?? present.getSymbol();
    if (symbol) return declaredElsewhere(symbol, source, resolver);
    if (!isUnionType(present) && !isIntersectionType(present)) return undefined;
    return present
      .getTypes()
      .map((part) => named(part))
      .find(Boolean);
  };
  return (type: Type): NamedType | undefined => {
    if (!names.has(type.id)) names.set(type.id, named(type));
    return names.get(type.id);
  };
};

const declaredElsewhere = (symbol: Symbol, source: Source, { relative }: Resolver): NamedType | undefined => {
  if (symbol.name.startsWith('__') || symbol.flags & SymbolFlags.TypeParameter) return undefined;
  const declaration = symbol.declarations.find(({ path }) => relative(path));
  const file = declaration && relative(declaration.path);
  return !file || file === source.file || declaration.kind === SyntaxKind.SourceFile
    ? undefined
    : { file, name: symbol.name };
};
