import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { Declared, FileFacts } from '../../../domain/facts/facts.ts';
import { deadConfig } from './rule.ts';

const rule = 'dead-config';

const paths = [
  'domain/order.ts',
  'domain/money.ts',
  'ports/store.ts',
  'ui/view.ts',
  'ui/view.driver.ts',
  'ui/view.test.ts',
  'ui/card/card.ts',
  'ui/list/list.ts',
  'main.ts',
  'main.test.ts',
];

const folders = (all: readonly string[]): Folders => {
  const dirs = new Set(all.flatMap((path) => (path.includes('/') ? [path.slice(0, path.lastIndexOf('/'))] : [])));
  return {
    folders: (folder) =>
      [...dirs]
        .filter((path) => path.slice(0, path.lastIndexOf('/') + 1) === (folder === '' ? '' : `${folder}/`))
        .map((path) => path.slice(path.lastIndexOf('/') + 1))
        .sort(),
    exists: (path) => all.includes(path) || dirs.has(path),
  };
};

const facts = (path: string, imports: string[] = [], packages: string[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((to) => ({ from: path, to, specifier: `./${to}`, names: ['x'], typeOnly: false, line: 1 })),
  externals: packages.map((name) => ({
    from: path,
    package: name,
    specifier: name,
    names: ['x'],
    typeOnly: false,
    line: 1,
  })),
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const ui = `
  ui:
    exposes: [cards, view]
    modules:
      cards: { dir: '*', archetype: card }
      view: { files: view.ts }
    test:
      exposes: [driver]
      modules:
        driver: { files: '*.driver.ts' }
        tests: { files: '*.test.ts' }`;

const app = ({ extra = '', archetype = ui } = {}) => `
project:
  modules:
    domain: { dir: domain }
    ports: { dir: ports, dependencies: [domain] }
    ui: { dir: ui, archetype: ui }
    main: { files: main.ts, dependencies: [ui, ports, npm:react], exposes: [] }${extra}
  test:
    provides: { testing: [npm:vitest] }
    modules:
      mainTests: { files: main.test.ts, dependencies: [npm:jsdom, testing] }
archetypes:
  card:
    modules:
      src: { files: '*.ts', dependencies: [npm:lit] }${archetype}
`;

const used: FileFacts[] = [
  facts('ports/store.ts', ['domain/order.ts']),
  facts('ui/card/card.ts', [], ['lit']),
  facts('main.ts', ['ui/card/card.ts', 'ui/list/list.ts', 'ui/view.ts', 'ports/store.ts'], ['react']),
  facts('main.test.ts', ['ui/view.driver.ts'], ['vitest', 'jsdom']),
];

const check = (
  structure: string,
  analyzed: FileFacts[],
  options: { rules?: Record<string, string>; files?: string[] } = {},
) => {
  const all = options.files ?? paths;
  const raw = parse(structure);
  const ruleset = { rules: { 'dead-config': 'on', ...options.rules } };
  const { config } = loadConfigData({ ...raw, project: { ruleset, ...raw.project } });
  const project = {
    files: [...analyzed, ...all.filter((file) => !analyzed.some((f) => f.path === file)).map((file) => facts(file))],
  };
  return checkModel(config, resolveModel(config, folders(all), all), project, [deadConfig]).filter(
    (finding) => finding.rule === rule,
  );
};

const keys = (findings: readonly { key: string }[]) => findings.map((finding) => finding.key);

const without = (path: string) => used.filter((file) => file.path !== path);

describe(rule, () => {
  it('passes a model whose every using, surface and module is used', () => {
    assert.deepEqual(check(app(), used), []);
  });

  it('flags a using no file in the module imports through, at the config file', () => {
    const findings = check(app(), [...without('ports/store.ts'), facts('domain/money.ts', ['domain/order.ts'])]);
    assert.deepEqual(
      findings.filter((finding) => finding.key.includes(':grant:')),
      [
        {
          rule,
          key: `${rule}:grant:project.ports.dependencies->domain`,
          file: 'warp.yaml',
          line: 1,
          value: 1,
          message: 'project.ports.dependencies names domain, but nothing in ports imports through it. Remove it.',
          details: {
            kind: 'grant',
            declaredIn: 'project.ports.dependencies',
            layer: 'production',
            using: 'domain',
            modules: ['ports'],
          },
        },
      ],
    );
  });

  describe('with a chain from a file that imports from one module', () => {
    const structure = `
project:
  modules:
    domain: { dir: domain }
    ports: { dir: ports, dependencies: [domain] }
    main: { files: main.ts, dependencies: [ports, domain], exposes: [] }
`;
    const files = ['domain/order.ts', 'domain/money.ts', 'ports/store.ts', 'main.ts', 'main.config.ts'];
    const [store, order, money, own] = ['ports/store.ts', 'domain/order.ts', 'domain/money.ts', 'main.ts'].map(
      (file) => ({ file, name: 'T', member: 'm' }),
    ) as [Declared, Declared, Declared, Declared];
    const withChain = (...members: Declared[]) =>
      keys(
        check(
          structure,
          [
            facts('ports/store.ts', ['domain/order.ts']),
            { ...facts('main.ts', ['ports/store.ts']), routes: [{ line: 1, members }] },
          ],
          { files },
        ),
      ).filter((key) => key.includes(':grant:'));
    const unusedDomain = [`${rule}:grant:project.main.dependencies->domain`];

    it('counts a dependency the chain reaches through another module', () => {
      assert.deepEqual(withChain(store, order), []);
      assert.deepEqual(withChain(own, store, store, order), []);
    });

    it('reports one the chain does not reach through another module in reach', () => {
      assert.deepEqual(withChain(order, store), unusedDomain);
      assert.deepEqual(withChain(order, money), unusedDomain);
      assert.deepEqual(withChain(own, order), unusedDomain);
      assert.deepEqual(withChain({ ...store, file: 'main.config.ts' }, order), unusedDomain);
    });
  });

  it('reports a fence entry that nothing inside imports through, and counts one a module inside imports through', () => {
    const structure = `
project:
  modules:
    domain: { dir: domain }
    adapters:
      dir: adapters
      exposes: []
      dependencies: [domain, 'node:*', npm:yaml]
      test: { dependencies: [npm:vitest] }
      modules:
        git: { dir: git, dependencies: ['node:*'], exposes: [] }
        db: { dir: db, dependencies: [domain, 'node:*'], exposes: [] }
`;
    const files = ['domain/order.ts', 'adapters/index.ts', 'adapters/git/git.ts', 'adapters/db/db.ts'];
    const analyzed = [
      facts('adapters/git/git.ts', [], ['node:fs']),
      facts('adapters/db/db.ts', ['domain/order.ts'], ['node:path']),
    ];
    assert.deepEqual(
      check(structure, analyzed, { files }).map((finding) => finding.message),
      [
        'project.adapters.dependencies names npm:yaml, but nothing in adapters imports through it. Remove it.',
        'project.adapters.test.dependencies names npm:vitest, but nothing in adapters imports through it. Remove it.',
      ],
    );
  });

  it("counts a fence's test entries by the test code inside, and moves a production entry only test code imports through", () => {
    const structure = `
project:
  modules:
    domain: { dir: domain }
    ports: { dir: ports }
    adapters:
      dir: adapters
      exposes: []
      dependencies: [npm:yaml, ports]
      test: { dependencies: [domain, npm:vitest] }
      modules:
        git:
          dir: git
          exposes: []
          test: { modules: { tests: { files: '*.test.ts', of: [self], dependencies: [domain, npm:yaml, ports] } } }
`;
    const files = [
      'domain/order.ts',
      'ports/store.ts',
      'adapters/index.ts',
      'adapters/git/git.ts',
      'adapters/git/git.test.ts',
    ];
    const analyzed = [
      facts('adapters/git/git.ts', [], ['vitest']),
      facts('adapters/git/git.test.ts', ['domain/order.ts', 'ports/store.ts'], ['yaml']),
    ];
    assert.deepEqual(
      check(structure, analyzed, { files }).map((finding) => finding.message),
      [
        'project.adapters.dependencies names npm:yaml, but only test code in adapters imports through it. Move it to project.adapters.test.dependencies.',
        'project.adapters.dependencies names ports, but only test code in adapters imports through it. Move it to project.adapters.test.dependencies.',
        'project.adapters.test.dependencies names npm:vitest, but nothing in adapters imports through it. Remove it.',
      ],
    );
  });

  it('judges the entries of a fence around test code by that test code', () => {
    const structure = `
project:
  modules:
    domain: { dir: domain }
  test:
    modules:
      helpers:
        dir: helpers
        dependencies: [domain, npm:yaml]
        modules:
          seeds: { dir: seeds, dependencies: [domain, npm:yaml] }
`;
    const files = ['domain/order.ts', 'helpers/index.ts', 'helpers/seeds/seed.ts'];
    assert.deepEqual(
      check(structure, [facts('helpers/seeds/seed.ts', ['domain/order.ts'])], { files }).map(
        (finding) => finding.message,
      ),
      [
        'project.helpers.dependencies names npm:yaml, but nothing in helpers imports through it. Remove it.',
        'project.helpers.seeds.dependencies names npm:yaml, but nothing in helpers/seeds imports through it. Remove it.',
      ],
    );
  });

  it('counts a fence entry used once a module inside imports through it, an input bound to a package included', () => {
    const structure = `
project:
  modules:
    ui: { dir: ui, archetype: feature, dependencies: { lib: 'node:*' } }
archetypes:
  feature:
    requires: [lib]
    exposes: []
    modules:
      area:
        dir: a
        exposes: []
        dependencies: [lib]
        modules:
          part: { dir: part, dependencies: [lib], exposes: [] }
`;
    const files = ['ui/index.ts', 'ui/a/a.ts', 'ui/a/part/p.ts'];
    assert.deepEqual(check(structure, [facts('ui/a/part/p.ts', [], ['node:path'])], { files }), []);
  });

  it('counts a package using once any file it covers imports the package', () => {
    const main = facts('main.ts', ['ui/card/card.ts', 'ui/list/list.ts', 'ui/view.ts', 'ports/store.ts']);
    assert.deepEqual(keys(check(app(), [...without('main.ts'), main])), [
      `${rule}:grant:project.main.dependencies->npm:react`,
    ]);
  });

  it("reports an archetype's using once, and only when none of its modules imports through it", () => {
    assert.deepEqual(check(app(), [...without('ui/card/card.ts'), facts('ui/list/list.ts', [], ['lit'])]), []);
    const findings = check(app(), [...without('ui/card/card.ts'), facts('ui/list/list.ts')], {
      files: paths.filter((path) => path !== 'ui/card/card.ts'),
    });
    assert.deepEqual(
      findings.filter((finding) => finding.key.includes(':grant:')).map((finding) => finding.details),
      [
        {
          kind: 'grant',
          declaredIn: 'card.src.dependencies',
          layer: 'production',
          using: 'npm:lit',
          modules: ['ui/list:src'],
        },
      ],
    );
  });

  it('flags a group entry that no module naming the group imports through, at the group alone', () => {
    const test = facts('main.test.ts', ['ui/view.driver.ts'], ['jsdom']);
    assert.deepEqual(
      check(app(), [...without('main.test.ts'), test]).map((finding) => [finding.key, finding.message]),
      [
        [
          `${rule}:grant:project.test.provides.testing->npm:vitest`,
          'project.test.provides.testing names npm:vitest, but nothing in the modules that take testing imports through it. Remove it.',
        ],
      ],
    );
  });

  it('flags only the entries of a group that nothing imports through', () => {
    const grouped = app().replace('testing: [npm:vitest]', 'testing: [npm:vitest, npm:chai]');
    assert.deepEqual(keys(check(grouped, used)), [`${rule}:grant:project.test.provides.testing->npm:chai`]);
  });

  it('counts a require filled by a group named like it as used once an instance imports through the group', () => {
    const shaped = app({ archetype: `${ui}\n  shape:\n    requires: [base]` })
      .replace('  modules:\n    domain:', '  provides: { base: [domain] }\n  modules:\n    domain:')
      .replace(
        'ports: { dir: ports, dependencies: [domain] }',
        'ports: { dir: ports, archetype: shape, dependencies: [base] }',
      );
    assert.deepEqual(check(shaped, used), []);
  });

  it('counts a group entry used when a module below the group imports through it', () => {
    const nested = app()
      .replace('  modules:\n    domain:', '  provides: { base: [domain] }\n  modules:\n    domain:')
      .replace(
        'ports: { dir: ports, dependencies: [domain] }',
        'ports: { dir: ports, modules: { store: { files: store.ts, dependencies: [base] } } }',
      );
    assert.deepEqual(check(nested, used), []);
  });

  it('passes a group entry that one module naming the group imports through, though another never does', () => {
    const grouped = app({ extra: '\n    extra: { files: extra.ts, dependencies: [testing], exposes: [] }' })
      .replace('  test:\n    provides: { testing: [npm:vitest] }', '  provides: { testing: [npm:react] }\n  test:')
      .replace('[ui, ports, npm:react]', '[ui, ports, testing]')
      .replace('[npm:jsdom, testing]', '[npm:jsdom, npm:vitest]');
    assert.deepEqual(check(grouped, used, { files: [...paths, 'extra.ts'] }), []);
  });

  it("flags an extra a use's test.dependencies names that its tests never import through, and passes one they do", () => {
    const extra = app().replace(
      'ui: { dir: ui, archetype: ui }',
      'ui: { dir: ui, archetype: ui, test: { dependencies: [domain] } }',
    );
    assert.deepEqual(
      check(extra, used).map((finding) => [finding.key, finding.message]),
      [
        [
          `${rule}:grant:project.ui.test.dependencies->domain`,
          'project.ui.test.dependencies names domain, but nothing in ui imports through it. Remove it.',
        ],
      ],
    );
    assert.deepEqual(check(extra, [...used, facts('ui/view.test.ts', ['domain/order.ts'])]), []);
  });

  it("leaves a use's test.dependencies entry that fills the archetype's test.requires to the archetype's own modules", () => {
    const required = app({
      archetype: ui.replace('    test:\n      exposes', '    test:\n      requires: [domain]\n      exposes'),
    })
      .replace('ui: { dir: ui, archetype: ui }', 'ui: { dir: ui, archetype: ui, test: { dependencies: [domain] } }')
      .replace("tests: { files: '*.test.ts' }", "tests: { files: '*.test.ts', dependencies: [domain] }");
    assert.deepEqual(keys(check(required, used)), [`${rule}:grant:ui.tests.dependencies->domain`]);
  });

  it('flags a surface nothing outside the module imports, its own files and tests aside', () => {
    const narrowed = app().replace('domain: { dir: domain }', 'domain: { dir: domain, exposes: { files: order.ts } }');
    const findings = check(narrowed, [
      ...without('ports/store.ts'),
      facts('ports/store.ts'),
      facts('domain/money.ts', ['domain/order.ts']),
    ]);
    assert.deepEqual(
      findings.map((finding) => [finding.key, finding.message]),
      [
        [
          `${rule}:grant:project.ports.dependencies->domain`,
          'project.ports.dependencies names domain, but nothing in ports imports through it. Remove it.',
        ],
        [
          `${rule}:surface:project.domain:exposes: { files: [order.ts] }`,
          'project.domain exposes: { files: [order.ts] }, but nothing outside domain imports it. Write exposes: [] in its place, or use the module where it is needed.',
        ],
      ],
    );
  });

  it('flags exposes: all as the default, whether or not anything imports the module', () => {
    const structure = `
project:
  modules:
    domain: { dir: domain, exposes: all }
    main: { files: main.ts, dependencies: [domain], exposes: all }
  test: { modules: { tests: { files: '*.test.ts', exposes: all } } }
`;
    const files = ['domain/order.ts', 'main.ts', 'main.test.ts'];
    const findings = check(structure, [facts('main.ts', ['domain/order.ts'])], { files });
    assert.deepEqual(
      findings.map((finding) => finding.key),
      [
        `${rule}:default:project.domain:exposes: all`,
        `${rule}:default:project.main:exposes: all`,
        `${rule}:default:project.tests:exposes: all`,
        `${rule}:unimported:project.main`,
      ].toSorted((one, other) => keys(findings).indexOf(one) - keys(findings).indexOf(other)),
    );
    const main = findings.find((finding) => finding.key.includes('project.main'))!;
    assert.equal(
      main.message,
      'project.main exposes: all, which is what a module does without exposes. Remove it, or list what other modules may import.',
    );
    assert.deepEqual(main.details, {
      kind: 'default',
      declaredIn: 'project.main',
      layer: 'production',
      exposes: 'exposes: all',
      modules: ['(project):main'],
    });
    const off = structure.replace(
      'exposes: all }\n    main',
      `exposes: all, ruleset: { rules: { ${rule}: off } } }\n    main`,
    );
    assert.ok(
      !keys(check(off, [facts('main.ts', ['domain/order.ts'])], { files })).some((key) =>
        key.includes('project.domain'),
      ),
    );
  });

  it('leaves exposes: all on test code whose test surfaces would otherwise be all it offers', () => {
    const structure = `
project:
  test: { modules: { helpers: { dir: helpers, archetype: kit } } }
archetypes:
  kit:
    exposes: all
    test: { exposes: [drivers], modules: { drivers: { files: '*.driver.ts' } } }
`;
    const findings = check(structure, [], { files: ['helpers/setup.ts', 'helpers/order.driver.ts'] });
    assert.deepEqual(keys(findings), [`${rule}:surface:kit:test.exposes drivers`]);
  });

  it('judges each named surface on its own, and never the root', () => {
    const main = facts('main.ts', ['ui/card/card.ts', 'ui/list/list.ts', 'ports/store.ts'], ['react']);
    assert.deepEqual(
      check(app(), [...without('main.ts'), main])
        .filter((finding) => finding.key.includes(':surface:'))
        .map((finding) => [finding.message, finding.details]),
      [
        [
          'ui exposes view, but nothing outside ui imports it. Remove it from the list, or use the module where it is needed.',
          { kind: 'surface', declaredIn: 'ui', layer: 'production', exposes: 'exposes view', modules: ['ui'] },
        ],
      ],
    );
  });

  it('closes a module whose only named surface nothing imports', () => {
    const single = app().replace('exposes: [cards, view]', 'exposes: [view]');
    const main = facts('main.ts', ['ports/store.ts'], ['react']);
    assert.deepEqual(
      check(single, [...without('main.ts'), main])
        .filter((finding) => finding.key.includes(':surface:'))
        .map((finding) => finding.message),
      [
        'ui exposes view, but nothing outside ui imports it. Write exposes: [] in its place, or use the module where it is needed.',
      ],
    );
  });

  it('flags a test surface that no test outside imports', () => {
    const test = facts('main.test.ts', [], ['vitest', 'jsdom']);
    assert.deepEqual(keys(check(app(), [...without('main.test.ts'), test])), [
      `${rule}:surface:ui:test.exposes driver`,
    ]);
  });

  it('flags a module whose selector matches no files, without reporting its own using or surface', () => {
    const extra = `
    legacy: { dir: legacy, dependencies: [domain] }
    styles: { files: '*.css' }`;
    const findings = check(app({ extra }), used, { files: paths.filter((path) => path !== 'ui/view.driver.ts') });
    assert.deepEqual(
      findings.map((finding) => [finding.key, finding.message]),
      [
        [
          `${rule}:surface:ui:test.exposes driver`,
          'ui test.exposes driver, but no test outside ui imports it. Remove it, or use the module where it is needed.',
        ],
        [
          `${rule}:empty:ui.driver`,
          "ui.driver matches no files: files: '*.driver.ts' finds nothing in ui. Fix the pattern, or remove the module.",
        ],
        [
          `${rule}:empty:project.legacy`,
          'project.legacy matches no files: dir: legacy finds nothing in the project. Fix the pattern, or remove the module.',
        ],
        [
          `${rule}:empty:project.styles`,
          "project.styles matches no files: files: '*.css' finds nothing in the project. Fix the pattern, or remove the module.",
        ],
      ],
    );
  });

  it("flags a test module's using that its files don't import through", () => {
    const test = facts('main.test.ts', ['ui/view.driver.ts'], ['vitest']);
    assert.deepEqual(
      check(app(), [...without('main.test.ts'), test]).map((finding) => finding.message),
      [
        'project.mainTests.dependencies names npm:jsdom, but nothing in (project):mainTests imports through it. Remove it.',
      ],
    );
  });

  it('judges an import on the file its specifier names', () => {
    const store = facts('ports/store.ts');
    store.imports = [{ ...facts('x', ['domain/order.ts']).imports[0]!, from: 'ports/store.ts', via: 'ui/view.ts' }];
    assert.deepEqual(keys(check(app(), [...without('ports/store.ts'), store])), [
      `${rule}:grant:project.ports.dependencies->domain`,
    ]);
  });

  it('names every module a declaration covers', () => {
    const main = facts('main.ts', ['ui/view.ts', 'ports/store.ts'], ['react']);
    const rest = used.filter((file) => !['main.ts', 'ui/card/card.ts'].includes(file.path));
    const findings = check(app().replace('  card:\n', "  card:\n    exposes: { files: '*.ts' }\n"), [...rest, main]);
    assert.deepEqual(
      findings.filter((finding) => /:(grant|surface):card/.test(finding.key)).map((finding) => finding.message),
      [
        'card.src.dependencies names npm:lit, but nothing in ui/card:src, ui/list:src imports through it. Remove it.',
        'card exposes: { files: [*.ts] }, but nothing outside ui/card, ui/list imports it. Write exposes: [] in its place, or use the module where it is needed.',
      ],
    );
  });

  it("shows a files surface and a test module's surface as written", () => {
    const shelf = `
  ui:
    entry: index.ts
    modules:
      src: { files: '*.ts', exposes: { files: view.ts } }
    test:
      modules:
        driver: { files: '*.driver.ts' }
        fake: { files: '*.fake.ts', exposes: { files: view.fake.ts } }`;
    const all = [
      ...paths.filter((path) => !path.startsWith('ui/')),
      'ui/index.ts',
      'ui/view.ts',
      'ui/view.fake.ts',
      'ui/stub.driver.ts',
    ];
    const test = facts('main.test.ts', ['ui/stub.driver.ts'], ['vitest', 'jsdom']);
    const rest = used.filter((file) => !['main.ts', 'main.test.ts'].includes(file.path));
    const findings = check(app({ archetype: shelf }), [...rest, test], { files: all });
    assert.deepEqual(
      keys(findings).filter((key) => key.includes(':surface:ui')),
      [
        `${rule}:surface:ui.src:exposes: { files: [view.ts] }`,
        `${rule}:surface:ui.fake:exposes: { files: [view.fake.ts] }`,
      ],
    );
  });

  it("counts a top-level module's entry as used, since the package's users import it", () => {
    const root = `
project:
  modules:
    package: { dir: src, archetype: package }
archetypes:
  package:
    entry: index.ts
    modules:
      lib: { dir: lib, archetype: lib }
  lib:
    entry: index.ts
`;
    const tree = ['src/index.ts', 'src/lib/index.ts'];
    const findings = check(root, [facts('src/index.ts', ['src/lib/index.ts'])], { files: tree });
    assert.deepEqual(findings, []);
  });

  it('judges an entry below the top level, shown as written', () => {
    const root = `
project:
  modules:
    package: { dir: src, archetype: package }
archetypes:
  package:
    modules:
      lib: { dir: lib, archetype: lib }
  lib:
    entry: index.ts
`;
    const tree = ['src/index.ts', 'src/lib/index.ts'];
    const findings = check(root, [], { files: tree });
    assert.ok(keys(findings).includes(`${rule}:surface:lib:entry: index.ts`));
  });

  describe('with inherited test modules', () => {
    const files = ['domain/order.ts', 'domain/order.test.ts', 'ports/store.ts', 'ports/store.test.ts', 'kit/seed.ts'];
    const defaulted = ({ names = 'testing', more = '', ports = '' } = {}) => `
project:
  modules:
    domain: { dir: domain, public: true }
    ports: { dir: ports, public: true${ports} }
  test:
    provides: { testing: [kit, npm:vitest] }
    modules:
      tests: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [${names}] }${more}
      kit: { dir: kit }
`;
    const tests = [
      facts('domain/order.test.ts', ['domain/order.ts', 'kit/seed.ts'], ['vitest']),
      facts('ports/store.test.ts', ['ports/store.ts']),
    ];

    it('passes one whose names any module uses', () => {
      assert.deepEqual(check(defaulted(), tests, { files }), []);
    });

    it('passes a module named directly, wherever it is inherited', () => {
      assert.deepEqual(
        check(defaulted({ names: 'kit, npm:vitest' }), tests, { files }).map((finding) => finding.key),
        [`${rule}:grant:project.test.provides.testing->kit`, `${rule}:grant:project.test.provides.testing->npm:vitest`],
      );
    });

    it('flags a name no module uses once, where it is written', () => {
      const findings = check(defaulted({ names: 'testing, npm:jsdom' }), tests, { files });
      assert.deepEqual(
        findings.map((finding) => [finding.key, finding.message]),
        [
          [
            `${rule}:grant:project.tests.dependencies->npm:jsdom`,
            'project.tests.dependencies names npm:jsdom, but nothing in domain:tests, ports:tests imports through it. Remove it.',
          ],
        ],
      );
    });

    it("flags what a module's own line adds and nothing uses, at that line", () => {
      const ports = ', test: { modules: { tests: { dependencies: [domain] } } }';
      assert.deepEqual(keys(check(defaulted({ ports }), tests, { files })), [
        `${rule}:grant:project.ports.tests.dependencies->domain`,
      ]);
    });

    it('flags an inherited line no module has files for, and a line that adds to one its module has no files for', () => {
      const more = "\n      slow: { inherited: true, files: '**/*.slow.ts' }";
      const untested = files.filter((file) => file !== 'ports/store.test.ts');
      const ports = ', test: { modules: { tests: { dependencies: [domain] } } }';
      const findings = check(defaulted({ more, ports }), tests.slice(0, 1), { files: untested });
      assert.deepEqual(
        findings.map((finding) => finding.message),
        [
          "project.slow matches no files: files: '**/*.slow.ts' finds nothing in any module that inherits it from the project. Fix the pattern, or remove the module.",
          "project.ports.tests adds to the inherited tests, but files: '**/*.test.ts' finds nothing in ports. Remove it.",
        ],
      );
      const off = defaulted({ more }).replace('project:\n', 'project:\n  ruleset: { rules: { dead-config: off } }\n');
      assert.deepEqual(check(off, tests, { files }), []);
    });

    it('counts a file only where the inherited line claims it, not where a line of its own replaces it', () => {
      const root = defaulted({ names: 'npm:jsdom' }).replace(
        'domain: { dir: domain, public: true }',
        "domain: { dir: domain, public: true, test: { modules: { tests: { files: '*.test.ts', of: [self], dependencies: [kit, npm:vitest] } } } }",
      );
      const findings = check(root, tests, { files }).filter((finding) => finding.key.includes('jsdom'));
      assert.ok(findings[0]!.message.includes('nothing in ports:tests imports'));
    });
  });

  it('reports nothing where a ruleset turns it off everywhere', () => {
    const extra = `
    styles: { files: ['*.css', '*.scss'] }`;
    const findings = check(app({ extra }), used);
    assert.deepEqual(keys(findings), [`${rule}:empty:project.styles`]);
    assert.equal(
      findings[0]!.message,
      "project.styles matches no files: files: ['*.css', '*.scss'] finds nothing in the project. Fix the pattern, or remove the module.",
    );
    assert.deepEqual(check(app({ extra }), used, { rules: { [rule]: 'off' } }), []);
  });

  it('is off where a ruleset turns it off', () => {
    const analyzed = [...without('ui/card/card.ts'), facts('ui/list/list.ts')];
    const options = { files: paths.filter((path) => path !== 'ui/card/card.ts') };
    const keyed = (structure = app()) => keys(check(structure, analyzed, options));
    assert.ok(keyed().includes(`${rule}:grant:card.src.dependencies->npm:lit`));
    assert.deepEqual(
      keyed(app().replace('\n  card:\n', `\n  card:\n    ruleset: { rules: { ${rule}: off } }\n`)),
      keyed().filter((key) => !key.includes(':card')),
    );
  });

  describe('a module nothing imports', () => {
    const unimported = (structure: string, analyzed: FileFacts[], files: string[]) =>
      check(structure, analyzed, { files })
        .filter((finding) => finding.key.includes(':unimported:'))
        .map((finding) => [finding.key, finding.message]);

    const pair = (domain = '', extra = '') => `
project:
  modules:
    domain: { dir: domain${domain} }
    main: { files: main.ts, dependencies: [${domain === '' ? 'domain' : ''}], exposes: [] }${extra}
`;
    const files = ['domain/order.ts', 'domain/money.ts', 'main.ts'];
    const inside = facts('domain/money.ts', ['domain/order.ts']);

    it('is reported when only its own files import it', () => {
      const findings = check(pair(), [inside], { files });
      const finding = findings.find((candidate) => candidate.key === `${rule}:unimported:project.domain`)!;
      assert.equal(
        finding.message,
        'project.domain is open, but nothing outside domain imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.',
      );
      assert.deepEqual(finding.details, {
        kind: 'unimported',
        declaredIn: 'project.domain',
        layer: 'production',
        modules: ['domain'],
      });
    });

    it('passes once a file outside imports it, or once it writes exposes: []', () => {
      assert.deepEqual(unimported(pair(), [facts('main.ts', ['domain/order.ts'])], files), []);
      assert.deepEqual(unimported(pair(', exposes: []'), [inside], files), []);
    });

    it('passes when it is imported through a re-export, or re-exports what is imported', () => {
      const barrel = facts('main.ts');
      barrel.imports = [{ ...facts('main.ts', ['domain/order.ts']).imports[0]!, via: 'ports/store.ts' }];
      const structure = pair('', '\n    ports: { dir: ports }').replace('[domain]', '[domain, ports]');
      assert.deepEqual(unimported(structure, [barrel], [...files, 'ports/store.ts']), []);
    });

    it('is left to its own finding when it narrows its surface or matches no files', () => {
      const structure = pair(
        '',
        "\n    ports: { dir: ports, exposes: { files: store.ts } }\n    styles: { files: '*.css' }",
      );
      const analyzed = [facts('main.ts', ['domain/order.ts'])];
      assert.deepEqual(unimported(structure, analyzed, [...files, 'ports/store.ts']), []);
    });

    it('counts a test that names it in dependencies, and not one that opens it with of', () => {
      const tested = (tests: string) => `
project:
  modules:
    app:
      dir: app
      exposes: []
      modules: { domain: { dir: domain }, main: { files: main.ts, dependencies: [domain], exposes: [] } }
      test: { modules: { tests: { files: '*.test.ts', ${tests} } } }
`;
      const analyzed = [facts('app/main.test.ts', ['app/domain/order.ts'])];
      const all = ['app/domain/order.ts', 'app/main.ts', 'app/main.test.ts'];
      assert.deepEqual(unimported(tested('dependencies: [domain]'), analyzed, all), []);
      assert.deepEqual(
        unimported(tested('of: [self]'), analyzed, all).map(([key]) => key),
        [`${rule}:unimported:project.app.domain`],
      );
    });

    it('leaves test modules alone', () => {
      const structure = pair('', '\n  test: { modules: { helpers: { dir: helpers } } }');
      const analyzed = [facts('main.ts', ['domain/order.ts'])];
      assert.deepEqual(unimported(structure, analyzed, [...files, 'helpers/seed.ts']), []);
    });

    it('is reported only at the outermost module, or at the inner one when a sibling inside is imported', () => {
      const nested = `
project:
  modules:
    adapters: { dir: adapters, modules: { db: { dir: db }, git: { dir: git } } }
    main: { files: main.ts, dependencies: [adapters], exposes: [] }
`;
      const all = ['adapters/index.ts', 'adapters/db/db.ts', 'adapters/git/git.ts', 'main.ts'];
      const reported = (analyzed: FileFacts[]) => unimported(nested, analyzed, all).map(([key]) => key);
      assert.deepEqual(reported([facts('adapters/index.ts', ['adapters/db/db.ts'])]), [
        `${rule}:unimported:project.adapters`,
      ]);
      assert.deepEqual(reported([facts('main.ts', ['adapters/db/db.ts'])]), [
        `${rule}:unimported:project.adapters.git`,
      ]);
    });

    it('passes a public module and the modules around it, and judges those inside that it does not list', () => {
      const outer = (own: string, inner = '') => `
project:
  modules:
    adapters: { dir: adapters${own}, modules: { cli: { files: 'cli.ts'${inner} }, db: { dir: db } } }
`;
      const all = ['adapters/cli.ts', 'adapters/db/db.ts'];
      const reported = (structure: string) => unimported(structure, [], all).map(([key]) => key);
      assert.deepEqual(reported(outer('')), [`${rule}:unimported:project.adapters`]);
      assert.deepEqual(reported(outer('', ', public: true')), [`${rule}:unimported:project.adapters.db`]);
      assert.deepEqual(reported(outer(', public: true')), [
        `${rule}:unimported:project.adapters.cli`,
        `${rule}:unimported:project.adapters.db`,
      ]);
      assert.deepEqual(reported(outer(', public: true, exposes: [cli]')), [`${rule}:unimported:project.adapters.db`]);
    });

    it('counts what a public module lists as used, whichever instance of an archetype is public', () => {
      const structure = (mark: string) => `
project:
  modules:
    domain: { dir: domain, exposes: { files: order.ts }${mark} }
    ports: { dir: ports, archetype: port${mark} }
    ui: { dir: ui, archetype: port }
archetypes:
  port: { exposes: { files: '*.ts' } }
`;
      const all = ['domain/order.ts', 'ports/store.ts', 'ui/view.ts'];
      assert.deepEqual(keys(check(structure(''), [], { files: all })).sort(), [
        `${rule}:surface:port:exposes: { files: [*.ts] }`,
        `${rule}:surface:project.domain:exposes: { files: [order.ts] }`,
      ]);
      assert.deepEqual(check(structure(', public: true'), [], { files: all }), []);
    });

    it('takes public on an archetype for each of its instances', () => {
      const structure = `
project:
  modules: { features: { dir: '*', archetype: feature } }
archetypes:
  feature: { public: true }
`;
      const all = ['orders/a.ts', 'refunds/b.ts'];
      assert.deepEqual(check(structure, [], { files: all }), []);
    });

    const folder = (kind = '', ruleset = '') => `
project:
  modules:
    features: { dir: '*'${kind} }
    main: { files: main.ts, dependencies: [features], exposes: [] }
archetypes:
  feature: {${ruleset}}
`;
    const features = ['orders/a.ts', 'refunds/b.ts', 'main.ts'];

    it('is named as one folder of a declaration whose other folders are imported', () => {
      const message =
        'project.features holds refunds, but nothing outside refunds imports it. Remove refunds, or import it where it is needed.';
      const expected = [[`${rule}:unimported:project.features:refunds`, message]];
      const analyzed = [facts('main.ts', ['orders/a.ts'])];
      assert.deepEqual(unimported(folder(), analyzed, features), expected);
      assert.deepEqual(check(folder(), analyzed, { files: features })[0]!.details, {
        kind: 'unimported',
        declaredIn: 'project.features',
        layer: 'production',
        modules: ['refunds'],
      });
      assert.deepEqual(unimported(folder(', archetype: feature'), analyzed, features), expected);
    });

    it('is reported once for a declaration or an archetype when nothing imports any of its folders', () => {
      const message = (site: string) =>
        `${site} is open, but nothing outside orders, refunds imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.`;
      assert.deepEqual(unimported(folder(), [], features), [
        [`${rule}:unimported:project.features`, message('project.features')],
      ]);
      assert.deepEqual(unimported(folder(', archetype: feature'), [], features), [
        [`${rule}:unimported:feature`, message('feature')],
      ]);
    });

    it('is not reported where a ruleset turns the rule off', () => {
      const quiet = folder(', archetype: feature', ` ruleset: { rules: { ${rule}: off } } `);
      assert.deepEqual(unimported(quiet, [], features), []);
      assert.deepEqual(unimported(quiet, [facts('main.ts', ['orders/a.ts'])], features), []);
    });
  });

  describe('requires', () => {
    const nested = `
project:
  modules:
    log: { dir: log }
    ui: { dir: ui, archetype: ui, dependencies: [log] }
archetypes:
  ui:
    requires: [log]
    exposes: [cards]
    modules:
      cards: { dir: '*', archetype: card, dependencies: [log] }
  card:
    requires: [log]
    modules:
      src: { files: '*.ts', dependencies: [log] }
      sub: { dir: '*', archetype: card, dependencies: [log] }
`;
    const files = ['log/log.ts', 'ui/ui.ts', 'ui/a/a.ts', 'ui/a/b/b.ts'];
    const grants = (analyzed: FileFacts[]) =>
      check(nested, analyzed, { files })
        .filter((finding) => finding.key.includes(':grant:'))
        .map((finding) => [finding.key, finding.message]);

    it('counts every binding of a requires once any instance imports through it', () => {
      assert.deepEqual(grants([facts('ui/a/a.ts', ['log/log.ts'])]), []);
    });

    it('reports a requires no instance imports through, in place of its bindings', () => {
      assert.deepEqual(grants([]), [
        [
          `${rule}:grant:ui.requires->log`,
          'ui.requires names log, but nothing in ui imports through it. Remove it, with its binding at each use.',
        ],
        [
          `${rule}:grant:card.requires->log`,
          'card.requires names log, but nothing in ui/a, ui/a/b imports through it. Remove it, with its binding at each use.',
        ],
      ]);
    });

    it('reports a binding of a name the archetype does not require', () => {
      const extra = nested
        .replace(
          '    ui: { dir: ui, archetype: ui, dependencies: [log] }',
          '    ui: { dir: ui, archetype: ui, dependencies: [log, other] }',
        )
        .replace('    log: { dir: log }', '    log: { dir: log }\n    other: { dir: other }');
      const findings = check(extra, [facts('ui/a/a.ts', ['log/log.ts'])], { files: [...files, 'other/o.ts'] });
      assert.deepEqual(keys(findings.filter((finding) => finding.key.includes(':grant:'))), [
        `${rule}:grant:project.ui.dependencies->other`,
      ]);
    });

    it('reports a module naming a requires that another module imports through', () => {
      const shared = nested.replace(
        "      sub: { dir: '*'",
        "      icons: { files: '*.svg', dependencies: [log] }\n      sub: { dir: '*'",
      );
      const findings = check(shared, [facts('ui/a/a.ts', ['log/log.ts'])], { files: [...files, 'ui/a/a.svg'] });
      assert.deepEqual(keys(findings.filter((finding) => finding.key.includes(':grant:'))), [
        `${rule}:grant:card.icons.dependencies->log`,
      ]);
    });
  });
});
