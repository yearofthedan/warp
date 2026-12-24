import { dirname, join, resolve } from 'node:path';
import type { Overlay } from '../../app/ports.ts';
import { runGit } from './runGit.ts';

export const overlayOf = (top: string, commit: string, tracked: readonly string[]): Overlay => {
  const changes = changesSince(top, commit);
  const files = new Map(contentsOf(top, changes).map(([path, text]) => [join(top, path), text]));
  const untracked = entries(top, 'ls-files', '--others', '--exclude-standard', '-z');
  const added = changes.filter(({ status }) => status === 'A').map(({ path }) => path);
  const removed = [...added, ...untracked].map((path) => resolve(top, path)).filter((path) => !files.has(path));
  return { files, removed: new Set(removed), folders: foldersOf(top, tracked) };
};

export const trackedFiles = (top: string, commit: string): string[] =>
  entries(top, 'ls-tree', '-r', '--name-only', '-z', commit);

const entries = (top: string, ...args: string[]): string[] => runGit(top, args).toString().split('\0').filter(Boolean);

interface Change {
  status: string;
  blob: string;
  path: string;
}

const regularFile = /^:100/;

const changesSince = (top: string, commit: string): Change[] => {
  const output = entries(top, 'diff', '--raw', '--no-renames', '--no-abbrev', '-z', commit);
  const changes: Change[] = [];
  for (let index = 0; index < output.length; index += 2) {
    const [mode, , blob, , status] = output[index]!.split(' ') as [string, string, string, string, string];
    if (status === 'A' || regularFile.test(mode)) changes.push({ status, blob, path: output[index + 1]! });
  }
  return changes;
};

const contentsOf = (top: string, changes: readonly Change[]): [string, string][] => {
  const stored = changes.filter(({ status }) => status !== 'A');
  if (stored.length === 0) return [];
  const output = runGit(top, ['cat-file', '--batch'], stored.map(({ blob }) => `${blob}\n`).join(''));
  let at = 0;
  return stored.map(({ path }) => {
    const start = output.indexOf('\n', at) + 1;
    const size = Number(output.toString('utf8', at, start).trim().split(' ')[2]);
    at = start + size + 1;
    return [path, output.toString('utf8', start, start + size)];
  });
};

const foldersOf = (top: string, files: readonly string[]): Set<string> => {
  const folders = new Set<string>();
  for (const file of files)
    for (let folder = dirname(file); folder !== '.' && !folders.has(join(top, folder)); folder = dirname(folder))
      folders.add(join(top, folder));
  return folders;
};
