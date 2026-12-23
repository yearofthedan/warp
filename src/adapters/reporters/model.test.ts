import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../../domain/language/compile.ts';
import { resolveModel } from '../../domain/model/resolve.ts';
import { rulesOf } from '../../domain/settings/settings.ts';
import { modelJson, modelText } from './model.ts';

const paths = [
  'src/main.ts',
  'src/stray.ts',
  'src/card/card.dom.ts',
  'src/card/card.ts',
  'src/strings/en.ts',
  'lib/orders/list/list.ts',
];

const resolved = () => {
  const config = compileConfig(
    parse(`
project:
  ruleset: { rules: { file-cycle: on, max-lines: { max: 200 } } }
  modules:
    strings: { dir: src/strings }
    features: { dir: 'lib/orders/*' }
    components: { dir: 'src/*', archetype: component, ruleset: { rules: { max-lines: { max: 300 } } } }
    main: { files: src/main.ts }
archetypes:
  component:
    marker: '{name}.dom.ts'
    modules:
      logic: { files: '*.ts' }
      dom: { files: '{name}.dom.ts', ruleset: { rules: { file-cycle: off } } }
`),
  );
  const model = resolveModel(
    config,
    {
      folders: (dir) =>
        ({ '': ['lib', 'src'], lib: ['orders'], 'lib/orders': ['list'], src: ['card', 'empty', 'strings'] })[dir] ?? [],
      exists: (path) => paths.includes(path) || path === 'src/empty/empty.dom.ts',
    },
    paths,
  );
  return { config, model };
};

describe('modelText', () => {
  it('prints the module tree with each module, its archetype and captures, its files, and the loose files', () => {
    const { model } = resolved();
    assert.equal(
      modelText(model),
      [
        'project',
        '  loose: src/stray.ts',
        '  src/strings  strings: project.strings, 1 file',
        '  lib/orders/list  features: project.features {name=list}, 1 file',
        '  src/card  components: component {name=card}',
        '    src/card:logic  1 file',
        '    src/card:dom  1 file',
        '  src/empty  components: component {name=empty}',
        '  (project):main  1 file',
        '',
        '7 modules, 6 files, 1 loose.',
      ].join('\n'),
    );
  });
});

const described = () => {
  const config = compileConfig(
    parse(`
project:
  description: An order app
  modules:
    domain: { dir: src/domain, description: The model of an order }
    components: { dir: 'src/*', archetype: component }
    main: { files: src/main.ts, public: true, description: "Starts the app.\\nWires the adapters.\\n" }
archetypes:
  plain:
    modules: {}
  component:
    description: A view the page shows
    marker: '{name}.dom.ts'
    modules:
      dom: { files: '{name}.dom.ts', description: Draws it }
`),
  );
  const files = ['src/main.ts', 'src/domain/order.ts', 'src/card/card.dom.ts'];
  return resolveModel(
    config,
    {
      folders: (dir) => ({ '': ['src'], src: ['card', 'domain'] })[dir] ?? [],
      exists: (path) => files.includes(path),
    },
    files,
  );
};

describe('modelText with descriptions', () => {
  it('prints each description under its module, a line at a time, and each archetype description once', () => {
    assert.equal(
      modelText(described()),
      [
        'project',
        '  An order app',
        '  src/domain  domain: project.domain, 1 file',
        '    The model of an order',
        '  src/card  components: component {name=card}',
        '    src/card:dom  1 file',
        '      Draws it',
        '  (project):main  1 file, public',
        '    Starts the app.',
        '    Wires the adapters.',
        '',
        'Archetypes:',
        '  component',
        '    A view the page shows',
        '',
        '4 modules, 3 files, 0 loose.',
      ].join('\n'),
    );
  });
});

describe('modelText with rules', () => {
  it('lists what each module changes from the one above', () => {
    const { config, model } = resolved();
    const rules = rulesOf(config, model, [{ id: 'max-lines', defaults: { max: 100 } }, { id: 'file-cycle' }]);
    assert.equal(
      modelText(model, rules),
      [
        'project',
        '  rules: max-lines {"max":200}',
        '  loose: src/stray.ts',
        '  src/strings  strings: project.strings, 1 file',
        '  lib/orders/list  features: project.features {name=list}, 1 file',
        '  src/card  components: component {name=card}',
        '    rules: max-lines {"max":300}',
        '    src/card:logic  1 file',
        '    src/card:dom  1 file',
        '      rules: file-cycle off',
        '  src/empty  components: component {name=empty}',
        '    rules: max-lines {"max":300}',
        '  (project):main  1 file',
        '',
        '7 modules, 6 files, 1 loose.',
      ].join('\n'),
    );
  });
});

describe('modelJson', () => {
  it('gives each described module its description, and the archetypes by name', () => {
    const { project, modules, archetypes } = JSON.parse(modelJson(described()));
    const descriptionOf = (id: string) => modules.find((module: { id: string }) => module.id === id).description;
    assert.equal(project.description, 'An order app');
    assert.equal(descriptionOf('src/card:dom'), 'Draws it');
    assert.equal(descriptionOf('src/card'), undefined);
    assert.deepEqual(archetypes, { component: 'A view the page shows' });
  });

  it("gives each module's resolved rules when asked", () => {
    const { config, model } = resolved();
    const rules = rulesOf(config, model, [{ id: 'file-cycle' }]);
    const { project, modules } = JSON.parse(modelJson(model, rules));
    const rulesOfModule = (id: string) => modules.find((module: { id: string }) => module.id === id).rules;
    assert.deepEqual(project.rules, { 'file-cycle': {} });
    assert.deepEqual(rulesOfModule('src/card'), { 'file-cycle': {} });
    assert.deepEqual(rulesOfModule('src/card:dom'), { 'file-cycle': false });
  });

  it("lists the project's children and loose files, then every module with its kind, parent and children by id", () => {
    const { model } = resolved();
    const { project, modules } = JSON.parse(modelJson(model));
    assert.deepEqual(project, {
      children: ['src/strings', 'lib/orders/list', 'src/card', 'src/empty', '(project):main'],
      looseFiles: ['src/stray.ts'],
    });
    assert.deepEqual(modules[4], {
      id: 'src/card:dom',
      name: 'dom',
      kind: 'files',
      captures: { name: 'card' },
      parent: 'src/card',
      children: [],
      files: ['src/card/card.dom.ts'],
      looseFiles: [],
    });
  });
});
