import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { ClassFacts, Decorator, Export, FileFacts, Mention, Method } from '../../../domain/facts/facts.ts';
import { deadMethod } from './rule.ts';

const folders: Folders = {
  folders: (dir) => (dir === '' ? ['orders', 'ui', 'sdk', 'generated'] : []),
  exists: () => true,
};

const order = 'orders/order.ts';
const page = 'ui/page.ts';
const test = 'orders/order.test.ts';
const entry = 'sdk/index.ts';

interface Code {
  classes?: ClassFacts[];
  mentions?: Mention[];
  exports?: Export[];
}

const facts = (path: string, { classes = [], mentions = [], exports = [] }: Code): FileFacts => ({
  path,
  lines: 1,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes,
  chains: [],
  routes: [],
  joins: [],
  exports,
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

const yaml = (rule: string, orders: string) => `
project:
  ruleset: { rules: { dead-method: ${rule} } }
  modules:
    orders: { dir: orders, ruleset: { rules: { dead-method: ${orders} } } }
    ui: { dir: ui, modules: { kit: { dir: kit } } }
    sdk: { dir: sdk, entry: index.ts }
    generated: { dir: generated, ruleset: { rules: { dead-method: off } } }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
`;

const run = (files: Record<string, Code>, rule = 'on', orders = 'on') => {
  const { config } = loadConfigData(parse(yaml(rule, orders)), { builtins: { rules: [deadMethod] } });
  const project = { files: Object.entries(files).map(([path, found]) => facts(path, found)) };
  return checkModel(config, resolveModel(config, folders, Object.keys(files)), project, [deadMethod]);
};

const calledBy = (files: Record<string, Code>) =>
  run(files).map(({ details }) => (details as { calledBy: string }).calledBy);

describe('dead-method', () => {
  it('reports a public method whose name nothing mentions, to delete', () => {
    assert.deepEqual(run({ [order]: code, [page]: { mentions: [at(1, 'other')] } }), [
      {
        rule: 'dead-method',
        key: 'dead-method:orders/order.ts:Order#total',
        file: order,
        line: 12,
        module: 'orders',
        value: 1,
        message:
          'Order.total in orders/order.ts is public, but nothing calls it. Call it where it is meant to be used, or delete it.',
        details: { class: 'Order', name: 'total', calledBy: 'nothing' },
      },
    ]);
  });

  it('leaves a method only its own class calls to overexposed-method', () => {
    for (const line of [10, 12, 20]) assert.deepEqual(run({ [order]: { ...code, mentions: [at(line)] } }), []);
  });

  it('reports a method and its override when nothing calls either', () => {
    const special = orderClass({
      ...total,
      declaredBy: 'project',
      overrides: { file: order, name: 'Order', member: 'total' },
    });
    assert.deepEqual(calledBy({ [order]: code, [page]: { classes: [special] } }), ['nothing', 'nothing']);
  });

  it('reports a production method only tests call, to delete with its tests', () => {
    const [found] = run({ [order]: code, [test]: { mentions: [at(1)] } });
    assert.equal(
      found?.message,
      'Order.total in orders/order.ts is public, but only tests call it. Delete it with its tests.',
    );
    assert.deepEqual(calledBy({ [order]: code, [test]: { mentions: [at(1)] } }), ['tests']);
  });

  it('passes a method that tests and its own class call', () => {
    assert.deepEqual(run({ [order]: { ...code, mentions: [at(15)] }, [test]: { mentions: [at(1)] } }), []);
  });

  it('passes a method production code mentions outside the class, in its own file or another', () => {
    for (const line of [9, 21]) assert.deepEqual(run({ [order]: { ...code, mentions: [at(line)] } }), []);
    assert.deepEqual(run({ [order]: code, [page]: { mentions: [at(12)] } }), []);
  });

  it("judges test code's methods by any use", () => {
    assert.deepEqual(calledBy({ [test]: code }), ['nothing']);
    assert.deepEqual(run({ [test]: code, 'orders/other.test.ts': { mentions: [at(1)] } }), []);
  });

  it('names the type to change too when one in the project declares the method, and passes what a library declares', () => {
    const declared = (declaredBy: Method['declaredBy']) => ({ classes: [orderClass({ ...total, declaredBy })] });
    assert.equal(
      run({ [order]: declared('project') })[0]?.message,
      'Order.total in orders/order.ts is public, but nothing calls it. Call it where it is meant to be used, or delete it here and from the type Order extends or implements.',
    );
    assert.deepEqual(run({ [order]: declared('library') }), []);
  });

  it('passes methods of a class the project offers its own users', () => {
    const offered = (name: string, declared: string, line = 1): Code => ({
      exports: [{ name, line, declared: { file: order, name: declared } }],
    });
    assert.deepEqual(run({ [order]: code, [entry]: offered('Sale', 'Order') }), []);
    assert.deepEqual(calledBy({ [order]: code, [entry]: offered('Sale', 'Other') }), ['nothing']);
    const byDefault = { ...code, ...offered('default', 'default', 10) };
    assert.deepEqual(run({ [order]: byDefault, [entry]: offered('Order', 'default') }), []);
    assert.deepEqual(calledBy({ [order]: byDefault }), ['nothing']);
    assert.deepEqual(
      calledBy({ [order]: { ...code, ...offered('default', 'default', 30) }, [entry]: offered('Order', 'default') }),
      ['nothing'],
    );
  });

  it('passes names in ignore, and judges only where the rule is on', () => {
    assert.deepEqual(run({ [order]: code }, '{ ignore: [total] }'), []);
    assert.equal(run({ [order]: code }, '{ ignore: [other] }').length, 1);
    assert.deepEqual(run({ 'generated/api.ts': code }), []);
  });

  it('refuses options it does not know', () => {
    const at = 'project.ruleset.rules.dead-method';
    assert.throws(() => run({}, '{ max: 1 }'), { message: `${at}: unknown key max` });
    assert.throws(() => run({}, '{ max: 1, min: 2 }'), { message: `${at}: unknown key max, min` });
    for (const ignore of ['total', '[total, 1]'])
      assert.throws(() => run({}, `{ ignore: ${ignore} }`), {
        message: `${at}.ignore: expected a list of method names`,
      });
  });

  describe('ignoreDecorators', () => {
    const decorated = (...decorators: Decorator[]): Code => ({ classes: [orderClass({ ...total, decorators })] });
    const nest = (name: string): Decorator => ({ specifier: '@nest/common/http', name });
    const own = (file: string): Decorator => ({ file, name: 'Get' });
    const reported = (found: Decorator[], entries: string) =>
      run({ [order]: decorated(...found), [page]: {}, 'ui/kit/web.ts': {} }, `{ ignoreDecorators: [${entries}] }`)
        .length;

    it('passes a method with a listed decorator, by its package or the path imported', () => {
      assert.equal(reported([nest('Get')], "'npm:@nest/common#Get'"), 0);
      assert.equal(reported([nest('Get')], "'npm:@nest/common/http#Get'"), 0);
      assert.equal(reported([nest('UseGuards'), nest('Get')], "'npm:@nest/common#Get'"), 0);
    });

    it('reports one whose decorators are all others, or from elsewhere', () => {
      assert.equal(reported([], "'npm:@nest/common#Get'"), 1);
      assert.equal(reported([nest('UseGuards')], "'npm:@nest/common#Get'"), 1);
      for (const other of ['other', '@nest/comm']) assert.equal(reported([nest('Get')], `'npm:${other}#Get'`), 1);
      assert.equal(reported([own(page)], "'npm:@nest/common#Get'"), 1);
    });

    it('takes a decorator of the project by its module, and the modules inside it', () => {
      assert.equal(reported([own(page)], 'ui#Get'), 0);
      assert.equal(reported([own('ui/kit/web.ts')], 'ui#Get'), 0);
      assert.equal(reported([own(page)], 'orders#Get'), 1);
      assert.equal(reported([own('elsewhere.ts')], 'ui#Get'), 1);
    });

    it('is kept where a module sets only ignore, and leaves ignore as it was', () => {
      const files = { [order]: decorated(nest('Get')), [page]: code };
      const both = (project: string, orders: string) => run(files, project, orders).map(({ file }) => file);
      const get = "ignoreDecorators: ['npm:@nest/common#Get']";
      assert.deepEqual(both(`{ ${get} }`, '{ ignore: [other] }'), [page]);
      assert.deepEqual(both('{ ignore: [total] }', `{ ${get} }`), []);
      assert.deepEqual(both(`{ ${get} }`, '{ ignoreDecorators: [] }'), [order, page]);
    });

    it('accepts a package in a named ruleset, and refuses a module there', () => {
      const named = (entry: string) => () =>
        loadConfigData(
          parse(`
rulesets: { nest: { rules: { dead-method: { ignoreDecorators: ['${entry}'] } } } }
project: { ruleset: [nest], modules: { orders: { dir: orders } } }
`),
          { builtins: { rules: [deadMethod] } },
        );
      assert.doesNotThrow(named('npm:@nest/common#Get'));
      assert.throws(named('orders#Get'), /names modules, so it goes in a ruleset on the project/);
    });

    it('refuses an entry that is not one export of a package or a module', () => {
      const at = 'project.ruleset.rules.dead-method.ignoreDecorators';
      for (const entry of [
        'Get',
        'npm:@nest/common',
        'npm:@nest/common#*',
        'npm:@nest/*#Get',
        'npm:#Get',
        'ui#',
        '#Get',
      ])
        assert.throws(() => reported([], `'${entry}'`), {
          message: `${at}: '${entry}': name one export of a module or package, such as web#Get or npm:web#Get`,
        });
      assert.throws(() => reported([], 'nowhere#Get'), /no module or input called nowhere/);
      assert.throws(() => reported([], 'sdk.public#Get'), { message: /sdk\.public/ });
      assert.throws(() => run({}, '{ ignoreDecorators: Get }'), {
        message: `${at}: expected a list of decorators, such as web#Get`,
      });
    });
  });
});
