import type { Node } from 'typescript/ast';
import { isBindingElement, isIdentifier, isPropertyAccessExpression, isStringLiteralLikeNode } from 'typescript/ast/is';
import type { Mention } from '../../../../domain/facts/facts.ts';
import { type Source, walk } from '../source/source.ts';

const identifier = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

export const fileMentions = (source: Source): Mention[] => {
  const mentions = new Map<string, Mention>();
  walk(source.sourceFile, (node) => {
    const name = mentioned(node);
    if (name === undefined || !identifier.test(name)) return;
    const line = source.line(node);
    mentions.set(`${line} ${name}`, { name, line });
  });
  return [...mentions.values()];
};

const mentioned = (node: Node): string | undefined => {
  if (isPropertyAccessExpression(node)) return node.name.text;
  if (isStringLiteralLikeNode(node)) return node.text;
  if (!isBindingElement(node)) return undefined;
  const name = node.propertyName ?? node.name;
  return name && isIdentifier(name) ? name.text : undefined;
};
