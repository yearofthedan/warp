import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { FoldersAt, Overlay } from '../../app/ports.ts';

const skipped = (name: string): boolean => name.startsWith('.') || name === 'node_modules';

export const diskFolders: FoldersAt = (root, overlay) => {
  const exists = overlay ? existsUnder(overlay) : existsSync;
  return {
    folders: (dir) => {
      const path = join(root, dir);
      const onDisk = existsSync(path) ? readdirSync(path, { withFileTypes: true }) : [];
      const names = [
        ...onDisk.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
        ...[...(overlay?.folders ?? [])].filter((folder) => dirname(folder) === path).map((folder) => basename(folder)),
      ];
      return [...new Set(names)].filter((name) => !skipped(name) && exists(join(path, name))).sort();
    },
    exists: (path) => exists(join(root, path)),
  };
};

const existsUnder = ({ files, removed, folders }: Overlay): ((path: string) => boolean) => {
  const holdsRemoved = new Set([...removed].flatMap(foldersAbove));
  return (path) =>
    files.has(path) || folders.has(path) || (!removed.has(path) && !holdsRemoved.has(path) && existsSync(path));
};

const foldersAbove = (path: string): string[] => {
  const folder = dirname(path);
  return folder === path ? [] : [folder, ...foldersAbove(folder)];
};
