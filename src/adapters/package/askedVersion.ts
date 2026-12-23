import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AskedVersion } from '../../app/ports.ts';

const warp = '@yearofthedan/warp';

type Dependencies = Record<string, string>;
type Read = (path: string) => string | undefined;

const readFile: Read = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
};

export const askedVersion = (start: string, read: Read = readFile): AskedVersion | undefined => {
  for (let dir = start; ; dir = dirname(dir)) {
    const file = join(dir, 'package.json');
    const version = versionIn(read(file));
    if (version !== undefined) return { file, version };
    if (dirname(dir) === dir) return undefined;
  }
};

const versionIn = (text: string | undefined): string | undefined => {
  if (text === undefined) return undefined;
  try {
    const manifest: { dependencies?: Dependencies; devDependencies?: Dependencies } = JSON.parse(text);
    return manifest.dependencies?.[warp] ?? manifest.devDependencies?.[warp];
  } catch {
    return undefined;
  }
};
