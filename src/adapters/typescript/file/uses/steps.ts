import type { BindingElement, Expression, Node, ObjectBindingPattern } from 'typescript/ast';
import {
  isAsExpression,
  isAwaitExpression,
  isBindingElement,
  isCallExpression,
  isElementAccessExpression,
  isIdentifier,
  isNonNullExpression,
  isObjectBindingPattern,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isSatisfiesExpression,
  isVariableDeclaration,
} from 'typescript/ast/is';
import type { Symbol } from 'typescript/sync';
import { type Source, walk } from '../source/source.ts';

export interface Step {
  from: Node;
  member: string;
}

export interface Walk {
  end: Node;
  steps: Step[];
}

export const walksIn = (source: Source): Walk[] => {
  const origins = originsIn(source);
  const walks: Walk[] = [];
  walk(source.sourceFile, (end) => {
    if (endsRoute(end)) walks.push({ end, steps: stepsTo(end, { source, origins }) });
  });
  return walks;
};

type Origins = ReadonlyMap<Symbol | undefined, Expression | BindingElement>;

interface Trail {
  source: Source;
  origins: Origins;
  seen?: ReadonlySet<Node>;
}

const originsIn = (source: Source): Origins => {
  const origins = new Map<Symbol | undefined, Expression | BindingElement>();
  walk(source.sourceFile, (node) => {
    if (isVariableDeclaration(node) && node.initializer && isIdentifier(node.name))
      origins.set(source.symbolOf(node.name), node.initializer);
    if (isBindingElement(node) && node.name && isIdentifier(node.name)) origins.set(source.symbolOf(node.name), node);
  });
  origins.delete(undefined);
  return origins;
};

const stepsTo = (end: Node, { source, origins, seen = new Set() }: Trail): Step[] => {
  if (seen.has(end)) return [];
  const trail = { source, origins, seen: new Set([...seen, end]) };
  if (isBindingElement(end)) return stepsToElement(end, trail);
  if (isIdentifier(end)) {
    const origin = origins.get(source.symbolOf(end));
    return origin ? stepsTo(origin, trail) : [];
  }
  if (!isLink(end)) return [];
  const before = stepsTo(end.expression, trail);
  return isPropertyAccessExpression(end) ? [...before, { from: end.expression, member: end.name.text }] : before;
};

const stepsToElement = (element: BindingElement, trail: Trail): Step[] => {
  const pattern = element.parent;
  const key = element.propertyName ?? element.name;
  if (!isObjectBindingPattern(pattern) || element.dotDotDotToken || !key || !isIdentifier(key)) return [];
  return [...stepsTo(holderOf(pattern), trail), { from: pattern, member: key.text }];
};

const holderOf = ({ parent }: ObjectBindingPattern): Node =>
  isVariableDeclaration(parent) && parent.initializer ? parent.initializer : parent;

type Link = Expression & { expression: Expression };

const isTransparent = (node: Node): node is Link =>
  isParenthesizedExpression(node) ||
  isNonNullExpression(node) ||
  isAwaitExpression(node) ||
  isAsExpression(node) ||
  isSatisfiesExpression(node);

const isLink = (node: Node): node is Link =>
  isTransparent(node) || isPropertyAccessExpression(node) || isElementAccessExpression(node) || isCallExpression(node);

const endsRoute = (node: Node): node is Expression | BindingElement =>
  isBindingElement(node) || (isPropertyAccessExpression(node) && !leadsOn(node));

const leadsOn = (node: Node): boolean => {
  const { parent } = node;
  if (!isLink(parent) || parent.expression !== node) return false;
  return isPropertyAccessExpression(parent) || leadsOn(parent);
};
