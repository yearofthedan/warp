import { type Identifier, type ImportDeclaration, type Node, type Statement, SyntaxKind } from 'typescript/ast';
import {
  isClassDeclaration,
  isEnumDeclaration,
  isFunctionDeclaration,
  isIdentifier,
  isImportDeclaration,
  isImportEqualsDeclaration,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isNamedImports,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import { assignedNames, boundNames } from '../source/assigned.ts';
import type { Described } from './describe.ts';

export interface Part {
  names: readonly string[];
  visible: boolean;
  global: boolean;
  assigned: () => readonly string[];
  read: () => Described;
}

export const partsOf = (statement: Statement, read: (node: Node) => Described): Part[] =>
  isImportDeclaration(statement) ? importParts(statement) : [statementPart(statement, read)];

const statementPart = (statement: Statement, read: (node: Node) => Described): Part => {
  const names = declaredNames(statement);
  return {
    names,
    visible: names.length === 0 || isExported(statement),
    global: isAugmentation(statement),
    assigned: () => assignedNames(statement),
    read: () => read(statement),
  };
};

const isAugmentation = (statement: Statement): boolean =>
  isModuleDeclaration(statement) && (!isIdentifier(statement.name) || statement.name.text === 'global');

const importParts = (statement: ImportDeclaration): Part[] => {
  const from = statement.moduleSpecifier.getText();
  const { importClause: clause } = statement;
  const part = (kind: string, name?: Identifier, text = ''): Part => ({
    names: name ? [name.text] : [],
    visible: !name,
    global: false,
    assigned: () => [],
    read: () => ({ text: `${kind} ${text} ${from}`, names: [] }),
  });
  if (!clause) return [part('import')];
  const kind = clause.phaseModifier === SyntaxKind.TypeKeyword ? 'type' : 'import';
  const { name, namedBindings: named } = clause;
  return [
    ...(name ? [part(`${kind} default`, name, name.text)] : []),
    ...(!named
      ? []
      : isNamedImports(named)
        ? named.elements.map((element) => part(kind, element.name, element.getText()))
        : [part(kind, named.name, named.getText())]),
  ];
};

const isExported = (statement: Statement): boolean =>
  ((statement as { modifiers?: readonly Node[] }).modifiers ?? []).some(
    ({ kind }) => kind === SyntaxKind.ExportKeyword,
  );

const declaredNames = (statement: Statement): string[] => {
  if (isVariableStatement(statement))
    return statement.declarationList.declarations.flatMap(({ name }) => boundNames(name));
  const named =
    isFunctionDeclaration(statement) ||
    isClassDeclaration(statement) ||
    isInterfaceDeclaration(statement) ||
    isTypeAliasDeclaration(statement) ||
    isEnumDeclaration(statement) ||
    isImportEqualsDeclaration(statement);
  return named && statement.name ? [statement.name.text] : [];
};
