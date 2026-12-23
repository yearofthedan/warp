import type { SourceFile } from 'typescript/ast';
import type { FileFacts } from '../../domain/facts/facts.ts';
import { fileChains } from './declarations/chains.ts';
import { classFacts } from './declarations/classes.ts';
import { fileExports } from './declarations/exports.ts';
import { fileJoins } from './declarations/joins.ts';
import { fileMembers, functionFacts } from './declarations/members.ts';
import { fileMentions } from './declarations/mentions.ts';
import { fileEdges } from './imports/imports.ts';
import { moduleSpecifiers } from './imports/specifiers.ts';
import { fileRoutes } from './routes/routes.ts';
import { countLines, readSource, type Resolver } from './source/source.ts';

export interface ReadFile {
  specifiers: string[];
  facts: FileFacts;
}

export const readFile = (sourceFile: SourceFile, file: string, resolver: Resolver): ReadFile => {
  const source = readSource(resolver.checker, sourceFile, file);
  const facts = {
    path: file,
    lines: countLines(sourceFile.text),
    ...fileEdges(source, resolver),
    members: fileMembers(source),
    functions: functionFacts(source),
    classes: classFacts(source, resolver),
    chains: fileChains(source, resolver),
    routes: fileRoutes(source, resolver),
    joins: fileJoins(source, resolver),
    exports: fileExports(source, resolver),
    mentions: fileMentions(source),
  };
  return { specifiers: moduleSpecifiers(sourceFile), facts };
};
