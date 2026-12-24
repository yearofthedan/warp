import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Analyzer, Overlay } from '../../app/ports.ts';
import { contentHash } from './contentHash.ts';
import { openFiles, type Opened } from './openFiles.ts';
import { readOnThreads } from './threads.ts';

export const typescriptAnalyzer = (threads = 1): Analyzer => ({
  open(root, tsconfig, overlay) {
    const opened = openFiles(root, tsconfig, overlay);
    try {
      const files = new Set(opened.projects.flatMap((project) => [...project.files.values()]));
      return {
        digest: digestOf(root, opened.projects, overlay),
        hashes: new Map([...files].map((file) => [file, hashOf(join(root, file), overlay)])),
        read: (asked) => readOnThreads(threads, opened, { root, tsconfig, overlay }, asked),
        shapes: opened.shapes,
        dispose: opened.dispose,
      };
    } catch (error) {
      opened.dispose();
      throw error;
    }
  },
});

const hashOf = (path: string, overlay?: Overlay): string => contentHash(overlay?.files.get(path) ?? readFileSync(path));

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
