import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { warp } from '../builtins/index.ts';
import { ConfigError } from '../domain/errors/configError.ts';
import { loadConfigData } from './load.ts';
import { type Folders, resolveModel } from '../domain/model/resolve.ts';
import { anyRuleOn, settings } from '../domain/settings/settings.ts';

const structure = `
project:
  modules:
    leaves: { dir: '*', archetype: leaf }
    core:
      dir: core
      modules:
        ports: { files: ports.ts }
archetypes:
  leaf:
    modules:
      src: { files: '*.ts' }
    test:
      modules:
        tests: { files: '*.test.ts' }
`;

const load = (yaml: string) => loadConfigData(parse(yaml), { builtins: warp }).config;

const failures = (yaml: string): string[] => {
  try {
    load(yaml);
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    return error.message.split('\n');
  }
  assert.fail('expected a ConfigError');
};

const folders = (all: readonly string[]): Folders => {
  const dirs = new Set(all.flatMap((path) => (path.includes('/') ? [path.slice(0, path.lastIndexOf('/'))] : [])));
  return {
    folders: (folder) => [...dirs].filter((dir) => dir.startsWith(folder === '' ? '' : `${folder}/`)).sort(),
    exists: (path) => all.includes(path) || dirs.has(path),
  };
};

const settingsAt = (yaml: string, files: readonly string[], id: string) => {
  const config = load(yaml);
  const settled = settings(config, resolveModel(config, folders(files), files));
  return Object.fromEntries(
    files.map((file) => {
      const { on, options } = settled.atFile(file, id);
      return [file, on ? options : 'off'];
    }),
  );
};

describe('rulesets', () => {
  it('bind where they are written: the project, a module, an archetype, a test block', () => {
    const config = load(`
project:
  ruleset: { extends: [warp:boundaries, warp:cohesion, warp:coupling], rules: { module-cycle: off } }
  modules:
    leaves: { dir: '*', archetype: leaf, ruleset: { rules: { file-cycle: off } } }
  test: { ruleset: { rules: { unrelated-statements: off } } }
archetypes:
  leaf:
    ruleset: { rules: { unrelated-file-parts: { maxLines: 300 } } }
    modules:
      src: { files: '*.ts', ruleset: { rules: off } }
`);
    assert.deepEqual(config.archetypes.project!.ruleset!.at(-1), { 'module-cycle': false });
    assert.equal(config.archetypes.project!.ruleset![0]!['file-cycle'], true);
    assert.deepEqual(config.archetypes.project!.testRuleset, [{ 'unrelated-statements': false }]);
    assert.deepEqual(config.archetypes.project!.modules[0]!.ruleset, [{ 'file-cycle': false }]);
    assert.deepEqual(config.archetypes.leaf!.ruleset, [{ 'unrelated-file-parts': { maxLines: 300 } }]);
    assert.deepEqual(config.archetypes.leaf!.modules[0]!.ruleset, [{ '*': false }]);
  });

  it('turn on each built-in rule in exactly one of the rulesets that turn rules on', () => {
    const on = (ruleset: string) =>
      Object.keys(
        load(structure.replace('project:\n', `project:\n  ruleset: [${ruleset}]\n`)).archetypes.project!.ruleset![0]!,
      );
    const classes = [
      'warp:boundaries',
      'warp:exposure',
      'warp:cohesion',
      'warp:cohesion:opinionated',
      'warp:coupling',
    ].map(on);
    assert.ok(classes.every((ids) => ids.length > 0));
    assert.deepEqual(classes.flat().toSorted(), warp.rules.map((rule) => rule.id).toSorted());
  });

  it('lay extends in order, then their own rules', () => {
    const config = load(`
project:
  ruleset:
    extends: [loose, strict]
    rules: { unrelated-file-parts: on, file-cycle: off, complex-function: { max: 12 } }
  modules: {}
rulesets:
  loose: { rules: { unrelated-file-parts: { maxLines: 300 }, file-cycle: on, complex-function: { max: 20 } } }
  strict: { rules: { unrelated-file-parts: { maxLines: 100 } } }
`);
    assert.deepEqual(config.archetypes.project!.ruleset, [
      { 'unrelated-file-parts': { maxLines: 300 }, 'file-cycle': true, 'complex-function': { max: 20 } },
      { 'unrelated-file-parts': { maxLines: 100 } },
      { 'unrelated-file-parts': true, 'file-cycle': false, 'complex-function': { max: 12 } },
    ]);
  });

  it('take a list as the rulesets to extend, with no rules of their own', () => {
    const config = load(`
project:
  ruleset: [lint]
  modules: {}
  test: { ruleset: [warp:boundaries, warp:cohesion, warp:coupling] }
rulesets:
  lint: [warp:boundaries, warp:cohesion, warp:coupling]
`);
    const layers = config.archetypes.project!.ruleset!;
    assert.equal(layers.length, 3);
    assert.deepEqual(config.archetypes.project!.testRuleset, layers);
  });

  it('take off as a ruleset that turns every rule off', () => {
    const config = load(
      'project: { modules: { gen: { files: gen.ts, ruleset: off } }, ruleset: [warp:boundaries, warp:cohesion, warp:coupling] }',
    );
    assert.deepEqual(config.archetypes.project!.modules[0]!.ruleset, [{ '*': false }]);
  });

  it('refuse a named ruleset nothing extends, an unknown base, a loop, and what is not a ruleset', () => {
    assert.deepEqual(
      failures(`
project:
  ruleset: { extends: [a, missing], only: {} }
  modules: {}
rulesets:
  a: { extends: [b] }
  b: { extends: [a] }
  idle: { rules: {} }
  plain: [on]
  'x:y': {}
`),
      [
        "rulesets.x:y: a name has no ':', which marks a plugin's ruleset",
        'project.ruleset: unknown key only; a ruleset takes extends, rules',
        'rulesets.b.extends: a extends b extends a, a loop',
        "project.ruleset.extends: 'missing' is no ruleset; extend warp:boundaries, warp:cohesion, warp:cohesion:opinionated, warp:coupling, warp:exposure, warp:toolkit, warp:wiring, warp:test, a, b, idle, plain",
        "rulesets.idle: nothing extends it; a named ruleset applies through a ruleset's extends",
        "rulesets.plain: nothing extends it; a named ruleset applies through a ruleset's extends",
      ],
    );
    assert.deepEqual(failures('project: { modules: {}, ruleset: on }\nrulesets: [x]\n'), [
      'rulesets: expected rulesets by name, { strict: { rules: {...} } }',
      'project.ruleset: expected a ruleset, off, [warp:boundaries] or { extends: [warp:boundaries], rules: {...} }',
    ]);
    assert.deepEqual(failures('project: { modules: {}, ruleset: [x] }'), [
      "project.ruleset.extends: 'x' is no ruleset; extend warp:boundaries, warp:cohesion, warp:cohesion:opinionated, warp:coupling, warp:exposure, warp:toolkit, warp:wiring, warp:test",
    ]);
  });

  it('refuse a rule warp does not have, and a setting that is not on, off or options', () => {
    assert.deepEqual(failures('project: { modules: {}, ruleset: { rules: { no-such-rule: on, file-cycle: 3 } } }'), [
      'project.ruleset.rules: no rule called no-such-rule',
      'project.ruleset.rules.file-cycle: expected on, off or options',
    ]);
  });

  it('give the new name of a rule that was renamed', () => {
    assert.deepEqual(failures('project: { modules: {}, ruleset: { rules: { module-size: { max: 9 } } } }'), [
      'project.ruleset.rules.module-size: this rule is now called oversized-module',
    ]);
  });

  it('give the new name of a ruleset that was renamed', () => {
    assert.deepEqual(failures('project: { modules: {}, ruleset: [warp:dead-code] }'), [
      'project.ruleset.extends: warp:dead-code is now called warp:exposure',
    ]);
  });

  it('knows when no rule is on anywhere', () => {
    const at = (ruleset: string) =>
      anyRuleOn(load(structure.replace('    core:', `    core:\n      ruleset: ${ruleset}`)));
    assert.equal(anyRuleOn(load(structure)), false);
    assert.equal(at('{ rules: { module-cycle: off } }'), false);
    assert.equal(at('{ rules: { module-cycle: on } }'), true);
    assert.equal(at('{ rules: { module-cycle: off, file-cycle: on } }'), true);
    assert.equal(at('{ extends: [warp:boundaries, warp:cohesion, warp:coupling] }'), true);
  });
});

describe('the cascade', () => {
  const files = ['a.ts', 'cart/x.ts', 'cart/x.test.ts', 'core/ports.ts', 'core/other.ts'];

  it('runs nothing where no ruleset reaches', () => {
    assert.deepEqual(settingsAt(structure, files, 'file-cycle'), {
      'a.ts': 'off',
      'cart/x.ts': 'off',
      'cart/x.test.ts': 'off',
      'core/ports.ts': 'off',
      'core/other.ts': 'off',
    });
  });

  it('passes a ruleset down to every module inside, each adding its own on top', () => {
    const yaml = structure
      .replace('project:\n', 'project:\n  ruleset: { rules: { unrelated-file-parts: { maxLines: 100 } } }\n')
      .replace('    core:\n', '    core:\n      ruleset: { rules: { unrelated-file-parts: { maxLines: 50 } } }\n')
      .replace(
        'ports: { files: ports.ts }',
        'ports: { files: ports.ts, ruleset: { rules: { unrelated-file-parts: off } } }',
      )
      .replace('  leaf:\n', '  leaf:\n    ruleset: { rules: { unrelated-file-parts: { maxLines: 300 } } }\n');
    assert.deepEqual(settingsAt(yaml, files, 'unrelated-file-parts'), {
      'a.ts': { maxLines: 100 },
      'cart/x.ts': { maxLines: 300 },
      'cart/x.test.ts': { maxLines: 300 },
      'core/ports.ts': 'off',
      'core/other.ts': { maxLines: 50 },
    });
  });

  it('applies a use of an archetype after the archetype itself', () => {
    const yaml = structure
      .replace('archetype: leaf }', 'archetype: leaf, ruleset: { rules: { file-cycle: off } } }')
      .replace('  leaf:\n', '  leaf:\n    ruleset: { rules: { file-cycle: on } }\n');
    assert.equal(settingsAt(yaml, files, 'file-cycle')['cart/x.ts'], 'off');
  });

  it('gives a test file every production ruleset down to its module, then every test ruleset down to it', () => {
    const yaml = `
project:
  ruleset: { rules: { unrelated-statements: { maxLines: 20 } } }
  test: { ruleset: { rules: { unrelated-statements: off } } }
  modules:
    leaves: { dir: '*', archetype: leaf }
archetypes:
  leaf:
    ruleset: { rules: { unrelated-statements: { maxLines: 10 } } }
    modules:
      src: { files: '*.ts' }
    test:
      ruleset: { rules: { unrelated-statements: on } }
      modules:
        tests: { files: '*.test.ts', ruleset: { rules: { unrelated-statements: { maxLines: 40 } } } }
`;
    const at = settingsAt(yaml, ['cart/x.ts', 'cart/x.test.ts'], 'unrelated-statements');
    assert.deepEqual(at, { 'cart/x.ts': { maxLines: 10 }, 'cart/x.test.ts': { maxLines: 40 } });
    const withoutOwn = yaml.replace(', ruleset: { rules: { unrelated-statements: { maxLines: 40 } } }', '');
    assert.deepEqual(settingsAt(withoutOwn, ['cart/x.test.ts'], 'unrelated-statements'), {
      'cart/x.test.ts': { maxLines: 10 },
    });
    const withoutLeaf = withoutOwn.replace('      ruleset: { rules: { unrelated-statements: on } }\n', '');
    assert.deepEqual(settingsAt(withoutLeaf, ['cart/x.test.ts'], 'unrelated-statements'), { 'cart/x.test.ts': 'off' });
  });

  it('resolves an option that names modules from where its ruleset is written, to the modules it names there', () => {
    const yaml = `
project:
  ruleset: { rules: { scattered-use: { ignore: [shared] } } }
  modules:
    shared: { dir: shared }
    icons: { dir: icons, ruleset: { rules: { scattered-use: { max: 3 } } } }
    ui:
      dir: ui
      ruleset: { rules: { scattered-use: { ignore: [icons, kit] } } }
      modules:
        kit: { files: 'kit*.ts' }
    pages: { dir: pages, archetype: page, dependencies: { strings: shared } }
archetypes:
  page:
    requires: [strings]
    ruleset: { rules: { scattered-use: { ignore: [strings] } } }
    modules:
      view: { files: '*.ts', dependencies: [strings] }
`;
    const config = load(yaml);
    const paths = ['shared/a.ts', 'icons/a.ts', 'ui/kit.ts', 'pages/a.ts'];
    const model = resolveModel(config, folders(paths), paths);
    const settled = settings(config, model);
    const ignore = (module: string) =>
      settled.atModule(
        model.places.find((at) => at.id === module)!,
        'scattered-use',
        {},
        ['ignore'],
      ).options.ignore;
    assert.deepEqual(
      ['(project)', 'icons', 'ui', 'pages'].map((module) => [module, ignore(module)]),
      [
        ['(project)', ['shared']],
        ['icons', ['shared']],
        ['ui', ['icons', 'ui:kit']],
        ['pages', ['shared']],
      ],
    );
  });

  it('refuses module names in a named ruleset, and a package or a surface', () => {
    assert.deepEqual(
      failures(`
rulesets:
  shared: { rules: { scattered-use: { ignore: [ui] } } }
project:
  ruleset: [shared]
  modules:
    ui: { dir: ui, exposes: [kit], modules: { kit: { dir: kit } }, ruleset: { rules: { module-cycle: on } } }
    app: { dir: app, ruleset: { rules: { scattered-use: { ignore: ['npm:zod', ui.kit] } } } }
`),
      [
        'rulesets.shared.rules.scattered-use.ignore: names modules, so it goes in a ruleset on the project, a module or an archetype',
        "project.app.ruleset.rules.scattered-use.ignore: 'npm:zod': name a module, not a package or a surface",
        "project.app.ruleset.rules.scattered-use.ignore: 'ui.kit': name a module, not a package or a surface",
      ],
    );
  });
});
