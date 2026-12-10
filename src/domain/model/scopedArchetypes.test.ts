import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../language/compile.ts';
import { ConfigError } from '../errors/configError.ts';
import { grantText, verdicts } from './reach.ts';
import { type Folders, resolveModel } from './resolve.ts';

const folders = (paths: readonly string[]): Folders => {
  const dirs = new Set(
    paths.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_, at, segments) => segments.slice(0, at + 1).join('/')),
    ),
  );
  const inside = (folder: string) => (path: string) =>
    path.startsWith(folder === '' ? '' : `${folder}/`) && !path.slice(folder.length && folder.length + 1).includes('/');
  return {
    folders: (folder) =>
      [...dirs]
        .filter(inside(folder))
        .map((path) => path.slice(path.lastIndexOf('/') + 1))
        .sort(),
    exists: (path) => paths.includes(path) || dirs.has(path),
  };
};

const failures = (yaml: string): string[] => {
  try {
    compileConfig(parse(yaml));
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    return error.message.split('\n');
  }
  assert.fail('expected a ConfigError');
};

const paths = ['src/strings/en.ts', 'src/ui/cart/cart.dom.ts', 'src/ui/cart/badge/badge.dom.ts', 'src/main.ts'];

const uiYaml = (other = '') => `
root:
  modules:
    strings: { dir: src/strings, exposes: all }
    ui:
      dir: src/ui
      dependencies: [strings]
      exposes: all
      provides: { look: [strings] }
      archetypes:
        component:
          marker: '{name}.dom.ts'
          requires: [strings]
          exposes: [render]
          provides: { look: [strings] }
          modules:
            sub: { dir: '*', archetype: component, dependencies: [look] }
            render: { files: '{name}.dom.ts', dependencies: [strings, sub.render], exposes: all }
      modules:
        cards: { dir: '*', archetype: component, dependencies: [look] }
    main: { files: src/main.ts, dependencies: [ui] }${other}
`;

describe('an archetype written under a module', () => {
  it('is used there and below, itself included, and reaches outside only through its requires', () => {
    const config = compileConfig(parse(uiYaml()));
    const model = resolveModel(config, folders(paths), paths);
    assert.deepEqual(
      model.modules.filter((module) => module.archetype === 'root.ui.archetypes.component').map((module) => module.id),
      ['src/ui/cart', 'src/ui/cart/badge'],
    );
    const found = verdicts(config, model).verdict('src/ui/cart/badge/badge.dom.ts', 'src/strings/en.ts')!;
    assert.ok(found.allowed);
    assert.equal(grantText(found.grant), 'render uses strings (input of src/ui/cart/badge = strings in (root))');
  });

  it('is out of scope beside the module it is written under', () => {
    assert.deepEqual(
      failures(uiYaml('\n    other: { dir: src/other, archetype: component, dependencies: [strings] }')),
      ['root.other.archetype: no archetype called component here; in scope: none'],
    );
  });

  it('names nothing of the module it is written under, so a name it uses comes through its requires', () => {
    assert.deepEqual(failures(uiYaml().replace('requires: [strings]', 'requires: []')), [
      "root.ui.archetypes.component.provides.look: 'strings': no module or input called strings here; in scope: render, sub. A module outside root.ui.archetypes.component comes in through root.ui.archetypes.component.requires",
      "root.ui.archetypes.component.render.dependencies: 'strings': no module or input called strings here; in scope: look, sub. A module outside root.ui.archetypes.component comes in through root.ui.archetypes.component.requires",
    ]);
  });

  it('refuses a name already in scope, a dotted name, and archetypes on a use', () => {
    assert.deepEqual(
      failures(`
root:
  modules:
    ui:
      dir: src/ui
      archetypes: { shell: { exposes: all }, 'a.b': { exposes: all } }
      modules:
        one: { dir: one, archetype: shell, archetypes: { more: { exposes: all } } }
archetypes:
  shell: { exposes: all }
`),
      [
        'root.ui.archetypes.shell: shell is called shell already, and is in scope here; give one another name',
        "root.ui.archetypes.a.b: an archetype's name has no dots, not 'a.b'",
        'root.ui.one.archetypes: shell defines what is inside; declare archetypes there',
      ],
    );
  });

  it('lists the archetypes in scope by name, and refuses test code a use or an archetype cannot declare', () => {
    assert.deepEqual(
      failures(`
root:
  modules:
    one: { dir: one, archetype: nope }
    two: { dir: two, archetype: zeta, test: { modules: { t: { files: '*.test.ts' } }, ruleset: { rules: {} } } }
archetypes:
  zeta: { exposes: all, test: { dependencies: [one] } }
  alpha: { exposes: all }
`),
      [
        "zeta.test.dependencies: fills an archetype's test.requires, where a module uses one",
        'root.one.archetype: no archetype called nope here; in scope: alpha, zeta',
        'root.two.test.modules: zeta defines its test code; declare modules there',
      ],
    );
  });

  it('may be written under another archetype, for its modules alone', () => {
    const config = compileConfig(
      parse(`
root:
  modules:
    ui: { dir: src/ui, archetype: shell }
archetypes:
  shell:
    exposes: all
    archetypes: { panel: { exposes: all } }
    modules:
      cart: { dir: cart, archetype: panel }
`),
    );
    assert.deepEqual(Object.keys(config.archetypes).sort(), ['root', 'shell', 'shell.archetypes.panel']);
  });
});
