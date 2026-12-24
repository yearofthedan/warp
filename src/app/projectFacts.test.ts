import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import type { FileFacts } from '../domain/facts/facts.ts';
import type { CachedFacts, FactsStore, OpenProject } from './ports.ts';
import { projectFacts } from './projectFacts.ts';

const facts = (path: string, lines: number): FileFacts => ({
  path,
  lines,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const cached: CachedFacts = {
  digest: 'config',
  files: {
    'src/changed.ts': {
      hash: 'v1',
      specifiers: ['old'],
      syntaxOf: [],
      declaredIn: [],
      facts: facts('src/changed.ts', 1),
    },
    'src/same.ts': { hash: 'v1', specifiers: ['same'], facts: facts('src/same.ts', 1) },
  },
};

const hashes = new Map([
  ['src/changed.ts', 'v2'],
  ['src/globals.d.ts', 'v1'],
  ['src/same.ts', 'v1'],
]);

const opened = (current: ReadonlyMap<string, string> = hashes) => {
  const seen = { asked: [] as string[], shaped: [] as string[], disposed: 0 };
  const project: OpenProject = {
    digest: 'config',
    hashes: current,
    read: (files) => {
      seen.asked.push(...files);
      const readable = files.filter((file) => !file.endsWith('.d.ts'));
      return new Map(
        readable.map((file) => [
          file,
          { specifiers: ['new'], syntaxOf: [], declaredIn: [], shape: { hash: 'shape' }, facts: facts(file, 2) },
        ]),
      );
    },
    shapes: (files) => {
      seen.shaped.push(...files);
      return new Map(files.filter((file) => file === 'src/changed.ts').map((file) => [file, { hash: 'shape' }]));
    },
    dispose: () => {
      seen.disposed += 1;
    },
  };
  return { project, seen };
};

const storeOf = (saved?: CachedFacts) => {
  const written: CachedFacts[] = [];
  const store: FactsStore = { read: () => saved, write: (entry) => written.push(entry) };
  return { store, written };
};

const withoutDeclarations = new Map([...hashes].filter(([file]) => !file.endsWith('.d.ts')));
const linesOf = (found: FileFacts[]) => found.map(({ path, lines }) => [path, lines]);

describe('projectFacts', () => {
  it('reads the changed file and takes the other from the store', () => {
    const { project, seen } = opened(withoutDeclarations);
    const found = projectFacts(() => project, storeOf(cached).store);
    assert.deepEqual(seen.asked, ['src/changed.ts']);
    assert.deepEqual(linesOf(found), [
      ['src/changed.ts', 2],
      ['src/same.ts', 1],
    ]);
  });

  it('stores what it read and what it kept, each with its current hash, and the shape of what it read', () => {
    const { store, written } = storeOf(cached);
    projectFacts(() => opened(withoutDeclarations).project, store);
    assert.deepEqual(written, [
      {
        digest: 'config',
        files: {
          'src/changed.ts': {
            hash: 'v2',
            shape: { hash: 'shape' },
            specifiers: ['new'],
            syntaxOf: [],
            declaredIn: [],
            facts: facts('src/changed.ts', 2),
          },
          'src/same.ts': { hash: 'v1', specifiers: ['same'], facts: facts('src/same.ts', 1) },
        },
      },
    ]);
  });

  it('stores a file with no facts by its hash alone, and leaves it out of the facts', () => {
    const { store, written } = storeOf();
    const found = projectFacts(() => opened().project, store);
    assert.deepEqual(written[0]!.files['src/globals.d.ts'], { hash: 'v1' });
    assert.deepEqual(linesOf(found), [
      ['src/changed.ts', 2],
      ['src/same.ts', 2],
    ]);
  });

  it('reads every file without a store', () => {
    const { project, seen } = opened();
    projectFacts(() => project);
    assert.deepEqual(seen.asked, [...hashes.keys()]);
    assert.deepEqual(seen.shaped, []);
  });

  it('closes the project once, also when a read fails', () => {
    const { project, seen } = opened();
    projectFacts(() => project);
    assert.equal(seen.disposed, 1);
    const failing = {
      ...project,
      read: () => {
        throw new Error('no such file');
      },
    };
    assert.throws(() => projectFacts(() => failing), /no such file/);
    assert.equal(seen.disposed, 2);
  });
});
