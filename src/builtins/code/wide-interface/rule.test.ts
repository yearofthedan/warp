import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { Chain, FileFacts, ImportEdge } from '../../../domain/facts/facts.ts';
import { wideInterface } from './rule.ts';

const folders = (paths: readonly string[]): Folders => {
  const dirs = new Set(
    paths.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_, at, all) => all.slice(0, at + 1).join('/')),
    ),
  );
  return {
    folders: (folder) =>
      [...dirs]
        .filter((path) => path.slice(0, path.lastIndexOf('/') + 1) === (folder === '' ? '' : `${folder}/`))
        .map((path) => path.slice(path.lastIndexOf('/') + 1))
        .sort(),
    exists: (path) => paths.includes(path) || dirs.has(path),
  };
};

const use = (to: string, names: string[], typeOnly = false, reExport = false): ImportEdge => ({
  from: '',
  to,
  specifier: to,
  names,
  typeOnly,
  line: 1,
  ...(reExport ? { reExport } : {}),
});

const throughNamespace = (file: string, name: string, root = file): Chain => ({
  line: 1,
  root: { file: root, name: '*' },
  hops: [{ file, name }],
  call: true,
});

const facts = (path: string, imports: ImportEdge[] = [], chains: Chain[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((edge) => ({ ...edge, from: path })),
  externals: [],
  unresolved: [],
  members: { members: [{ name: 'cancel', kind: 'function', line: 4, endLine: 6 }], links: [] },
  functions: [],
  classes: [],
  chains,
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const yaml = (model: string) => `
project:
  ruleset: { rules: { wide-interface: { max: 2 } } }
  modules:
    domain:
      dir: domain
      modules:
        model: { dir: model${model} }
        rules: { dir: rules, dependencies: [model] }
    app: { dir: app, dependencies: [domain] }
  test: { modules: { tests: { files: '**/*.test.ts' } } }
`;

const project = [
  facts('domain/kernel.ts'),
  facts('domain/model/order.ts'),
  facts('domain/model/price.ts'),
  facts('domain/model/order.test.ts'),
  facts('domain/rules/rule.ts', [
    use('domain/model/order.ts', ['Order', 'cancel']),
    use('domain/model/price.ts', ['Price', 'round'], true),
    use('domain/model/price.ts', ['Currency'], false, true),
    use('domain/kernel.ts', ['shared']),
  ]),
  facts('app/main.ts', [
    use('domain/model/order.ts', ['cancel', '*']),
    use('domain/model/order.ts', ['Order'], true),
    use('domain/model/price.ts', ['Rate'], true),
    use('domain/rules/rule.ts', ['run']),
    use('domain/kernel.ts', ['load', 'save']),
    use('domain/kernel.ts', ['Id'], true),
    use('domain/model/order.test.ts', ['fixture']),
  ]),
  facts('e2e.test.ts', [use('domain/model/order.ts', ['refund'])]),
];

const withChains = (chains: Record<string, Chain[]>) =>
  project.map((file) => (chains[file.path] ? { ...file, chains: chains[file.path]! } : file));

const run = (model = '', files = project) => {
  const config = loadConfigData(parse(yaml(model))).config;
  const paths = project.map((file) => file.path);
  return checkModel(config, resolveModel(config, folders(paths), paths), { files }, [wideInterface]);
};

describe('wide-interface', () => {
  it('counts the names, values and types, that modules outside each module import from the files it owns', () => {
    assert.deepEqual(run(), [
      {
        rule: 'wide-interface',
        key: 'wide-interface:domain',
        file: 'domain/kernel.ts',
        line: 1,
        module: 'domain',
        value: 3,
        limit: 2,
        message:
          'domain offers 3 names that other modules use (2 values, 1 type). Its limit here is 2. ' +
          'Other modules may import every file it owns: split it, or give it an exposes that lists fewer.',
        details: {
          module: 'domain',
          values: 2,
          types: 1,
          files: [{ file: 'domain/kernel.ts', names: ['Id', 'load', 'save'] }],
        },
      },
      {
        rule: 'wide-interface',
        key: 'wide-interface:domain/model',
        file: 'domain/model/price.ts',
        line: 1,
        module: 'domain/model',
        value: 5,
        limit: 2,
        message:
          'domain/model offers 5 names that other modules use (2 values, 3 types). Its limit here is 2. ' +
          'Other modules may import every file it owns: split it, or give it an exposes that lists fewer.',
        details: {
          module: 'domain/model',
          values: 2,
          types: 3,
          files: [
            { file: 'domain/model/order.ts', names: ['cancel', 'Order'] },
            { file: 'domain/model/price.ts', names: ['Price', 'Rate', 'round'] },
          ],
        },
      },
    ]);
  });

  it('judges each module against its own ruleset', () => {
    assert.deepEqual(
      run(', ruleset: { rules: { wide-interface: { max: 5 } } }').map(({ key }) => key),
      ['wide-interface:domain'],
    );
    assert.deepEqual(
      run(', ruleset: { rules: { wide-interface: off } }').map(({ key }) => key),
      ['wide-interface:domain'],
    );
  });

  it('counts the first member used through a namespace import as a value, by its declaring file', () => {
    const price = 'domain/model/price.ts';
    const order = 'domain/model/order.ts';
    const files = withChains({
      'app/main.ts': [
        throughNamespace(price, 'convert'),
        throughNamespace(order, 'cancel'),
        {
          line: 2,
          root: { file: price, name: 'Rate' },
          hops: [{ file: price, name: 'Rate', member: 'x' }],
          call: false,
        },
        { line: 3, hops: [{ file: price, name: 'Price', member: 'add' }], call: true },
        { line: 4, root: { file: order, name: '*' }, hops: [], call: false },
      ],
      'domain/rules/rule.ts': [throughNamespace(price, 'format', 'domain/model/index.ts')],
      'e2e.test.ts': [throughNamespace(price, 'refundAll')],
    });
    assert.deepEqual(
      run('', files).map(({ details }) => details),
      [
        {
          module: 'domain',
          values: 2,
          types: 1,
          files: [{ file: 'domain/kernel.ts', names: ['Id', 'load', 'save'] }],
        },
        {
          module: 'domain/model',
          values: 4,
          types: 3,
          files: [
            { file: order, names: ['cancel', 'Order'] },
            { file: price, names: ['convert', 'format', 'Price', 'Rate', 'round'] },
          ],
        },
      ],
    );
  });

  it('asks a module that names its surface for a smaller one, without calling it open', () => {
    const [, model] = run(', exposes: { files: [order.ts, price.ts] }');
    assert.match(model!.message, /Its limit here is 2\. Split it, or give it a smaller front\.$/);
  });
});
