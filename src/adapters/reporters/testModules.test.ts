import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../../domain/language/compile.ts';
import { verdicts } from '../../domain/model/reach.ts';
import { grantText } from '../../testing/grantText.ts';
import { type Folders, resolveModel } from '../../domain/model/resolve.ts';
import { modelJson, modelText } from './model.ts';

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

const paths = [
  'e2e/flow.test.ts',
  'e2e/steps.ts',
  'src/main.ts',
  'src/domain/order.ts',
  'src/domain/order.test.ts',
  'src/seed/orders.ts',
  'src/a/a.ts',
  'src/a/a.dom.ts',
  'src/a/a.test.ts',
  'src/a/a.dsl.ts',
  'src/a/b/b.ts',
  'src/a/b/b.dom.ts',
  'src/a/b/b.test.ts',
  'src/a/b/b.dsl.ts',
  'src/a/b/b.fixture.ts',
];

const load = (yaml: string) => {
  const raw = parse(yaml);
  return compileConfig(raw);
};

const shopYaml = `
project:
  modules:
    domain:
      dir: src/domain
      test: { modules: { tests: { files: '*.test.ts' } } }
    cards: { dir: 'src/*', archetype: card, dependencies: [domain] }
    main: { files: src/main.ts, dependencies: [cards.render] }
  test:
    provides: { testing: [seed, npm:vitest] }
    modules:
      seed: { dir: src/seed, dependencies: [domain] }
      e2e: { dir: e2e }
archetypes:
  card:
    marker: '{name}.dom.ts'
    requires: [domain]
    exposes: [render]
    modules:
      sub: { dir: '*', archetype: card, dependencies: [domain] }
      logic: { files: '*.ts', dependencies: [domain] }
      render: { files: '{name}.dom.ts' }
    test:
      exposes: [dsl]
      modules:
        dsl: { files: '*.dsl.ts' }
        fixture: { files: '*.fixture.ts' }
        tests: { files: '*.test.ts', dependencies: [dsl, fixture, sub.dsl] }
`;

const shop = () => {
  const config = load(shopYaml);
  const model = resolveModel(config, folders(paths), paths);
  const judge = verdicts(config, model);
  const verdict = (from: string, to: string): string => {
    const found = judge.verdict(from, to)!;
    if (found.allowed) return `allowed: ${grantText(found.grant)}`;
    return found.reason === 'private' ? `private to ${found.hiddenBy.id}` : found.reason;
  };
  return { config, model, judge, verdict };
};

describe('test modules', () => {
  it('are listed in warp model under the module that declares them', () => {
    const { model } = shop();
    assert.equal(
      modelText(model),
      [
        'project',
        '  src/domain  domain: project.domain, 1 file',
        '    src/domain:tests  1 test file',
        '  src/a  cards: card {name=a}',
        '    src/a/b  sub: card {name=b}',
        '      src/a/b:logic  1 file',
        '      src/a/b:render  1 file',
        '      src/a/b:dsl  1 test file',
        '      src/a/b:fixture  1 test file',
        '      src/a/b:tests  1 test file',
        '    src/a:logic  1 file',
        '    src/a:render  1 file',
        '    src/a:dsl  1 test file',
        '    src/a:tests  1 test file',
        '  (project):main  1 file',
        '  src/seed  seed: project.seed, 1 test file',
        '  e2e  e2e: project.e2e, 2 test files',
        '',
        '16 modules, 6 files, 9 test files, 0 loose.',
      ].join('\n'),
    );
  });
});

describe('test modules with modules inside', () => {
  const tree = [
    'src/main.ts',
    'src/domain/order.ts',
    'src/domain/order.test.ts',
    'test-helpers/setup.ts',
    'test-helpers/setup.test.ts',
    'test-helpers/order.fixture.ts',
    'test-helpers/clock.ts',
    'test-helpers/drivers/order.driver.ts',
    'e2e/checkout.dsl.ts',
    'e2e/checkout.test.ts',
  ];

  const site = () => {
    const config = load(
      `
project:
  modules:
    domain: { dir: src/domain }
    main: { files: src/main.ts, dependencies: [domain] }
  test:
    provides: { testing: [helpers.drivers, npm:vitest] }
    modules:
      helpers: { dir: test-helpers, archetype: kit }
      e2e: { dir: e2e, modules: { journeys: { files: '*.dsl.ts' } } }
      tests: { files: '**/*.test.ts', dependencies: [helpers] }
archetypes:
  kit:
    test:
      exposes: [drivers]
      modules:
        fixtures: { files: '*.fixture.ts' }
        clock: { files: clock.ts }
        drivers: { dir: drivers, dependencies: [fixtures] }
`,
    );
    const model = resolveModel(config, folders(tree), tree);
    const judge = verdicts(config, model);
    const verdict = (from: string, to: string): string => {
      const found = judge.verdict(from, to)!;
      return found.allowed ? `allowed: ${grantText(found.grant)}` : found.reason;
    };
    return { config, model, verdict };
  };

  it('are listed in warp model as folders', () => {
    const { model } = site();
    assert.equal(
      modelText(model),
      [
        'project',
        '  src/domain  domain: project.domain, 1 file',
        '  (project):main  1 file',
        '  test-helpers  helpers: kit {name=test-helpers}, 2 test files',
        '    test-helpers:fixtures  1 test file',
        '    test-helpers:clock  1 test file',
        '    test-helpers/drivers  drivers: kit.drivers {name=test-helpers}, 1 test file',
        '  e2e  e2e: project.e2e, 1 test file',
        '    e2e:journeys  1 test file',
        '  (project):tests  1 test file',
        '',
        '9 modules, 2 files, 8 test files, 0 loose.',
      ].join('\n'),
    );
  });

  it('names the lines an inherited test module comes from', () => {
    const files = ['a/a.test.ts', 'b/b.test.ts', 'c/c.test.ts'];
    const config = load(`
project:
  modules:
    a: { dir: a }
    b: { dir: b, test: { modules: { unit: { dependencies: [npm:pg] } } } }
    c: { dir: c, test: { modules: { unit: { files: '*.test.ts' } } } }
  test: { modules: { unit: { inherited: true, files: '**/*.test.ts', of: [self] } } }
`);
    const model = resolveModel(config, folders(files), files);
    assert.deepEqual(
      modelText(model)
        .split('\n')
        .filter((line) => line.includes(':unit'))
        .map((line) => line.trim()),
      [
        'a:unit  1 test file, from project.unit',
        'b:unit  1 test file, from project.unit + project.b.unit',
        'c:unit  1 test file',
      ],
    );
    const { modules } = JSON.parse(modelJson(model));
    const inheritedBy = (id: string) => modules.find((module: { id: string }) => module.id === id).inherited;
    assert.deepEqual(['a:unit', 'b:unit', 'c:unit'].map(inheritedBy), [
      ['project.unit'],
      ['project.unit', 'project.b.unit'],
      undefined,
    ]);
  });
});
