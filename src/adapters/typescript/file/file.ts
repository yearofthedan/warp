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
import { type Shape, shapeOf } from './shape/shape.ts';
import { countLines, readSource, type Resolver, type Source } from './source/source.ts';

interface ReadFile {
  specifiers: string[];
  syntaxOf: string[];
  declaredIn: string[];
  facts: FileFacts;
}

type Opened = Pick<Resolver, 'program' | 'checker'>;

interface Session extends Pick<Resolver, 'exists'> {
  api: API;
  snapshot: Snapshot;
}

interface FileReader {
  read: (fileName: string) => ReadFile | undefined;
  shape: (fileName: string) => Shape | undefined;
}

export const fileReader = (session: Session, project: Opened, files: ReadonlyMap<string, string>): FileReader => {
  const relative = relativeIn(files);
  const resolverOf = resolverFor(session, project, relative);
  const { program, checker } = project;
  return {
    read: (fileName) => {
      const sourceFile = program.getSourceFile(fileName);
      return sourceFile && read(sourceFile, files.get(fileName)!, resolverOf);
    },
    shape: (fileName) => {
      const sourceFile = program.getSourceFile(fileName);
      return sourceFile && shapeOf({ sourceFile, checker, isOwn: (path) => relative(path) !== undefined });
    },
  };
};

type ResolverOf = (syntaxRead: Set<string>) => Resolver;

const relativeIn = (files: ReadonlyMap<string, string>): Resolver['relative'] => {
  const byPath = new Map(
    [...files].flatMap(([fileName, file]) => [
      [fileName, file],
      [fileName.toLowerCase(), file],
    ]),
  );
  return (path) => byPath.get(path) ?? byPath.get(path.toLowerCase());
};

const resolverFor = (
  { api, snapshot, exists }: Session,
  { program, checker }: Opened,
  relative: Resolver['relative'],
): ResolverOf => {
  let moduleResolver: ReturnType<API['createModuleResolver']> | undefined;
  return (syntaxRead) => ({
    program,
    checker,
    relative,
    exists,
    syntaxOf: (declaration) => {
      const file = relative(declaration.path);
      if (file) syntaxRead.add(file);
      return declaration.resolve();
    },
    requireTarget: (specifier, directory) => {
      moduleResolver ??= api.createModuleResolver(program.getCompilerOptions());
      return moduleResolver.resolveModuleName(specifier, directory, ModuleKind.CommonJS, { snapshot }).resolvedModule
        ?.resolvedFileName;
    },
  });
};

const read = (sourceFile: SourceFile, file: string, resolverOf: ResolverOf): ReadFile => {
  const syntaxOf = new Set<string>();
  const resolver = resolverOf(syntaxOf);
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
  return {
    specifiers: moduleSpecifiers(sourceFile),
    syntaxOf: [...syntaxOf].filter((other) => other !== file).sort(),
    declaredIn: declaringFiles(source, resolver),
    facts,
  };
};

const declaringFiles = ({ symbols, file }: Source, { relative }: Resolver): string[] => {
  const files = new Set<string>();
  for (const { declarations } of symbols) {
    const declaring = declarations.map(({ path }) => relative(path));
    if (declaring.every((other) => other !== undefined)) for (const other of declaring) files.add(other);
  }
  files.delete(file);
  return [...files].sort();
};
