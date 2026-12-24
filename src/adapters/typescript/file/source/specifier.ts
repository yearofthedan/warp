import type { Node, StringLiteralLikeNode } from 'typescript/ast';
import {
  isExportDeclaration,
  isExternalModuleReference,
  isImportDeclaration,
  isImportEqualsDeclaration,
  isStringLiteralLikeNode,
} from 'typescript/ast/is';

export const isBare = (specifier: string): boolean => !specifier.startsWith('.') && !specifier.startsWith('/');

export const statementSpecifier = (node: Node): StringLiteralLikeNode | undefined => {
  const specifier =
    isImportDeclaration(node) || isExportDeclaration(node)
      ? node.moduleSpecifier
      : isImportEqualsDeclaration(node) && isExternalModuleReference(node.moduleReference)
        ? node.moduleReference.expression
        : undefined;
  return specifier && isStringLiteralLikeNode(specifier) ? specifier : undefined;
};
