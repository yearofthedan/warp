import { realpathSync } from 'node:fs';
import { posix, relative, sep } from 'node:path';
import type { ChangedLines, Repository } from '../../app/ports.ts';
import { overlayOf, trackedFiles } from './overlay.ts';
import { runGit } from './runGit.ts';

export const gitRepository = (projectRoot: string): Repository => {
  const git = (...args: string[]) => runGit(projectRoot, args).toString().trim();
  const top = realpathSync(git('rev-parse', '--show-toplevel'));
  const project = realpathSync(projectRoot);
  const projectPath = relative(top, project).split(sep).join('/');
  return {
    projectPath: () => projectPath,
    commit: (ref) => git('rev-parse', '--verify', `${ref}^{commit}`),
    mergeBase: (a, b) => git('merge-base', a, b),
    changedLines: (base, head) => changedLines(git, base, head),
    fileAt(commit, path) {
      try {
        return git('show', `${commit}:${[projectPath, path].filter(Boolean).join('/')}`);
      } catch {
        return undefined;
      }
    },
    overlay(commit, requiredFile) {
      const tracked = trackedFiles(top, commit);
      return tracked.includes(posix.join(projectPath, requiredFile)) ? overlayOf(top, commit, tracked) : undefined;
    },
  };
};

export const projectPathOf = (projectRoot: string): string => {
  try {
    return gitRepository(projectRoot).projectPath();
  } catch {
    return '';
  }
};

const changedLines = (git: (...args: string[]) => string, base: string, head?: string): ChangedLines[] => {
  const range = head === undefined ? [base] : [base, head];
  const patch = git(
    'diff',
    '--unified=0',
    '--no-color',
    '--no-ext-diff',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--relative',
    ...range,
    '--',
    '.',
  );
  const untracked = head === undefined ? git('ls-files', '--others', '--exclude-standard', '--', '.').split('\n') : [];
  return [
    ...addedLines(patch),
    ...untracked.filter(Boolean).map((file) => ({ file, from: 1, to: Number.POSITIVE_INFINITY })),
  ];
};

const addedLines = (patch: string): ChangedLines[] => {
  const lines: ChangedLines[] = [];
  let file: string | undefined;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++ ')) file = line === '+++ /dev/null' ? undefined : line.slice('+++ b/'.length);
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || file === undefined) continue;
    const [from, count] = [Number(hunk[1]), Number(hunk[2] ?? 1)];
    if (count > 0) lines.push({ file, from, to: from + count - 1 });
  }
  return lines;
};
