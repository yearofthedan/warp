import type { Identifier, Node, PrivateIdentifier, SourceFile } from 'typescript/ast';
import { isIdentifier, isPrivateIdentifier, isShorthandPropertyAssignment } from 'typescript/ast/is';
import type { Checker, NodeHandle, Program, Symbol } from 'typescript/sync';

export interface Resolver {
  checker: Checker;
  program: Program;
  relative: (pathOrFileName: string) => string | undefined;
  exists: (fileName: string) => boolean;
  syntaxOf: (declaration: NodeHandle) => Node | undefined;
  requireTarget: (specifier: string, directory: string) => string | undefined;
}

export interface Source {
  file: string;
  sourceFile: SourceFile;
  symbolOf: (identifier: Identifier | PrivateIdentifier) => Symbol | undefined;
  valueOf: (identifier: Identifier) => Symbol | undefined;
  symbols: ReadonlySet<Symbol>;
  line: (node: Node) => number;
  endLine: (node: Node) => number;
}

export const readSource = (checker: Checker, sourceFile: SourceFile, file: string): Source => {
  const identifiers: (Identifier | PrivateIdentifier)[] = [];
  walk(sourceFile, (node) => {
    if (isIdentifier(node) || isPrivateIdentifier(node)) identifiers.push(node);
  });
  const symbols = identifiers.length > 0 ? checker.getSymbolAtLocation(identifiers) : [];
  const byNode = new Map<Node, Symbol | undefined>(
    identifiers.map((identifier, index) => [identifier, symbols[index]]),
  );
  return {
    file,
    sourceFile,
    symbolOf: (identifier) => byNode.get(identifier),
    valueOf: (identifier) =>
      isShorthandPropertyAssignment(identifier.parent)
        ? checker.getShorthandAssignmentValueSymbol(identifier.parent)
        : byNode.get(identifier),
    symbols: new Set(symbols.filter((symbol) => symbol !== undefined)),
    line: (node) => sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
    endLine: (node) => sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1,
  };
};

export const symbolKey = (symbol: Symbol | undefined): string | undefined => {
  const declaration = symbol?.declarations[0];
  return declaration ? `${declaration.path}#${declaration.index}` : undefined;
};

export const walk = (node: Node, visit: (node: Node) => boolean | void): void => {
  if (visit(node) === false) return;
  node.forEachChild((child) => {
    walk(child, visit);
  });
};

export const countLines = (text: string): number => text.replace(/\n$/, '').split('\n').length;
