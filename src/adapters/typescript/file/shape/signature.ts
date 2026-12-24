import type { ClassLikeDeclaration, ConstructorDeclaration, FunctionLikeDeclaration, Node } from 'typescript/ast';
import {
  isCallExpression,
  isClassLikeDeclaration,
  isConstructorDeclaration,
  isFunctionDeclaration,
  isFunctionLikeDeclaration,
  isIdentifier,
  isParenthesizedExpression,
  isPropertyDeclaration,
  isSetAccessorDeclaration,
  isVariableDeclaration,
} from 'typescript/ast/is';
import { assignedNames } from '../source/assigned.ts';
import { type Described, describeType, type Scope } from './describe.ts';

export const signatureReader = (scope: Scope) => {
  const { sourceFile } = scope;
  return (part: Node): Described => {
    const names: string[] = [];
    const texts: string[] = [];
    let at = part.getStart(sourceFile);
    const visit = (node: Node): void => {
      if (isIdentifier(node)) names.push(node.text);
      const body = isFunctionLikeDeclaration(node) ? node.body : undefined;
      const result = body && bodyResult(node as FunctionLikeDeclaration, scope);
      node.forEachChild((child) => {
        if (child !== body || !result) return visit(child);
        texts.push(sourceFile.text.slice(at, child.getStart(sourceFile)), result.text);
        names.push(...result.names);
        at = child.end;
      });
    };
    visit(part);
    return { text: [...texts, sourceFile.text.slice(at, part.end)].join(''), names };
  };
};

const nothing: Described = { text: '', names: [] };

const bodyResult = (node: FunctionLikeDeclaration, scope: Scope): Described | undefined => {
  const assigned = assignedNames(node);
  if (isCalledInPlace(node) || (assigned.length > 0 && !isTopLevel(node))) return undefined;
  const result = returned(node, scope);
  return result && { ...result, text: [result.text, ...assigned].join(' = ') };
};

const returned = (node: FunctionLikeDeclaration, scope: Scope): Described | undefined => {
  if (isConstructorDeclaration(node)) return typesFields(node) ? undefined : nothing;
  if (isSetAccessorDeclaration(node) || node.type) return nothing;
  const signature = scope.checker.getSignatureFromDeclaration(node);
  if (!signature || scope.checker.getTypePredicateOfSignature(signature)) return undefined;
  return describeType(signature.getReturnType(), { ...scope, from: node, literals: isNamedByItsParent(node) });
};

const isTopLevel = (node: Node): boolean => {
  for (let at = node.parent; at; at = at.parent) if (isFunctionLikeDeclaration(at)) return false;
  return true;
};

const isCalledInPlace = (node: Node): boolean =>
  isParenthesizedExpression(node.parent)
    ? isCalledInPlace(node.parent)
    : isCallExpression(node.parent) && node.parent.expression === node;

const typesFields = (node: ConstructorDeclaration): boolean =>
  (node.parent as ClassLikeDeclaration).members.some(
    (member) => isPropertyDeclaration(member) && !member.type && !member.initializer,
  );

const isNamedByItsParent = (node: FunctionLikeDeclaration): boolean =>
  isFunctionDeclaration(node) ||
  isVariableDeclaration(node.parent) ||
  isPropertyDeclaration(node.parent) ||
  isClassLikeDeclaration(node.parent);
