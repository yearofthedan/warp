import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { Chain, Export, FileFacts, ImportEdge, Member, MemberKind } from '../../../domain/facts/facts.ts';
import { deadExport } from './rule.ts';

const folders: Folders = {
  folders: (dir) => (dir === '' ? ['orders', 'ui', 'sdk', 'cli', 'generated'] : []),
  exists: () => true,
};

const use = (to: string, names: string[], more: Partial<ImportEdge> = {}): ImportEdge => ({
  from: '',
  to,
  specifier: to,
  names,
  typeOnly: false,
  line: 1,
  ...more,
});

const exported = (name: string, file: string, line = 1, declared = name): Export => ({
  name,
  line,
  declared: { file, name: declared },
});

const member = (name: string, kind: MemberKind = 'function', line = 1): Member => ({ name, kind, line, endLine: line });

interface Code {
  imports?: ImportEdge[];
  exports?: Export[];
  members?: Member[];
  links?: [number, number][];
  chains?: Chain[];
}

const facts = (
  path: string,
  { imports = [], exports = [], members = [], links = [], chains = [] }: Code,
): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((edge) => ({ ...edge, from: path })),
  externals: [],
  unresolved: [],
  members: { members, links },
  functions: [],
  classes: [],
  chains,
  routes: [],
  joins: [],
  exports,
  mentions: [],
});

const yaml = `
project:
  ruleset: { rules: { dead-export: on } }
  modules:
    orders: { dir: orders }
    ui: { dir: ui }
    sdk: { dir: sdk, entry: index.ts }
    cli: { dir: cli, public: true }
    generated: { dir: generated, ruleset: { rules: { dead-export: off } } }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
`;

const run = (files: Record<string, Code>) => {
  const config = loadConfigData(parse(yaml), { builtins: { rules: [deadExport] } }).config;
  const project = { files: Object.entries(files).map(([path, code]) => facts(path, code)) };
  const paths = Object.keys(files);
  return checkModel(config, resolveModel(config, folders, paths), project, [deadExport]);
};

const keys = (files: Record<string, Code>) => run(files).map(({ key }) => key.replace('dead-export:', ''));

const order = 'orders/order.ts';
const barrel = 'orders/index.ts';
const page = 'ui/page.ts';
const test = 'orders/order.test.ts';
const total: Code = { exports: [exported('total', order)], members: [member('total')] };
const usedInside: Code = { ...total, members: [member('total'), member('print')], links: [[1, 0]] };

describe('dead-export', () => {
  it('reports an export nothing uses, to delete', () => {
    assert.deepEqual(
      run({ [order]: { exports: [exported('total', order, 4)], members: [member('total', 'state', 4)] } }),
      [
        {
          rule: 'dead-export',
          key: 'dead-export:orders/order.ts#total',
          file: order,
          line: 4,
          module: 'orders',
          value: 1,
          message: 'orders/order.ts exports total, but nothing uses it. Delete it.',
          details: { name: 'total', usedBy: 'nothing' },
        },
      ],
    );
  });

  it('reports an export only its own file uses, to stop exporting', () => {
    const [found] = run({ [order]: usedInside });
    assert.equal(found?.message, 'orders/order.ts exports total, but only orders/order.ts uses it. Stop exporting it.');
    assert.deepEqual(found?.details, { name: 'total', usedBy: 'own-file' });
  });

  it('reports a production export only tests use, to delete with its tests', () => {
    const [found] = run({ [order]: total, [test]: { imports: [use(order, ['total'])] } });
    assert.equal(
      found?.message,
      'orders/order.ts exports total, but only tests use it. Delete it with its tests, or move it to test code if it is a test helper.',
    );
    assert.deepEqual(found?.details, { name: 'total', usedBy: 'tests' });
  });

  it('passes an export that tests import and its own file uses', () => {
    assert.deepEqual(keys({ [order]: usedInside, [test]: { imports: [use(order, ['total'])] } }), []);
  });

  it('passes an export another production file imports, in its own module or another', () => {
    for (const file of ['orders/other.ts', page])
      assert.deepEqual(keys({ [order]: total, [file]: { imports: [use(order, ['total'])] } }), []);
  });

  it("judges test code's exports by any use", () => {
    const helper = 'orders/helper.test.ts';
    const code: Code = {
      exports: [exported('used', helper), exported('unused', helper)],
      members: [member('used'), member('unused')],
    };
    assert.deepEqual(keys({ [helper]: code, [test]: { imports: [use(helper, ['used'])] } }), [`${helper}#unused`]);
  });

  it('matches a use to the declaration, whatever name it is exported under', () => {
    const renamed = { ...total, exports: [exported('sum', order, 1, 'total')] };
    assert.deepEqual(keys({ [order]: renamed, [page]: { imports: [use(order, ['total'])] } }), []);
    assert.deepEqual(keys({ [order]: renamed, [page]: { imports: [use(order, ['other'])] } }), [`${order}#sum`]);
  });

  it('judges a type only when its own file has no use for it either', () => {
    const type: Code = { ...total, members: [member('total', 'type')] };
    assert.deepEqual(keys({ [order]: type }), [`${order}#total`]);
    assert.deepEqual(keys({ [order]: { ...type, members: [...type.members!, member('print')], links: [[1, 0]] } }), []);
  });

  it('judges a value that shares its name with a type as a value', () => {
    const both: Code = { ...total, members: [member('total', 'state'), member('total', 'type'), member('print')] };
    assert.deepEqual(run({ [order]: { ...both, links: [[2, 0]] } })[0]?.details, { name: 'total', usedBy: 'own-file' });
  });

  it('counts neither what a declaration uses nor another declaration of its name as a use of it', () => {
    const uses: Code = {
      ...total,
      members: [member('total'), member('total'), member('tax'), member('print')],
      links: [
        [0, 1],
        [0, 2],
        [3, 2],
      ],
    };
    assert.deepEqual(run({ [order]: uses })[0]?.details, { name: 'total', usedBy: 'nothing' });
  });

  it('finds a default export by its line', () => {
    const named: Code = {
      exports: [exported('default', order, 3)],
      members: [member('Order', 'class', 3), member('print', 'function', 9)],
      links: [[1, 0]],
    };
    assert.deepEqual(run({ [order]: named })[0]?.details, { name: 'default', usedBy: 'own-file' });
    assert.deepEqual(run({ [order]: { exports: [exported('default', order, 3)] } })[0]?.details, {
      name: 'default',
      usedBy: 'nothing',
    });
  });

  it('leaves out a name taken out of a destructured declaration', () => {
    assert.deepEqual(
      keys({ [order]: { exports: [exported('a', order)], members: [member('{ a, b }', 'state')] } }),
      [],
    );
  });

  describe('through a barrel', () => {
    const passesOn = use(order, ['total'], { reExport: true });
    const reExports: Code = { imports: [passesOn], exports: [exported('total', order)] };

    it('reports the declaration, and not the re-export, when no one imports it from the barrel', () => {
      assert.deepEqual(keys({ [order]: total, [barrel]: reExports }), [`${order}#total`]);
    });

    it('counts an import from the barrel as a use of the declaration', () => {
      const imports = [use(order, ['total'], { via: barrel })];
      assert.deepEqual(keys({ [order]: total, [barrel]: reExports, [page]: { imports } }), []);
    });

    it('counts a file that uses what it re-exports', () => {
      const chains = [{ line: 2, root: { file: order, name: 'total' }, hops: [], call: true }];
      assert.deepEqual(keys({ [order]: total, [barrel]: { ...reExports, chains } }), []);
    });

    it('counts a re-export of a type as a use', () => {
      const type: Code = { ...total, members: [member('total', 'type')] };
      const imports = [{ ...passesOn, typeOnly: true }];
      assert.deepEqual(keys({ [order]: type, [barrel]: { ...reExports, imports } }), []);
    });

    it('counts what export * passes on only when something takes it', () => {
      const star: Code = { imports: [use(order, [], { reExport: true })] };
      assert.deepEqual(keys({ [order]: total, [barrel]: star }), [`${order}#total`]);
      assert.deepEqual(keys({ [order]: total, [barrel]: star, [page]: { imports: [use(barrel, ['*'])] } }), []);
    });
  });

  it('counts a whole-file import as a use of every name: a namespace, an import() and a barrel of barrels', () => {
    const nested = 'orders/nested.ts';
    const files: Record<string, Code> = {
      [order]: total,
      [nested]: { imports: [use(order, [], { reExport: true }), use(barrel, [], { reExport: true })] },
      [barrel]: {
        imports: [use(nested, [], { reExport: true })],
        exports: [exported('nested', nested, 1, '*')],
      },
    };
    assert.deepEqual(keys({ [order]: total, [page]: { imports: [use(order, ['*'])] } }), []);
    assert.deepEqual(keys({ [order]: total, [page]: { imports: [use(order, [])] } }), []);
    assert.deepEqual(keys({ ...files, [page]: { imports: [use(barrel, ['*'])] } }), []);
    assert.deepEqual(keys(files), [`${order}#total`]);
  });

  it('passes what the project offers its own users, by name or by export *', () => {
    const reExport = use(order, ['total'], { reExport: true });
    const entry = 'sdk/index.ts';
    const command = 'cli/run.ts';
    const inner = 'sdk/inner.ts';
    assert.deepEqual(keys({ [command]: { exports: [exported('run', command)], members: [member('run')] } }), []);
    assert.deepEqual(
      keys({ [order]: total, [entry]: { imports: [reExport], exports: [exported('total', order)] } }),
      [],
    );
    assert.deepEqual(keys({ [order]: total, [entry]: { imports: [use(order, [], { reExport: true })] } }), []);
    assert.deepEqual(
      keys({ [inner]: { exports: [exported('help', inner)], members: [member('help')] }, [entry]: {} }),
      [`${inner}#help`],
    );
  });

  it('judges only where the rule is on', () => {
    const file = 'generated/api.ts';
    assert.deepEqual(keys({ [file]: { exports: [exported('get', file)], members: [member('get')] } }), []);
  });
});
