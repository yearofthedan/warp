import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import type { Chain, FileFacts, ImportEdge, Member, MemberKind } from '../../../domain/facts/facts.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import { overFamiliarFile } from './rule.ts';

const folders: Folders = {
  folders: (dir) => (dir === '' ? ['graph', 'app', 'loose'] : []),
  exists: () => true,
};

const use = (to: string, names: string[], more: Partial<ImportEdge> = {}): ImportEdge => ({
  from: '',
  to,
  specifier: to,
  names,
  typeOnly: false,
  line: 2,
  ...more,
});

const member = (name: string, line = 1, kind: MemberKind = 'function'): Member => ({ name, kind, line, endLine: line });

const called = (file: string, name: string, method: string, more: Partial<Chain> = {}): Chain => ({
  line: 3,
  root: { file, name },
  hops: [{ file, name, member: method }],
  call: true,
  within: 1,
  ...more,
});

const callIn = (within: number | undefined, name: string, more: Partial<Chain> = {}): Chain => ({
  line: 3,
  root: { file: cards, name },
  hops: [],
  call: true,
  ...(within === undefined ? {} : { within }),
  ...more,
});

const inOneFunction = (imports: readonly ImportEdge[]): Chain[] =>
  imports.flatMap(({ to, names }) => names.map((name) => callIn(1, name, { root: { file: to, name } })));

interface Code {
  imports?: ImportEdge[];
  members?: Member[];
  chains?: Chain[];
}

const facts = (path: string, { imports = [], members = [], chains = inOneFunction(imports) }: Code): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((edge) => ({ ...edge, from: path })),
  externals: [],
  unresolved: [],
  members: { members, links: [] },
  functions: [],
  classes: [],
  chains,
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const yaml = `
project:
  ruleset: { rules: { over-familiar-file: on } }
  modules:
    graph: { dir: graph }
    app: { dir: app }
    loose: { dir: loose, ruleset: { rules: { over-familiar-file: { max: 3 } } } }
  test: { modules: { tests: { files: '**/*.test.ts', of: [graph] } } }
`;

const run = (files: Record<string, Code>) => {
  const config = loadConfigData(parse(yaml), { builtins: { rules: [overFamiliarFile] } }).config;
  const project = { files: Object.entries(files).map(([path, code]) => facts(path, code)) };
  return checkModel(config, resolveModel(config, folders, Object.keys(files)), project, [overFamiliarFile]);
};

const found = (files: Record<string, Code>) =>
  run(files).map(({ key, parts }) => `${key.replace('over-familiar-file:', '')} ${parts!.join(' ')}`);

const cards = 'graph/cards.ts';
const graph = 'graph/graph.ts';
const other = 'graph/other.ts';
const test = 'graph/cards.test.ts';
const three = ['place', 'push', 'slide'];
const file: Code = { members: [member('push', 4), member('place', 6), member('slide', 9)] };
const all = `${graph}->${cards} ${cards}#place ${cards}#push ${cards}#slide`;

describe('over-familiar-file', () => {
  it('reports a file when one other file is the only user of 3 of its names', () => {
    assert.deepEqual(run({ [cards]: file, [graph]: { imports: [use(cards, ['slide', 'push', 'place'])] } }), [
      {
        rule: 'over-familiar-file',
        key: `over-familiar-file:${graph}->${cards}`,
        file: cards,
        line: 4,
        module: 'graph',
        value: 3,
        limit: 2,
        message:
          'graph/graph.ts is the only file that uses 3 names from graph/cards.ts: place, push, slide. Its limit here is 2. ' +
          'Join the two files, or move the code that calls these names in beside them and export the result.',
        sites: [
          { file: cards, line: 4 },
          { file: graph, line: 2 },
        ],
        parts: three.map((name) => `${cards}#${name}`),
        details: { user: graph, names: three },
      },
    ]);
  });

  it('advises moving the names when the user is in another folder', () => {
    const [finding] = run({ [cards]: file, 'app/main.ts': { imports: [use(cards, three)] } });
    assert.match(finding!.message, /Its limit here is 2\. Move them to app\/main\.ts or a file beside it, or /);
  });

  it('passes 2 names, and counts names across imports once each', () => {
    assert.deepEqual(found({ [cards]: file, [graph]: { imports: [use(cards, ['push', 'slide'])] } }), []);
    const twice = [use(cards, ['push', 'slide']), use(cards, ['push'])];
    assert.deepEqual(found({ [cards]: file, [graph]: { imports: twice } }), []);
    assert.deepEqual(found({ [cards]: file, [graph]: { imports: [...twice, use(cards, ['place'])] } }), [all]);
  });

  it('leaves out a name another file or a test uses, and keeps the rest', () => {
    const imports = [use(cards, [...three, 'open'])];
    assert.deepEqual(found({ [cards]: file, [graph]: { imports }, [other]: { imports: [use(cards, ['open'])] } }), [
      all,
    ]);
    for (const user of [other, test])
      assert.deepEqual(
        found({
          [cards]: file,
          [graph]: { imports: [use(cards, three)] },
          [user]: { imports: [use(cards, ['push'])] },
        }),
        [],
      );
  });

  it('counts neither types nor re-exports, on either side', () => {
    for (const more of [{ typeOnly: true }, { reExport: true as const }]) {
      assert.deepEqual(found({ [cards]: file, [graph]: { imports: [use(cards, three, more)] } }), []);
      assert.deepEqual(
        found({
          [cards]: file,
          [graph]: { imports: [use(cards, three)] },
          [other]: { imports: [use(cards, three, more)] },
        }),
        [all],
      );
    }
  });

  it('reports neither a test that is the only user nor a test file whose names are used', () => {
    assert.deepEqual(found({ [cards]: file, [test]: { imports: [use(cards, three)] } }), []);
    assert.deepEqual(found({ [test]: file, [graph]: { imports: [use(test, three)] } }), []);
  });

  describe('names bundled into an object', () => {
    const kit: Code = { members: [member('kit', 5, 'state')] };
    const imports = [use(cards, ['kit'])];
    const calls = three.map((name) => called(cards, 'kit', name));

    it('counts each function called on it, at the line of the object', () => {
      const [finding] = run({ [cards]: kit, [graph]: { imports, chains: [...calls, calls[0]!] } });
      assert.deepEqual(finding?.details, { user: graph, names: ['kit.place', 'kit.push', 'kit.slide'] });
      assert.equal(finding?.line, 5);
    });

    it('counts only calls on the object that the import names', () => {
      const elsewhere = three.map((name) => called(other, 'kit', name));
      const another = three.map((name) => called(cards, 'tools', name));
      const rootless = calls.map(({ line, hops, call }) => ({ line, hops, call }));
      for (const chains of [elsewhere, another, rootless])
        assert.deepEqual(found({ [cards]: kit, [graph]: { imports, chains } }), []);
    });

    it('leaves out a function another file calls on it too', () => {
      const files = { [cards]: kit, [graph]: { imports, chains: calls } };
      assert.deepEqual(found({ ...files, [other]: { imports, chains: [calls[0]!] } }), []);
    });

    it('counts it once when its values are read, as from a table', () => {
      const reads = calls.map((chain) => ({ ...chain, call: false }));
      assert.deepEqual(found({ [cards]: kit, [graph]: { imports, chains: reads } }), []);
      const deeper = calls.map((chain) => ({ ...chain, hops: [...chain.hops, ...chain.hops] }));
      assert.deepEqual(found({ [cards]: kit, [graph]: { imports, chains: deeper } }), []);
    });

    it('counts a class or an instance once', () => {
      const cls: Code = { members: [member('kit', 5, 'class')] };
      assert.deepEqual(found({ [cards]: cls, [graph]: { imports, chains: calls } }), []);
      const instance = calls.map((chain) => ({ ...chain, hops: [{ ...chain.hops[0]!, name: 'Kit' }] }));
      assert.deepEqual(found({ [cards]: kit, [graph]: { imports, chains: instance } }), []);
    });
  });

  describe('names used apart', () => {
    const imports = [use(cards, [...three, 'open'])];
    const whole = `${graph}->${cards} ${['open', ...three].map((name) => `${cards}#${name}`).join(' ')}`;
    const apart = [...three, 'open'].map((name, index) => callIn(index, name));

    it('passes a file whose names no function calls two of', () => {
      assert.deepEqual(found({ [cards]: file, [graph]: { imports, chains: apart } }), []);
      const twice = [...apart, callIn(0, 'place')];
      assert.deepEqual(found({ [cards]: file, [graph]: { imports, chains: twice } }), []);
    });

    it('reports every name once one function calls two', () => {
      const chains = [...apart, callIn(0, 'push')];
      assert.deepEqual(found({ [cards]: file, [graph]: { imports, chains } }), [whole]);
    });

    it('needs calls, inside a function, of names from that file', () => {
      const read = three.map((name) => callIn(1, name, { call: false }));
      const topLevel = three.map((name) => callIn(undefined, name));
      const elsewhere = three.map((name) => callIn(1, name, { root: { file: other, name } }));
      for (const chains of [read, topLevel, elsewhere])
        assert.deepEqual(found({ [cards]: file, [other]: {}, [graph]: { imports, chains } }), []);
    });

    it('needs two names that no other file uses', () => {
      const chains = [...apart, callIn(0, 'push')];
      const files = { [cards]: file, [graph]: { imports, chains } };
      assert.deepEqual(found({ ...files, [other]: { imports: [use(cards, ['push'])] } }), []);
    });

    it('goes by the function called on an object, and the name taken from a namespace', () => {
      const kit: Code = { members: [member('kit', 5, 'state')] };
      const onKit = three.map((name, within) => called(cards, 'kit', name, { within }));
      assert.deepEqual(found({ [cards]: kit, [graph]: { imports: [use(cards, ['kit'])], chains: onKit } }), []);
      const spaced = three.map((name, within) => called(cards, '*', name, { hops: [{ file: cards, name }], within }));
      assert.deepEqual(found({ [cards]: file, [graph]: { imports: [use(cards, ['*'])], chains: spaced } }), []);
    });
  });

  it('counts each name used through a namespace import', () => {
    const chains = three.map((name) => called(cards, '*', name, { hops: [{ file: cards, name }] }));
    assert.deepEqual(found({ [cards]: file, [graph]: { imports: [use(cards, ['*'])], chains } }), [all]);
  });

  it('leaves out names used through a namespace import of another file', () => {
    const chains = three.map((name) => called(other, '*', name, { hops: [{ file: other, name }] }));
    assert.deepEqual(found({ [cards]: file, [other]: {}, [graph]: { imports: [use(cards, ['*'])], chains } }), []);
  });

  it('passes a file that something loads whole', () => {
    const files = { [cards]: file, [graph]: { imports: [use(cards, three)] } };
    assert.deepEqual(found({ ...files, [other]: { imports: [use(cards, [])] } }), []);
  });

  it('reads the limit at the file whose names are used', () => {
    const loose = 'loose/cards.ts';
    assert.deepEqual(found({ [loose]: file, [graph]: { imports: [use(loose, three)] } }), []);
    assert.equal(found({ [loose]: file, [graph]: { imports: [use(loose, [...three, 'open'])] } }).length, 1);
    assert.equal(found({ [cards]: file, 'loose/user.ts': { imports: [use(cards, three)] } }).length, 1);
  });
});
