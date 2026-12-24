import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../domain/language/compile.ts';
import { loosenings } from './loosening.ts';
import { type Folders, resolveModel } from '../domain/model/resolve.ts';

const paths = ['ui/view.ts', 'ui/card/card.ts', 'domain/order.ts'];

const folders: Folders = {
  folders: (folder) => ({ '': ['domain', 'ui'], ui: ['card'] })[folder] ?? [],
  exists: (path) => paths.includes(path) || ['ui', 'ui/card', 'domain'].includes(path),
};

const rules = [
  { id: 'oversized-module', defaults: { max: 1000 } },
  { id: 'file-cycle' },
  { id: 'module-cycle' },
  { id: 'too-many-dependencies', defaults: { max: 4, ignore: [] }, moduleOptions: ['ignore'] },
  { id: 'dead-method', defaults: { ignoreDecorators: [] }, exportOptions: ['ignoreDecorators'] },
];

const side = (rules: string, ui = '') => {
  const config = compileConfig(
    parse(`
project:
  ruleset: { rules: { ${rules} } }
  modules:
    domain: { dir: domain }
    ui:
      dir: ui
      dependencies: [domain]${ui}
      modules: { card: { dir: card } }
`),
    {
      moduleOptions: { 'too-many-dependencies': ['ignore'] },
      exportOptions: { 'dead-method': ['ignoreDecorators'] },
    },
  );
  return { config, model: resolveModel(config, folders, paths) };
};

const base = () => side('oversized-module: { max: 100 }, too-many-dependencies: { max: 2 }, file-cycle: on');

const found = (head: ReturnType<typeof side>) => loosenings(head, base(), rules).found;

describe('loosenings', () => {
  it('finds a raised number, at the project and every module it reaches', () => {
    assert.deepEqual(found(side('oversized-module: { max: 300 }, too-many-dependencies: { max: 2 }, file-cycle: on')), [
      { rule: 'oversized-module', module: '(project)', change: 'max 100 → 300' },
      { rule: 'oversized-module', module: 'domain', change: 'max 100 → 300' },
      { rule: 'oversized-module', module: 'ui', change: 'max 100 → 300' },
      { rule: 'oversized-module', module: 'ui/card', change: 'max 100 → 300' },
    ]);
  });

  it('finds a decorator added to a list, by the module or package it comes from', () => {
    const withList = (entries: string) =>
      side('file-cycle: on', `\n      ruleset: { rules: { dead-method: { ignoreDecorators: [${entries}] } } }`);
    assert.deepEqual(
      loosenings(withList("'npm:web#Get', 'domain#Get'"), withList("'npm:web#Get'"), rules).found.map(
        ({ module, change }) => [module, change],
      ),
      [
        ['ui', 'ignoreDecorators + domain#Get'],
        ['ui/card', 'ignoreDecorators + domain#Get'],
      ],
    );
  });

  it('finds a rule turned off, and an entry added to a list, where they apply', () => {
    const head = side(
      'oversized-module: { max: 100 }, too-many-dependencies: { max: 2 }, file-cycle: on',
      '\n      ruleset: { rules: { file-cycle: off, too-many-dependencies: { ignore: [domain] } } }',
    );
    assert.deepEqual(found(head), [
      { rule: 'file-cycle', module: 'ui', change: 'off' },
      { rule: 'file-cycle', module: 'ui/card', change: 'off' },
      { rule: 'too-many-dependencies', module: 'ui', change: 'ignore + domain' },
      { rule: 'too-many-dependencies', module: 'ui/card', change: 'ignore + domain' },
    ]);
  });

  it('passes a tightened setting, a rule turned on, and a module the base did not have', () => {
    const head = side(
      'oversized-module: { max: 50 }, too-many-dependencies: { max: 2 }, file-cycle: on, module-cycle: on',
    );
    assert.deepEqual(found(head), []);
    const empty = base();
    const narrower = loosenings(
      side('oversized-module: { max: 300 }'),
      { ...empty, model: { ...empty.model, modules: [], places: [] } },
      rules,
    );
    assert.deepEqual(narrower.found, []);
  });

  it("judges a loosened rule by the base's setting where it was loosened, and the head's elsewhere", () => {
    const head = side(
      'oversized-module: { max: 300 }, too-many-dependencies: { max: 5 }, file-cycle: on',
      '\n      ruleset: { rules: { too-many-dependencies: { max: 2 } } }',
    );
    const { strict } = loosenings(head, base(), rules);
    const ui = head.model.modules.find((module) => module.id === 'ui')!;
    const domain = head.model.modules.find((module) => module.id === 'domain')!;
    assert.deepEqual(strict.atModule(ui, 'oversized-module', { max: 1000 }).options, { max: 100 });
    assert.deepEqual(strict.atFile('ui/view.ts', 'oversized-module', { max: 1000 }).options, { max: 100 });
    assert.deepEqual(strict.atModule(ui, 'too-many-dependencies', { max: 4, ignore: [] }, ['ignore']).options, {
      max: 2,
      ignore: [],
    });
    assert.deepEqual(strict.atModule(domain, 'too-many-dependencies', { max: 4, ignore: [] }, ['ignore']).options, {
      max: 2,
      ignore: [],
    });
    assert.deepEqual(strict.atFile('domain/order.ts', 'file-cycle').on, true);
  });

  it('names every option a setting loosened, and only the entries a list gained', () => {
    const head = side(
      'oversized-module: { max: 100 }, too-many-dependencies: { max: 3, ignore: [domain, ui] }, file-cycle: on',
    );
    assert.deepEqual(found(head)[0], {
      rule: 'too-many-dependencies',
      module: '(project)',
      change: 'max 2 → 3, ignore + domain, ui',
    });
    const ignoring = side('too-many-dependencies: { ignore: [domain] }');
    assert.deepEqual(loosenings(head, ignoring, rules).found[0], {
      rule: 'too-many-dependencies',
      module: '(project)',
      change: 'ignore + ui',
    });
  });
});
