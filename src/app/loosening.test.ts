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
  { id: 'module-size', defaults: { max: 1000 } },
  { id: 'file-cycle' },
  { id: 'module-cycle' },
  { id: 'module-dependencies', defaults: { max: 4, ignore: [] }, moduleOptions: ['ignore'] },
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
    { moduleOptions: { 'module-dependencies': ['ignore'] } },
  );
  return { config, model: resolveModel(config, folders, paths) };
};

const base = () => side('module-size: { max: 100 }, module-dependencies: { max: 2 }, file-cycle: on');

const found = (head: ReturnType<typeof side>) => loosenings(head, base(), rules).found;

describe('loosenings', () => {
  it('finds a raised number, at the project and every module it reaches', () => {
    assert.deepEqual(found(side('module-size: { max: 300 }, module-dependencies: { max: 2 }, file-cycle: on')), [
      { rule: 'module-size', module: '(project)', change: 'max 100 → 300' },
      { rule: 'module-size', module: 'domain', change: 'max 100 → 300' },
      { rule: 'module-size', module: 'ui', change: 'max 100 → 300' },
      { rule: 'module-size', module: 'ui/card', change: 'max 100 → 300' },
    ]);
  });

  it('finds a rule turned off, and an entry added to a list, where they apply', () => {
    const head = side(
      'module-size: { max: 100 }, module-dependencies: { max: 2 }, file-cycle: on',
      '\n      ruleset: { rules: { file-cycle: off, module-dependencies: { ignore: [domain] } } }',
    );
    assert.deepEqual(found(head), [
      { rule: 'file-cycle', module: 'ui', change: 'off' },
      { rule: 'file-cycle', module: 'ui/card', change: 'off' },
      { rule: 'module-dependencies', module: 'ui', change: 'ignore + domain' },
      { rule: 'module-dependencies', module: 'ui/card', change: 'ignore + domain' },
    ]);
  });

  it('passes a tightened setting, a rule turned on, and a module the base did not have', () => {
    const head = side('module-size: { max: 50 }, module-dependencies: { max: 2 }, file-cycle: on, module-cycle: on');
    assert.deepEqual(found(head), []);
    const empty = base();
    const narrower = loosenings(
      side('module-size: { max: 300 }'),
      { ...empty, model: { ...empty.model, modules: [], places: [] } },
      rules,
    );
    assert.deepEqual(narrower.found, []);
  });

  it("judges a loosened rule by the base's setting where it was loosened, and the head's elsewhere", () => {
    const head = side(
      'module-size: { max: 300 }, module-dependencies: { max: 5 }, file-cycle: on',
      '\n      ruleset: { rules: { module-dependencies: { max: 2 } } }',
    );
    const { strict } = loosenings(head, base(), rules);
    const ui = head.model.modules.find((module) => module.id === 'ui')!;
    const domain = head.model.modules.find((module) => module.id === 'domain')!;
    assert.deepEqual(strict.atModule(ui, 'module-size', { max: 1000 }).options, { max: 100 });
    assert.deepEqual(strict.atFile('ui/view.ts', 'module-size', { max: 1000 }).options, { max: 100 });
    assert.deepEqual(strict.atModule(ui, 'module-dependencies', { max: 4, ignore: [] }, ['ignore']).options, {
      max: 2,
      ignore: [],
    });
    assert.deepEqual(strict.atModule(domain, 'module-dependencies', { max: 4, ignore: [] }, ['ignore']).options, {
      max: 2,
      ignore: [],
    });
    assert.deepEqual(strict.atFile('domain/order.ts', 'file-cycle').on, true);
  });

  it('names every option a setting loosened, and only the entries a list gained', () => {
    const head = side(
      'module-size: { max: 100 }, module-dependencies: { max: 3, ignore: [domain, ui] }, file-cycle: on',
    );
    assert.deepEqual(found(head)[0], {
      rule: 'module-dependencies',
      module: '(project)',
      change: 'max 2 → 3, ignore + domain, ui',
    });
    const ignoring = side('module-dependencies: { ignore: [domain] }');
    assert.deepEqual(loosenings(head, ignoring, rules).found[0], {
      rule: 'module-dependencies',
      module: '(project)',
      change: 'ignore + ui',
    });
  });
});
