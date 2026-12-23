import { SyntaxKind } from 'typescript/ast';
import type { Expression, Identifier, Node, ObjectBindingPattern } from 'typescript/ast';
import {
  isBinaryExpression,
  isElementAccessExpression,
  isIdentifier,
  isNonNullExpression,
  isObjectBindingPattern,
  isParenthesizedExpression,
  isPropertyAccessExpression,
} from 'typescript/ast/is';
import { type Symbol, SymbolFlags } from 'typescript/sync';
import type { Declared, Join } from '../../../../domain/facts/facts.ts';
import { type Resolver, type Source, walk } from '../source/source.ts';
import { declaredIn, type DeclaredIn } from './chains.ts';

const equalities = new Set([
  SyntaxKind.EqualsEqualsEqualsToken,
  SyntaxKind.ExclamationEqualsEqualsToken,
  SyntaxKind.EqualsEqualsToken,
  SyntaxKind.ExclamationEqualsToken,
]);

interface Sides {
  kind: Join['kind'];
  left: Expression;
  right: Expression;
}

export const fileJoins = (source: Source, resolver: Resolver): Join[] => {
  const field = fieldOf(source, resolver, declaredIn(source, resolver));
  const joins: Join[] = [];
  walk(source.sourceFile, (node) => {
    const found = sidesOf(node);
    const left = found && field(found.left);
    const right = left && field(found.right);
    if (found && left && right) joins.push({ line: source.line(node), kind: found.kind, left, right });
    return undefined;
  });
  return joins;
};

const sidesOf = (node: Node): Sides | undefined => {
  if (isBinaryExpression(node) && equalities.has(node.operatorToken.kind))
    return { kind: 'compare', left: node.left, right: node.right };
  if (isElementAccessExpression(node)) return { kind: 'key', left: node.expression, right: node.argumentExpression };
  return undefined;
};

const unwrap = (expression: Expression): Expression =>
  isParenthesizedExpression(expression) || isNonNullExpression(expression) ? unwrap(expression.expression) : expression;

type Field = (symbol: Symbol | undefined, root?: Declared) => Declared | undefined;

const fieldOf = (source: Source, resolver: Resolver, declared: DeclaredIn) => {
  const destructured = destructuredFields(source, resolver);
  const field = fieldResolver(declared);
  return (side: Expression): Declared | undefined => {
    const expression = unwrap(side);
    if (isPropertyAccessExpression(expression) && isIdentifier(expression.name)) {
      const base = unwrap(expression.expression);
      return field(source.symbolOf(expression.name), isIdentifier(base) ? declared.root(base) : undefined);
    }
    const property = isIdentifier(expression) ? destructured.get(source.symbolOf(expression)) : undefined;
    return property && field(property());
  };
};

const fieldResolver = (declared: DeclaredIn): Field => {
  const unions = new Map<Symbol, string | undefined>();
  const unionNamed = (symbol: Symbol): string | undefined => {
    if (!unions.has(symbol)) unions.set(symbol, unionOf(symbol));
    return unions.get(symbol);
  };
  return (symbol, root) => {
    const found = declared.member(symbol, root);
    if (!found || found.member !== undefined) return found;
    const name = symbol && isUnionProperty(symbol) ? unionNamed(symbol) : undefined;
    return name ? { file: found.file, name, member: symbol!.name } : undefined;
  };
};

const isUnionProperty = (symbol: Symbol): boolean => !symbol.getParent() && (symbol.flags & SymbolFlags.Property) !== 0;

const unionOf = (symbol: Symbol): string | undefined => {
  const names = symbol.declarations.flatMap((declaration) => {
    const holder = declaration.resolve()?.parent as { name?: Node } | undefined;
    return holder?.name && isIdentifier(holder.name) ? [holder.name.text] : [];
  });
  return names.length > 0 ? [...new Set(names)].sort().join(' | ') : undefined;
};

type Lazy = () => Symbol | undefined;

const destructuredFields = (source: Source, resolver: Resolver): Map<Symbol | undefined, Lazy> => {
  const fields = new Map<Symbol | undefined, Lazy>();
  walk(source.sourceFile, (node) => {
    if (isObjectBindingPattern(node))
      for (const element of node.elements) {
        const key = element.propertyName ?? element.name;
        if (element.dotDotDotToken || !element.name || !isIdentifier(element.name) || !key || !isIdentifier(key))
          continue;
        fields.set(source.symbolOf(element.name), () => propertyOf(resolver, node, key));
      }
    return undefined;
  });
  fields.delete(undefined);
  return fields;
};

const propertyOf = ({ checker }: Resolver, pattern: ObjectBindingPattern, key: Identifier): Symbol | undefined =>
  checker.getPropertyOfType(checker.getTypeAtLocation(pattern), key.text);
