import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { API } from 'typescript/sync';
import type { Analyzer, ReadFile } from '../../app/ports.ts';
import { fileReader } from './file/file.ts';

type Snapshot = ReturnType<API['createSnapshot']>;
type Configured = NonNullable<ReturnType<Snapshot['getConfiguredProject']>>;

interface Opened {
  project: Configured;
  files: ReadonlyMap<string, string>;
}

export const typescriptAnalyzer: Analyzer = {
  open(root, tsconfig) {
    const api = new API({ cwd: root });
    try {
      const projects = openProjects(api, root, tsconfig);
      const files = new Set(projects.flatMap((project) => [...project.files.values()]));
      return {
        digest: digestOf(root, projects),
        hashes: new Map([...files].map((file) => [file, hashOf(root, file)])),
        read: (asked) => readFiles(api, projects, new Set(asked)),
        dispose: () => api.close(),
      };
    } catch (error) {
      api.close();
      throw error;
    }
  },
};

const openProjects = (api: API, root: string, tsconfig: readonly string[]): Opened[] => {
  const tsconfigs = tsconfig.map((path) => join(root, path));
  const snapshot = api.createSnapshot({ openProjects: tsconfigs });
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

const hashOf = (root: string, file: string): string =>
  createHash('sha256')
    .update(readFileSync(join(root, file)))
    .digest('hex')
    .slice(0, 16);

const digestOf = (root: string, projects: readonly Opened[]) => {
  const digest = createHash('sha256');
  const own = (path: string) => path.split(root).join('.');
  for (const { project, files } of projects) {
    digest.update(own(JSON.stringify(project.program.getCompilerOptions())));
    for (const fileName of project.program.getSourceFileNames()) {
      if (files.has(fileName)) continue;
      const { size, mtimeMs } = statSync(fileName);
      digest.update(`${own(fileName)}\0${size}\0${mtimeMs}\0`);
    }
  }
  return digest.digest('hex').slice(0, 16);
};

const readFiles = (api: API, projects: readonly Opened[], asked: ReadonlySet<string>): Map<string, ReadFile> => {
  const found = new Map<string, ReadFile>();
  for (const { project, files } of projects) {
    const read = fileReader(api, project, files);
    for (const [fileName, file] of files) {
      if (!asked.has(file) || found.has(file) || isDeclarationFile(file)) continue;
      const facts = read(fileName);
      if (facts) found.set(file, facts);
    }
  }
  return found;
};

const toRelative = (root: string, fileName: string): string | undefined => {
  const path = relative(root, fileName);
  return path.startsWith('..') ? undefined : path.split(sep).join('/');
};
