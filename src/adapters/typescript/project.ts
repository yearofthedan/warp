import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { API } from 'typescript/sync';
import type { Analyzer, Overlay, ReadFile, Shape } from '../../app/ports.ts';
import { fileReader } from './file/file.ts';

type Snapshot = ReturnType<API['createSnapshot']>;
type Configured = NonNullable<ReturnType<Snapshot['getConfiguredProject']>>;

interface Opened {
  project: Configured;
  files: ReadonlyMap<string, string>;
}

type Reader = ReturnType<typeof fileReader> & Pick<Opened, 'files'>;

export const typescriptAnalyzer: Analyzer = {
  open(root, tsconfig, overlay) {
    const api = new API({ cwd: root });
    try {
      const snapshot = openSnapshot(api, root, tsconfig, overlay);
      const projects = openProjects(snapshot, root, tsconfig);
      const files = new Set(projects.flatMap((project) => [...project.files.values()]));
      const session = { api, snapshot, exists: existsIn(overlay) };
      const readers = projects.map(({ project, files }) => ({ files, ...fileReader(session, project, files) }));
      return {
        digest: digestOf(root, projects, overlay),
        hashes: new Map([...files].map((file) => [file, hashOf(join(root, file), overlay)])),
        read: (asked) => readFiles(readers, new Set(asked)),
        shapes: (asked) => shapesOf(readers, new Set(asked)),
        dispose: () => api.close(),
      };
    } catch (error) {
      api.close();
      throw error;
    }
  },
};

const openSnapshot = (api: API, root: string, tsconfig: readonly string[], overlay?: Overlay): Snapshot =>
  api.createSnapshot({
    openProjects: tsconfig.map((path) => join(root, path)),
    ...(overlay && {
      fileSystem: { kind: 'layer', files: Object.fromEntries(overlay.files), removedPaths: [...overlay.removed] },
    }),
  });

const existsIn =
  (overlay?: Overlay) =>
  (path: string): boolean =>
    overlay?.files.has(path) || (!overlay?.removed.has(path) && existsSync(path));

const openProjects = (snapshot: Snapshot, root: string, tsconfig: readonly string[]): Opened[] => {
  const tsconfigs = tsconfig.map((path) => join(root, path));
  const projects = tsconfigs.map((path) => {
    const project = snapshot.getConfiguredProject(path);
    if (!project) throw new Error(`could not load ${path}`);
    return { project, files: projectFiles(root, project) };
  });
  if (projects.every(({ files }) => [...files.values()].every(isDeclarationFile)))
    throw new Error(`${tsconfigs.join(', ')} include no files to check`);
  return projects;
};

const isDeclarationFile = (file: string): boolean => file.endsWith('.d.ts');

const projectFiles = (root: string, { program }: Configured): Map<string, string> => {
  const files = new Map<string, string>();
  for (const fileName of program.getSourceFileNames()) {
    const file = toRelative(root, fileName);
    if (file && !file.includes('node_modules/')) files.set(fileName, file);
  }
  return files;
};

const hashOf = (path: string, overlay?: Overlay): string => contentHash(overlay?.files.get(path) ?? readFileSync(path));

const contentHash = (content: string | Buffer): string =>
  createHash('sha256').update(content).digest('hex').slice(0, 16);

const digestOf = (root: string, projects: readonly Opened[], overlay?: Overlay) => {
  const digest = createHash('sha256');
  const own = (path: string) => path.split(root).join('.');
  for (const { project, files } of projects) {
    digest.update(own(JSON.stringify(project.program.getCompilerOptions())));
    for (const fileName of project.program.getSourceFileNames()) {
      if (files.has(fileName)) continue;
      digest.update(`${own(fileName)}\0${versionOf(fileName, overlay)}\0`);
    }
  }
  return digest.digest('hex').slice(0, 16);
};

const versionOf = (fileName: string, overlay?: Overlay): string => {
  if (overlay?.files.has(fileName)) return hashOf(fileName, overlay);
  const { size, mtimeMs } = statSync(fileName);
  return `${size}\0${mtimeMs}`;
};

const readFiles = (readers: readonly Reader[], asked: ReadonlySet<string>): Map<string, ReadFile> =>
  eachFile(readers, asked, ({ read }, fileName) => read(fileName));

const shapesOf = (readers: readonly Reader[], asked: ReadonlySet<string>): Map<string, Shape> =>
  eachFile(readers, asked, ({ shape }, fileName) => {
    const found = shape(fileName);
    return (
      found && {
        hash: contentHash(found.text),
        ...(found.global === undefined ? {} : { global: contentHash(found.global) }),
      }
    );
  });

const eachFile = <T>(
  readers: readonly Reader[],
  asked: ReadonlySet<string>,
  visit: (reader: Reader, fileName: string) => T | undefined,
): Map<string, T> => {
  const found = new Map<string, T>();
  for (const reader of readers)
    for (const [fileName, file] of reader.files) {
      if (!asked.has(file) || found.has(file) || isDeclarationFile(file)) continue;
      const value = visit(reader, fileName);
      if (value) found.set(file, value);
    }
  return found;
};

const toRelative = (root: string, fileName: string): string | undefined => {
  const path = relative(root, fileName);
  return path.startsWith('..') ? undefined : path.split(sep).join('/');
};
