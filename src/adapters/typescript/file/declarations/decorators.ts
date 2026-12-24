import type { Expression, MethodDeclaration, Node, PropertyDeclaration } from 'typescript/ast';
import {
  isCallExpression,
  isDecorator,
  isExportSpecifier,
  isIdentifier,
  isImportSpecifier,
  isNamespaceImport,
  isPropertyAccessExpression,
} from 'typescript/ast/is';
import { type Symbol, SymbolFlags } from 'typescript/sync';
import type { Decorator } from '../../../../domain/facts/facts.ts';
import type { Resolver, Source } from '../source/source.ts';
import { isBare, statementSpecifier } from '../source/specifier.ts';

const wholePackage = '*';

export const decoratorsOf = (
  element: MethodDeclaration | PropertyDeclaration,
  source: Source,
  resolver: Resolver,
): Decorator[] =>
  (element.modifiers ?? []).flatMap((modifier) =>
    isDecorator(modifier) ? (originOf(modifier.expression, source, resolver) ?? []) : [],
  );

const originOf = (expression: Expression, source: Source, resolver: Resolver): Decorator | undefined => {
  if (isCallExpression(expression)) return originOf(expression.expression, source, resolver);
  if (isIdentifier(expression)) return traced(source.symbolOf(expression), resolver);
  if (!isPropertyAccessExpression(expression) || !isIdentifier(expression.name)) return undefined;
  const holder = originOf(expression.expression, source, resolver);
  return holder && 'specifier' in holder
    ? holder.name === wholePackage
      ? { ...holder, name: expression.name.text }
      : undefined
    : traced(source.symbolOf(expression.name), resolver);
};

const traced = (symbol: Symbol | undefined, resolver: Resolver): Decorator | undefined => {
  if (!symbol) return undefined;
  const [declaration] = symbol.declarations;
  if ((symbol.flags & SymbolFlags.Alias) === 0) {
    const file = declaration && resolver.relative(declaration.path);
    return file ? { file, name: symbol.name } : undefined;
  }
  const node = declaration && resolver.syntaxOf(declaration);
  return (
    (node && packageExport(node, resolver)) ?? traced(resolver.checker.getImmediateAliasedSymbol(symbol), resolver)
  );
};

const packageExport = (node: Node, { program, relative }: Resolver): Decorator | undefined => {
  let statement: Node | undefined = node;
  while (statement && !statementSpecifier(statement)) statement = statement.parent;
  const specifier = statement && statementSpecifier(statement);
  if (!specifier || !isBare(specifier.text)) return undefined;
  const target = program.getResolvedModuleFromModuleSpecifier(specifier, specifier.getSourceFile().fileName);
  if (target && relative(target.resolvedFileName)) return undefined;
  return { specifier: specifier.text, name: importedName(node) };
};

const importedName = (node: Node): string => {
  if (isImportSpecifier(node) || isExportSpecifier(node)) return (node.propertyName ?? node.name).text;
  return isNamespaceImport(node) ? wholePackage : 'default';
};
