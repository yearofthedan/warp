import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { ClassFacts, FileFacts, Mention, Method } from '../../../domain/facts/facts.ts';
import { overexposedMethod } from './rule.ts';

const folders: Folders = {
  folders: (dir) => (dir === '' ? ['orders', 'ui', 'sdk', 'generated'] : []),
  exists: () => true,
};

const order = 'orders/order.ts';
const page = 'ui/page.ts';
const test = 'orders/order.test.ts';

interface Code {
  classes?: ClassFacts[];
  mentions?: Mention[];
}

const facts = (path: string, { classes = [], mentions = [] }: Code): FileFacts => ({
  path,
  lines: 1,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes,
  chains: [],
  joins: [],
  routes: [],
  exports: [],
  mentions,
});

const orderClass = (...methods: Method[]): ClassFacts => ({
  name: 'Order',
  line: 10,
  endLine: 20,
  lines: 11,
  members: { members: [], links: [] },
  methods,
});

const total: Method = { name: 'total', line: 12 };
const code: Code = { classes: [orderClass(total)] };
const at = (line: number, name = 'total'): Mention => ({ name, line });

const yaml = (rule: string) => `
project:
  ruleset: { rules: { overexposed-method: ${rule} } }
  modules:
    orders: { dir: orders }
    ui: { dir: ui }
    sdk: { dir: sdk, entry: index.ts }
    generated: { dir: generated, ruleset: { rules: { overexposed-method: off } } }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
`;

const run = (files: Record<string, Code>, rule = 'on') => {
  const { config } = loadConfigData(parse(yaml(rule)), { builtins: { rules: [overexposedMethod] } });
  const project = { files: Object.entries(files).map(([path, found]) => facts(path, found)) };
  return checkModel(config, resolveModel(config, folders, Object.keys(files)), project, [overexposedMethod]);
};

const calledInside: Code = { ...code, mentions: [at(15)] };

describe('overexposed-method', () => {
  it('reports a method only its own class calls, to make private', () => {
    assert.deepEqual(run({ [order]: calledInside }), [
      {
        rule: 'overexposed-method',
        key: 'overexposed-method:orders/order.ts:Order#total',
        file: order,
        line: 12,
        module: 'orders',
        value: 1,
        message: 'Order.total in orders/order.ts is public, but only Order itself calls it. Make it private.',
        details: { class: 'Order', name: 'total' },
      },
    ]);
  });

  describe('when a class in the project overrides the method', () => {
    const special = (member = 'total', file = order): Code => ({
      classes: [
        {
          ...orderClass({ ...total, declaredBy: 'project', overrides: { file, name: 'Order', member } }),
          name: 'SpecialOrder',
        },
      ],
    });
    const advice = (files: Record<string, Code>) => run(files).map(({ message }) => message);

    it('says to make it protected when only its own class calls it', () => {
      assert.deepEqual(advice({ [order]: calledInside, [page]: special() }), [
        'Order.total in orders/order.ts is public, but only Order itself calls it, and a subclass overrides it. Make it protected.',
      ]);
    });

    it('says to take it off the type its class extends too', () => {
      const middle: Code = { classes: [orderClass({ ...total, declaredBy: 'project' })], mentions: [at(15)] };
      assert.match(
        advice({ [order]: middle, [page]: special() })[0]!,
        /Make it protected, and take it off the type Order extends or implements\.$/,
      );
    });

    it('says to make it private when the override is of another method or class', () => {
      for (const other of [special('cancel'), special('total', page)])
        assert.match(advice({ [order]: calledInside, [page]: other })[0]!, /Make it private\.$/);
    });
  });

  it('counts a call as inside the class from its first line to its last', () => {
    for (const line of [10, 20]) assert.equal(run({ [order]: { ...code, mentions: [at(line)] } }).length, 1);
    for (const line of [9, 21]) assert.deepEqual(run({ [order]: { ...code, mentions: [at(15), at(line)] } }), []);
  });

  it('leaves a method nothing calls to dead-method', () => {
    assert.deepEqual(run({ [order]: code }), []);
  });

  it('passes a method that other code calls, in production or in tests', () => {
    for (const file of [page, test])
      assert.deepEqual(run({ [order]: calledInside, [file]: { mentions: [at(1)] } }), []);
  });

  it('passes names in ignore, and judges only where the rule is on', () => {
    assert.deepEqual(run({ [order]: calledInside }, '{ ignore: [total] }'), []);
    assert.equal(run({ [order]: calledInside }, '{ ignore: [other] }').length, 1);
    assert.deepEqual(run({ 'generated/api.ts': calledInside }), []);
  });

  it('passes a method with a decorator in ignoreDecorators', () => {
    const decorators = [{ specifier: 'web', name: 'Get' }];
    const files = { [order]: { ...calledInside, classes: [orderClass({ ...total, decorators })] } };
    assert.deepEqual(run(files, "{ ignoreDecorators: ['npm:web#Get'] }"), []);
    assert.equal(run(files, "{ ignoreDecorators: ['npm:web#Post'] }").length, 1);
  });
});
