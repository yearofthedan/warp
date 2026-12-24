import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { Export, FileFacts, ImportEdge, Member, MemberKind } from '../../../domain/facts/facts.ts';
import { overexposedExport } from './rule.ts';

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
}

const facts = (path: string, { imports = [], exports = [], members = [], links = [] }: Code): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((edge) => ({ ...edge, from: path })),
  externals: [],
  unresolved: [],
  members: { members, links },
  functions: [],
  classes: [],
  chains: [],
  joins: [],
  routes: [],
  exports,
  mentions: [],
});

const yaml = `
project:
  ruleset: { rules: { overexposed-export: on } }
  modules:
    orders: { dir: orders }
    ui: { dir: ui }
    sdk: { dir: sdk, entry: index.ts }
    cli: { dir: cli, public: true }
    generated: { dir: generated, ruleset: { rules: { overexposed-export: off } } }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
`;

const run = (files: Record<string, Code>) => {
  const config = loadConfigData(parse(yaml), { builtins: { rules: [overexposedExport] } }).config;
  const project = { files: Object.entries(files).map(([path, code]) => facts(path, code)) };
  const paths = Object.keys(files);
  return checkModel(config, resolveModel(config, folders, paths), project, [overexposedExport]);
};

const keys = (files: Record<string, Code>) => run(files).map(({ key }) => key.replace('overexposed-export:', ''));

const order = 'orders/order.ts';
const page = 'ui/page.ts';
const test = 'orders/order.test.ts';
const usedInside: Code = {
  exports: [exported('total', order)],
  members: [member('total'), member('print')],
  links: [[1, 0]],
};

describe('overexposed-export', () => {
  it('reports an export only its own file uses, to stop exporting', () => {
    assert.deepEqual(run({ [order]: usedInside }), [
      {
        rule: 'overexposed-export',
        key: 'overexposed-export:orders/order.ts#total',
        file: order,
        line: 1,
        module: 'orders',
        value: 1,
        message: 'orders/order.ts exports total, but only orders/order.ts uses it. Stop exporting it.',
        details: { name: 'total' },
      },
    ]);
  });

  it('leaves an export nothing uses to dead-export', () => {
    assert.deepEqual(keys({ [order]: { ...usedInside, links: [] } }), []);
  });

  it('passes an export another file imports, in production or in tests', () => {
    for (const file of [page, test])
      assert.deepEqual(keys({ [order]: usedInside, [file]: { imports: [use(order, ['total'])] } }), []);
  });

  it('passes a type its own file uses, and judges a value that shares its name with a type as a value', () => {
    const type = [member('total', 'type'), member('print')];
    assert.deepEqual(keys({ [order]: { ...usedInside, members: type } }), []);
    const both: Code = { ...usedInside, members: [member('total', 'state'), ...type], links: [[2, 0]] };
    assert.deepEqual(keys({ [order]: both }), [`${order}#total`]);
  });

  it('finds a default export by its line', () => {
    const named: Code = {
      exports: [exported('default', order, 3)],
      members: [member('Order', 'class', 3), member('print', 'function', 9)],
      links: [[1, 0]],
    };
    assert.deepEqual(keys({ [order]: named }), [`${order}#default`]);
  });

  it('judges only where the rule is on', () => {
    assert.deepEqual(
      keys({ 'generated/api.ts': { ...usedInside, exports: [exported('total', 'generated/api.ts')] } }),
      [],
    );
  });
});
