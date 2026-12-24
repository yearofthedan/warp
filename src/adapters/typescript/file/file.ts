import type { SourceFile } from 'typescript/ast';
import { type API, ModuleKind, type Snapshot } from 'typescript/sync';
import type { FileFacts } from '../../../domain/facts/facts.ts';
import { fileChains } from './uses/chains.ts';
import { classFacts } from './declarations/classes.ts';
import { fileExports } from './declarations/exports.ts';
import { fileJoins } from './uses/joins.ts';
import { fileMembers, functionFacts } from './declarations/members.ts';
import { fileMentions } from './uses/mentions.ts';
import { fileEdges } from './imports/imports.ts';
import { moduleSpecifiers } from './imports/specifiers.ts';
import { fileRoutes } from './uses/routes.ts';
import { countLines, readSource, type Resolver } from './source/source.ts';

interface ReadFile {
  specifiers: string[];
  facts: FileFacts;
}

type Opened = Pick<Resolver, 'program' | 'checker'>;

export interface Session extends Pick<Resolver, 'exists'> {
  api: API;
  snapshot: Snapshot;
}

export const fileReader = (
  session: Session,
  project: Opened,
  files: ReadonlyMap<string, string>,
): ((fileName: string) => ReadFile | undefined) => {
  const resolver = resolverFor(session, project, files);
  return (fileName) => {
    const sourceFile = project.program.getSourceFile(fileName);
    return sourceFile && read(sourceFile, files.get(fileName)!, resolver);
  };
};

const resolverFor = (
  { api, snapshot, exists }: Session,
  { program, checker }: Opened,
  files: ReadonlyMap<string, string>,
): Resolver => {
  const byPath = new Map(
    [...files].flatMap(([fileName, file]) => [
      [fileName, file],
      [fileName.toLowerCase(), file],
    ]),
  );
  let moduleResolver: ReturnType<API['createModuleResolver']> | undefined;
  return {
    program,
    checker,
    relative: (path) => byPath.get(path) ?? byPath.get(path.toLowerCase()),
    exists,
    requireTarget: (specifier, directory) => {
      moduleResolver ??= api.createModuleResolver(program.getCompilerOptions());
      return moduleResolver.resolveModuleName(specifier, directory, ModuleKind.CommonJS, { snapshot }).resolvedModule
        ?.resolvedFileName;
    },
  };
};

const read = (sourceFile: SourceFile, file: string, resolver: Resolver): ReadFile => {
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
