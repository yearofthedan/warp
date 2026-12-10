import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { Declared, FileFacts, Join } from '../../../domain/facts/facts.ts';
import { repeatedDerivation } from './rule.ts';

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

const catalog = 'domain/catalog.ts';
const sku = { file: catalog, name: 'Line', member: 'sku' };
const entrySku = { file: catalog, name: 'Bundle | Item', member: 'sku' };
const compare = (line: number, left: Declared = entrySku, right: Declared = sku): Join => ({
  line,
  kind: 'compare',
  left,
  right,
});

const facts = (path: string, joins: Join[] = [], imports: string[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((to) => ({ from: path, to, specifier: to, names: ['x'], typeOnly: true, line: 1 })),
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  joins,
  exports: [],
});

const yaml = (orders = '') => `
root:
  ruleset: { rules: { repeated-derivation: on } }
  modules:
    domain: { dir: domain, exposes: all }
    cart: { dir: cart, dependencies: [domain] }
    orders: { dir: orders, dependencies: [domain]${orders} }
    billing: { dir: billing, dependencies: [domain], exposes: all }
    shipping: { dir: shipping, exposes: all }
  test: { modules: { tests: { dir: tests, dependencies: [domain] } } }
`;

const run = (project: FileFacts[], orders = '') => {
  const config = loadConfigData(parse(yaml(orders)), { builtins: { rules: [repeatedDerivation] } }).config;
  const paths = project.map((file) => file.path);
  return checkModel(config, resolveModel(config, folders(paths), paths), { files: project }, [repeatedDerivation]);
};

const keys = (project: FileFacts[], orders?: string) => run(project, orders).map(({ key, value }) => [key, value]);

describe('repeated-derivation', () => {
  it("reports a join on one module's data that two other modules each make, once per module", () => {
    const project = [
      facts(catalog, [compare(9)]),
      facts('orders/orders.ts', [compare(6, sku, entrySku)]),
      facts('cart/cart.ts', [compare(4), compare(8)]),
      facts('cart/total.ts', [compare(2)]),
    ];
    assert.deepEqual(run(project), [
      {
        rule: 'repeated-derivation',
        key: 'repeated-derivation:compare:domain/catalog.ts#(Bundle | Item).sku=domain/catalog.ts#Line.sku',
        file: 'cart/cart.ts',
        line: 4,
        module: 'cart',
        value: 2,
        limit: 1,
        message:
          '2 modules each match (Bundle | Item).sku against Line.sku: cart and orders. They each do the same ' +
          "coordination of domain's data by hand, so each must change when it does, and the copies can drift apart. " +
          'domain should offer it, as a function or a field that holds the answer, for each to call.',
        sites: [
          { file: 'cart/cart.ts', line: 4 },
          { file: 'orders/orders.ts', line: 6 },
        ],
        parts: ['cart', 'orders'],
        details: {
          owners: ['domain'],
          offeredBy: 'domain',
          kind: 'compare',
          left: entrySku,
          right: sku,
          modules: [
            { module: 'orders', sites: [{ file: 'orders/orders.ts', line: 6 }] },
            {
              module: 'cart',
              sites: [
                { file: 'cart/cart.ts', line: 4 },
                { file: 'cart/cart.ts', line: 8 },
                { file: 'cart/total.ts', line: 2 },
              ],
            },
          ],
        },
      },
    ]);
  });

  it('tells a key lookup from a comparison of the same two fields', () => {
    const lookup: Join = {
      line: 3,
      kind: 'key',
      left: { file: catalog, name: 'Stock', member: 'levels' },
      right: sku,
    };
    const project = [facts(catalog), facts('cart/cart.ts', [lookup]), facts('orders/orders.ts', [lookup, compare(5)])];
    assert.deepEqual(keys(project), [
      ['repeated-derivation:key:domain/catalog.ts#Stock.levels=domain/catalog.ts#Line.sku', 2],
    ]);
    assert.match(run(project)[0]!.message, /^2 modules each look up Stock\.levels by Line\.sku/);
  });

  it("leaves out a join made in one module, on the reader's own data, or in test code", () => {
    const own = { file: 'cart/line.ts', name: 'CartLine', member: 'sku' };
    const fake = { file: 'tests/fake.ts', name: 'Fake', member: 'sku' };
    const project = [
      facts(catalog),
      facts('cart/line.ts'),
      facts('cart/cart.ts', [compare(1), compare(2, own, sku)]),
      facts('orders/orders.ts', [compare(2, own, sku)]),
      facts('tests/cart.ts', [compare(1)]),
      facts('tests/fake.ts'),
      facts('cart/faked.ts', [compare(6, fake, { ...fake, member: 'id' })]),
      facts('orders/faked.ts', [compare(6, fake, { ...fake, member: 'id' })]),
      facts('orders/fixture.ts', [compare(1, { file: 'tests/cart.ts', name: 'Fake', member: 'sku' }, sku)]),
      facts('cart/fixture.ts', [compare(1, { file: 'tests/cart.ts', name: 'Fake', member: 'sku' }, sku)]),
    ];
    assert.deepEqual(keys(project), []);
  });

  it('has the owner that depends on the other offer a join across two modules, else one that depends on both', () => {
    const billed = { file: 'billing/bill.ts', name: 'Bill', member: 'sku' };
    const project = (imports: string[]) => [
      facts(catalog),
      facts('billing/bill.ts', [], imports),
      facts('cart/cart.ts', [compare(3, sku, billed)]),
      facts('orders/orders.ts', [compare(3, billed, sku)]),
    ];
    const [depending] = run(project([catalog]));
    assert.match(depending!.message, /coordination of billing's and domain's data by hand/);
    assert.match(depending!.message, /billing, which already depends on domain, should offer it,/);
    assert.deepEqual(depending!.details, {
      owners: ['billing', 'domain'],
      offeredBy: 'billing',
      kind: 'compare',
      left: billed,
      right: sku,
      modules: [
        { module: 'cart', sites: [{ file: 'cart/cart.ts', line: 3 }] },
        { module: 'orders', sites: [{ file: 'orders/orders.ts', line: 3 }] },
      ],
    });
    const [neither] = run(project([]));
    assert.match(neither!.message, /A module that depends on both billing and domain should offer it,/);
    assert.equal((neither!.details as { offeredBy?: string }).offeredBy, undefined);
  });

  it('has the right-hand owner offer a join when it is the one that depends on the other', () => {
    const shipped = { file: 'shipping/ship.ts', name: 'Ship', member: 'sku' };
    const project = [
      facts(catalog),
      facts('shipping/ship.ts', [], [catalog]),
      facts('cart/cart.ts', [compare(3, sku, shipped)]),
      facts('orders/orders.ts', [compare(3, shipped, sku)]),
    ];
    assert.match(run(project)[0]!.message, /shipping, which already depends on domain, should offer it,/);
  });

  it('counts only the modules where the rule is on', () => {
    const project = [facts(catalog), facts('cart/cart.ts', [compare(1)]), facts('orders/orders.ts', [compare(1)])];
    assert.equal(keys(project).length, 1);
    assert.deepEqual(keys(project, ', ruleset: { rules: { repeated-derivation: off } }'), []);
  });
});
