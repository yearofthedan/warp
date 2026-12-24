import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';
import { typescriptAnalyzer } from './project.ts';
import { startReading } from './threads.ts';

let root: string;
const tsconfig = ['tsconfig.json'];

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'warp-threads-'));
  cpSync(join(import.meta.dirname, '../../../fixtures/facts'), root, { recursive: true });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const overlay = () => ({
  files: new Map([[join(root, 'src/alias.ts'), 'export const changed = 1;\n']]),
  removed: new Set([join(root, 'src/relay.ts')]),
  folders: new Set<string>(),
});

const readOn = (
  threads: number,
  { files, afterOpening = () => {} }: { files?: string[]; afterOpening?(): void } = {},
) => {
  const project = typescriptAnalyzer(threads).open(root, tsconfig, overlay());
  try {
    afterOpening();
    return project.read(files ?? [...project.hashes.keys()]);
  } finally {
    project.dispose();
  }
};

describe('reading files in several threads', () => {
  it('reads the files a thread is given, through the overlay', () => {
    const read = startReading({ root, tsconfig, overlay: overlay(), files: ['src/alias.ts', 'src/relay.ts'] }).finish();
    assert.deepEqual(
      [...(read ?? [])].map(([file, { facts }]) => [file, facts.exports.map(({ name }) => name)]),
      [['src/alias.ts', ['changed']]],
    );
  });

  it('gives the same facts as one thread', () => {
    assert.deepEqual(readOn(3), readOn(1));
  });

  it('gives the same facts when there are more threads than files', () => {
    const files = ['src/alias.ts', 'src/classes.ts'];
    assert.deepEqual(readOn(1000, { files }), readOn(1, { files }));
  });

  it('reads the files of a failed thread in the first one', () => {
    const expected = readOn(1);
    const found = readOn(3, { afterOpening: () => rmSync(join(root, 'tsconfig.json')) });
    assert.deepEqual(found, expected);
  });
});
