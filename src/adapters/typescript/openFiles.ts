import { existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { API } from 'typescript/sync';
import type { Overlay, ReadFile, Shape } from '../../app/ports.ts';
import { contentHash } from './contentHash.ts';
import { fileReader } from './file/file.ts';

type Snapshot = ReturnType<API['createSnapshot']>;
type Configured = NonNullable<ReturnType<Snapshot['getConfiguredProject']>>;

export interface Opened {
  project: Configured;
  files: ReadonlyMap<string, string>;
}

type Reader = ReturnType<typeof fileReader> & Pick<Opened, 'files'>;

export interface OpenFiles {
  projects: readonly Opened[];
  read(asked: readonly string[]): Map<string, ReadFile>;
  shapes(asked: readonly string[]): Map<string, Shape>;
  dispose(): void;
}

export const openFiles = (root: string, tsconfig: readonly string[], overlay?: Overlay): OpenFiles => {
  const api = new API({ cwd: root });
  try {
    const snapshot = openSnapshot(api, root, tsconfig, overlay);
    const projects = openProjects(snapshot, root, tsconfig);
    const session = { api, snapshot, exists: existsIn(overlay) };
    const readers = projects.map(({ project, files }) => ({ files, ...fileReader(session, project, files) }));
    return {
      projects,
      read: (asked) => eachFile(readers, asked, readWithShape),
      shapes: (asked) => eachFile(readers, asked, shapeOf),
      dispose: () => api.close(),
    };
  } catch (error) {
    api.close();
    throw error;
  }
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

const readWithShape = (reader: Reader, fileName: string): ReadFile | undefined => {
  const read = reader.read(fileName);
  const shape = shapeOf(reader, fileName);
  return read && { ...read, ...(shape && { shape }) };
};

const shapeOf = ({ shape }: Reader, fileName: string): Shape | undefined => {
  const found = shape(fileName);
  return (
    found && {
      hash: contentHash(found.text),
      ...(found.global === undefined ? {} : { global: contentHash(found.global) }),
    }
  );
};

const eachFile = <T>(
  readers: readonly Reader[],
  asked: readonly string[],
  visit: (reader: Reader, fileName: string) => T | undefined,
): Map<string, T> => {
  const wanted = new Set(asked);
  const found = new Map<string, T>();
  for (const reader of readers)
    for (const [fileName, file] of reader.files) {
      if (!wanted.has(file) || found.has(file) || isDeclarationFile(file)) continue;
      const value = visit(reader, fileName);
      if (value) found.set(file, value);
    }
  return found;
};

const toRelative = (root: string, fileName: string): string | undefined => {
  const path = relative(root, fileName);
  return path.startsWith('..') ? undefined : path.split(sep).join('/');
};
