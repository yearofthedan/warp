import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../language/compile.ts';
import { ConfigError } from '../errors/configError.ts';
import { fixesFor, sitesOf } from '../fixes/fixes.ts';
import { settings } from '../settings/settings.ts';
import { verdicts } from './reach.ts';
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
  return {
    folders: (folder) =>
      [...dirs]
        .filter((path) => path.slice(0, path.lastIndexOf('/') + 1) === (folder === '' ? '' : `${folder}/`))
        .map((path) => path.slice(path.lastIndexOf('/') + 1))
        .sort(),
    exists: (path) => paths.includes(path) || dirs.has(path),
  };
};

const paths = [
  'main.ts',
  'main.test.ts',
  'e2e/flow.test.ts',
  'kit/seed.ts',
  'domain/order.ts',
  'domain/order.test.ts',
  'domain/tax/tax.ts',
  'domain/tax/tax.test.ts',
  'ports/store.ts',
  'db/db.ts',
  'db/db.test.ts',
  'db/db.contract.test.ts',
  'db/helpers/rows.ts',
];

const site = ({ inherited = '', db = '', domain = '', root = '', archetypes = '' } = {}) => `
project:
  modules:
    domain:
      dir: domain
      modules:
        tax: { dir: tax }
        rest: { files: '*.ts', dependencies: [tax] }${domain}
    ports: { dir: ports }
    db:
      dir: db${db}
    main: { files: main.ts, dependencies: [db, domain] }
  test:
    provides: { testing: [kit, npm:vitest] }
    modules:
      tests: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [testing] }${inherited}
      kit: { dir: kit }
      e2e: { dir: e2e, dependencies: [db] }${root}
${archetypes}`;

const load = (yaml: string) => compileConfig(parse(yaml));

const model = (yaml: string, files = paths) => {
  const config = load(yaml);
  const resolved = resolveModel(config, folders(files), files);
  const judge = verdicts(config, resolved);
  return {
    config,
    model: resolved,
    owner: (file: string) => resolved.moduleOf(file)!.id,
    allows: (from: string, to: string) => judge.verdict(from, to)!.allowed,
    packages: (file: string) => judge.reach(file)!.flatMap((grant) => grant.package ?? []),
    advice: (from: string, to: string) => fixesFor(config, resolved, from, to),
  };
};

const failures = (yaml: string, files = paths): string[] => {
  try {
    model(yaml, files);
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    return error.message.split('\n');
  }
  assert.fail('expected a ConfigError');
};

const added = (line: string) => `
      test: { modules: { ${line} } }`;

describe('inherited test modules', () => {
  it('claim the tests of each folder module, the deepest first', () => {
    const { owner, model: resolved } = model(site());
    assert.equal(owner('domain/order.test.ts'), 'domain:tests');
    assert.equal(owner('domain/tax/tax.test.ts'), 'domain/tax:tests');
    assert.equal(owner('db/db.test.ts'), 'db:tests');
    assert.equal(resolved.isTest('db/db.test.ts'), true);
  });

  it('open the module that inherits them, and reach what the top names for them', () => {
    const { allows, packages } = model(site());
    assert.equal(allows('db/db.test.ts', 'db/db.ts'), true);
    assert.equal(allows('db/db.test.ts', 'kit/seed.ts'), true);
    assert.equal(allows('domain/tax/tax.test.ts', 'domain/tax/tax.ts'), true);
    assert.equal(allows('domain/tax/tax.test.ts', 'domain/order.ts'), false);
    assert.equal(allows('db/db.test.ts', 'domain/order.ts'), false);
    assert.deepEqual(packages('domain/tax/tax.test.ts'), ['vitest']);
  });

  it("leave the project's own files and test code out", () => {
    const { model: resolved, owner } = model(site());
    assert.deepEqual(resolved.root.looseFiles, ['main.test.ts']);
    assert.equal(owner('e2e/flow.test.ts'), 'e2e');
  });

  it('reach an archetype, naming modules at the top whatever the archetype requires', () => {
    const { allows } = model(
      site({ archetypes: 'archetypes:\n  store: {}\n' }).replace('dir: db', 'dir: db\n      archetype: store'),
    );
    assert.equal(allows('db/db.test.ts', 'db/db.ts'), true);
    assert.equal(allows('db/db.test.ts', 'kit/seed.ts'), true);
  });

  it('reach a module at the top past a nearer one of the same name', () => {
    const db = "\n      modules: { ports: { dir: helpers }, rest: { files: '*.ts' } }";
    const { allows } = model(site({ db }).replace('[testing] }', '[ports] }'));
    assert.equal(allows('db/db.test.ts', 'ports/store.ts'), true);
  });

  it('open a module at the top with of', () => {
    const { allows } = model(site().replace('of: [self]', 'of: [self, ports]'));
    assert.equal(allows('domain/tax/tax.test.ts', 'ports/store.ts'), true);
  });

  it('add what a line of the same name without files says, for that module alone', () => {
    const { allows, packages, owner } = model(
      site({ db: added('tests: { of: [domain.tax], dependencies: [ports, npm:pg] }') }),
    );
    assert.equal(owner('db/db.test.ts'), 'db:tests');
    assert.deepEqual(
      ['db/db.ts', 'kit/seed.ts', 'ports/store.ts', 'domain/tax/tax.ts'].map((to) => allows('db/db.test.ts', to)),
      [true, true, true, true],
    );
    assert.deepEqual(packages('db/db.test.ts'), ['vitest', 'pg']);
    assert.equal(allows('domain/order.test.ts', 'ports/store.ts'), false);
    assert.deepEqual(packages('domain/order.test.ts'), ['vitest']);
  });

  it('make way for a line of the same name with files', () => {
    const { allows, packages } = model(site({ db: added("tests: { files: '*.test.ts', dependencies: [ports] }") }));
    assert.equal(allows('db/db.test.ts', 'ports/store.ts'), true);
    assert.equal(allows('db/db.test.ts', 'db/db.ts'), false);
    assert.deepEqual(packages('db/db.test.ts'), []);
  });

  it('come after a written line at any level above', () => {
    const domain = `
      test: { modules: { slow: { files: '**/*.test.ts', of: [self] } } }`;
    assert.equal(model(site({ domain })).owner('domain/tax/tax.test.ts'), 'domain:slow');
    const flat = domain.replace('**/', '');
    assert.equal(model(site({ domain: flat })).owner('domain/tax/tax.test.ts'), 'domain/tax:tests');
  });

  it('take several names, where the longest ending wins and one may name another', () => {
    const inherited = `
      contract: { inherited: true, files: '**/*.contract.test.ts', dependencies: [helpers, npm:pg] }
      helpers: { inherited: true, files: 'helpers/**/*.ts', of: [self] }`;
    const { owner, allows, packages } = model(site({ inherited, db: added('tests: { dependencies: [helpers] }') }));
    assert.equal(owner('db/db.contract.test.ts'), 'db:contract');
    assert.equal(owner('db/helpers/rows.ts'), 'db:helpers');
    assert.equal(allows('db/db.contract.test.ts', 'db/helpers/rows.ts'), true);
    assert.equal(allows('db/db.test.ts', 'db/helpers/rows.ts'), true);
    assert.deepEqual(packages('db/db.contract.test.ts'), ['pg']);
  });

  it('refuse two that claim a file equally', () => {
    assert.deepEqual(
      failures(site({ inherited: "\n      also: { inherited: true, files: '*.test.ts' }" })).filter((line) =>
        line.startsWith('db/'),
      ),
      [
        "db/db.contract.test.ts: claimed by project.db's test modules tests and also, which are equally specific; narrow one of their patterns",
        "db/db.test.ts: claimed by project.db's test modules tests and also, which are equally specific; narrow one of their patterns",
      ],
    );
  });

  it('take a ruleset, which a line adding to the inherited one lays its own over', () => {
    const yaml = site({
      db: added('tests: { ruleset: { rules: { unrelated-file-parts: { maxLines: 9 } } } }'),
    }).replace(
      'dependencies: [testing] }',
      'dependencies: [testing], ruleset: { rules: { unrelated-file-parts: { maxLines: 5 }, oversized-module: { ignore: [ports] } } } }',
    );
    const config = compileConfig(parse(yaml), { moduleOptions: { 'oversized-module': ['ignore'] } });
    const at = settings(config, resolveModel(config, folders(paths), paths));
    assert.deepEqual(at.atFile('domain/order.test.ts', 'unrelated-file-parts'), { on: true, options: { maxLines: 5 } });
    assert.deepEqual(at.atFile('db/db.test.ts', 'unrelated-file-parts'), { on: true, options: { maxLines: 9 } });
    assert.deepEqual(at.atFile('domain/tax/tax.test.ts', 'oversized-module', {}, ['ignore']).options, {
      ignore: ['ports'],
    });
  });

  it("send advice to the module's own line", () => {
    const { advice, config, model: resolved } = model(site());
    assert.deepEqual(advice('db/db.test.ts', 'ports/store.ts'), [
      { kind: 'using', site: 'project.db.tests.dependencies', ref: { kind: 'module', module: 'ports', up: 1 } },
    ]);
    assert.equal(sitesOf(config, resolved, 'db/db.test.ts')[0]!.label, 'project.db.tests.dependencies');
  });

  it('offer no group in place of what the inherited line names', () => {
    const { advice } = model(site().replace('provides: {', 'provides: { data: [kit, ports],'));
    assert.deepEqual(advice('db/db.test.ts', 'ports/store.ts'), [
      { kind: 'using', site: 'project.db.tests.dependencies', ref: { kind: 'module', module: 'ports', up: 1 } },
    ]);
  });
});

describe('an inherited test module below the project', () => {
  const ui = (inside: string) => `
project:
  modules:
    domain: { dir: domain }
    ui:
      dir: ui
      modules:
        page: { dir: page, modules: { card: { dir: card } } }
        rest: { files: '*.ts' }
      test: { modules: { ${inside} } }
  test:
    modules:
      kit: { dir: kit }
      tests: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [npm:vitest] }
`;
  const files = [
    'domain/a.ts',
    'domain/a.test.ts',
    'kit/seed.ts',
    'ui/a.ts',
    'ui/a.test.ts',
    'ui/driver/driver.ts',
    'ui/page/page.ts',
    'ui/page/page.test.ts',
    'ui/page/card/card.ts',
    'ui/page/card/card.test.ts',
  ];
  const driver = 'driver: { dir: driver }';
  const tested = (inside: string) => {
    const { packages, allows, owner, model: resolved } = model(ui(`${driver}, ${inside}`), files);
    const at = (dir: string) => {
      const file = `${dir}/${dir.slice(dir.lastIndexOf('/') + 1)}.test.ts`;
      return {
        packages: packages(file),
        driver: allows(file, 'ui/driver/driver.ts'),
        from: resolved.moduleOf(file)!.inherited,
      };
    };
    assert.equal(owner('ui/page/card/card.test.ts'), 'ui/page/card:tests');
    return {
      sibling: { packages: packages('domain/a.test.ts'), from: resolved.moduleOf('domain/a.test.ts')!.inherited },
      ui: { packages: packages('ui/a.test.ts'), driver: allows('ui/a.test.ts', 'ui/driver/driver.ts') },
      page: at('ui/page'),
      card: at('ui/page/card'),
    };
  };
  const sibling = { packages: ['vitest'], from: ['project.tests'] };
  const above = { packages: ['vitest'], driver: false, from: ['project.tests'] };

  it('adds for every module below, naming modules where it is written', () => {
    const both = { packages: ['vitest', 'jsdom'], driver: true };
    const from = ['project.tests', 'project.ui.tests'];
    assert.deepEqual(tested('tests: { inherited: true, dependencies: [driver, npm:jsdom] }'), {
      sibling,
      ui: both,
      page: { ...both, from },
      card: { ...both, from },
    });
  });

  it('replaces for every module below when it has files', () => {
    const own = { packages: ['jsdom'], driver: true };
    const from = ['project.ui.tests'];
    const line = "tests: { inherited: true, files: '*.test.ts', of: [self], dependencies: [driver, npm:jsdom] }";
    assert.deepEqual(tested(line), { sibling, ui: own, page: { ...own, from }, card: { ...own, from } });
  });

  it('changes that module alone without inherited, whether it adds or replaces', () => {
    assert.deepEqual(tested('tests: { dependencies: [driver, npm:jsdom] }'), {
      sibling,
      ui: { packages: ['vitest', 'jsdom'], driver: true },
      page: above,
      card: above,
    });
    assert.deepEqual(tested("tests: { files: '**/*.test.ts', dependencies: [driver] }"), {
      sibling,
      ui: { packages: [], driver: true },
      page: above,
      card: above,
    });
  });

  it('can start below the project, leaving modules outside it without', () => {
    const line = "slow: { inherited: true, files: '**/*.slow.ts', of: [self], dependencies: [driver] }";
    const {
      owner,
      allows,
      model: resolved,
    } = model(ui(`${driver}, ${line}`), [...files, 'domain/b.slow.ts', 'ui/b.slow.ts', 'ui/page/b.slow.ts']);
    assert.equal(owner('ui/b.slow.ts'), 'ui:slow');
    assert.equal(owner('ui/page/b.slow.ts'), 'ui/page:slow');
    assert.equal(allows('ui/page/b.slow.ts', 'ui/driver/driver.ts'), true);
    assert.equal(allows('ui/page/b.slow.ts', 'ui/page/page.ts'), true);
    assert.equal(owner('domain/b.slow.ts'), 'domain');
    assert.equal(resolved.moduleOf('ui/b.slow.ts')!.inherited, undefined);
  });

  it('gives an archetype what the place that uses it inherits', () => {
    const yaml = `
project:
  modules:
    a: { dir: a, archetype: part, dependencies: { store: s } }
    ui:
      dir: ui
      modules: { b: { dir: b, archetype: part, dependencies: { store: s } }, s: { dir: s } }
      test: { modules: { tests: { inherited: true, dependencies: [npm:jsdom] } } }
    s: { dir: s }
  test: { modules: { tests: { inherited: true, files: '*.test.ts', of: [self], dependencies: [npm:vitest] } } }
archetypes:
  part:
    requires: [store]
    modules: { in: { dir: in, dependencies: [store] } }
    test: { modules: { tests: { inherited: true, dependencies: [store, npm:pg] } } }
`;
    const { packages, allows } = model(yaml, [
      'a/a.test.ts',
      'a/in/i.ts',
      'a/in/i.test.ts',
      's/s.ts',
      'ui/b/b.test.ts',
      'ui/b/in/i.ts',
      'ui/b/in/i.test.ts',
      'ui/s/s.ts',
    ]);
    assert.deepEqual(packages('a/in/i.test.ts'), ['vitest', 'pg']);
    assert.deepEqual(packages('ui/b/in/i.test.ts'), ['vitest', 'jsdom', 'pg']);
    assert.equal(allows('a/in/i.test.ts', 's/s.ts'), true);
    assert.equal(allows('ui/b/in/i.test.ts', 'ui/s/s.ts'), true);
    assert.equal(allows('ui/b/in/i.test.ts', 's/s.ts'), false);
  });

  it('makes way for a folder of the same name', () => {
    const { owner, allows } = model(ui('tests: { dir: driver, of: [self] }'), files);
    assert.equal(owner('ui/driver/driver.ts'), 'ui/driver');
    assert.equal(allows('ui/driver/driver.ts', 'ui/a.ts'), true);
    assert.equal(owner('ui/a.test.ts'), 'ui:rest');
    assert.equal(owner('ui/page/page.test.ts'), 'ui/page:tests');
  });

  it('leaves an input of an archetype that shares its name to the input', () => {
    const yaml = `
project:
  modules:
    a: { dir: a, archetype: part, dependencies: { helpers: s } }
    s: { dir: s }
    ui: { dir: ui, test: { modules: { helpers: { inherited: true, files: '*.helper.ts' } } } }
archetypes:
  part: { requires: [helpers], modules: { in: { files: '*.ts', dependencies: [helpers] } } }
`;
    assert.equal(model(yaml, ['a/a.ts', 's/s.ts', 'ui/u.ts']).allows('a/a.ts', 's/s.ts'), true);
  });

  it('has to reach every use of an archetype that adds to it or names it', () => {
    const yaml = (part: string) => `
project:
  modules:
    a: { dir: a, archetype: part }
    ui:
      dir: ui
      modules: { b: { dir: b, archetype: part } }
      test: { modules: { tests: { inherited: true, files: '*.test.ts' } } }
archetypes:
  part: { test: { modules: { ${part} } } }
`;
    const used = ['a/a.ts', 'ui/b/b.ts'];
    assert.deepEqual(failures(yaml('tests: { dependencies: [npm:pg] }'), used), [
      'part.tests: not every module that uses part inherits a tests to add to, so this module needs files',
    ]);
    assert.doesNotThrow(() => load(yaml('tests: { dependencies: [npm:pg] }').replaceAll('archetype: part', '')));
    assert.deepEqual(failures(yaml("more: { files: '*.more.ts', dependencies: [tests] }"), used), [
      "part.more.dependencies: 'tests': not every module that uses part inherits a tests",
    ]);
  });
});

describe('writing an inherited test module', () => {
  it('takes true, files, and a place in test code of its own', () => {
    const inherited = `
      no: { inherited: false, files: n.ts }
      bare: { inherited: true, of: [self] }
      folder: { inherited: true, dir: d }`;
    assert.deepEqual(failures(site({ inherited })), [
      'project.no.inherited: expected true, or leave it out',
      'project.folder.inherited: each module below looks for files in its own folder; give this module files, not dir or archetype',
    ]);
    assert.deepEqual(failures(site({ inherited: '\n      bare: { inherited: true, of: [self] }' })), [
      'project.bare: no module above project has an inherited bare to add to, so this module needs files',
    ]);
    const inside = "\n      more: { dir: more, modules: { x: { inherited: true, files: '*.ts' } } }";
    assert.deepEqual(failures(site({ root: inside })), [
      'project.more.x.inherited: test code has no tests of its own, so nothing in it inherits; leave inherited out',
    ]);
  });

  it('refuses a name or a surface its dependencies do not have', () => {
    const lost = (names: string) => `\n      lost: { inherited: true, files: e.ts, dependencies: [${names}] }`;
    assert.deepEqual(failures(site({ inherited: lost('nowhere') })), [
      "project.lost.dependencies: 'nowhere': no module or input called nowhere here; in scope: db, domain, e2e, kit, main, ports, testing, tests. A package is npm:nowhere",
    ]);
    assert.deepEqual(failures(site({ inherited: lost('tests.x, domain.x') })), [
      "project.lost.dependencies: 'tests.x': tests exposes all its files, not named surfaces",
      "project.lost.dependencies: 'domain.x': domain exposes all its files, not named surfaces",
    ]);
  });

  it('refuses a production module with the name of one it inherits', () => {
    const problem = (from: string) =>
      `tests is the name of a test module inherited from ${from}; give one of them another name`;
    const db = '\n      modules: { tests: { dir: helpers } }';
    assert.deepEqual(failures(site({ db })), [`project.db.tests: ${problem('project')}`]);
    assert.deepEqual(failures(site().replace('ports: {', 'tests: {')), [
      'project.test.modules.tests: project has a module called tests already; give one of them another name',
    ]);
  });

  it('refuses a line without files where nothing above has one to add to', () => {
    const missing = (at: string) =>
      `no module above ${at} has an inherited tests to add to, so this module needs files`;
    const inline = '\n      more: { dir: more, modules: { tests: { dependencies: [db] } } }';
    assert.deepEqual(failures(site({ root: inline })), [`project.more.tests: ${missing('project.more')}`]);
    const used = {
      root: '\n      more: { dir: more, archetype: driver }',
      archetypes: 'archetypes:\n  driver: { test: { modules: { tests: { dependencies: [npm:pg] } } } }\n',
    };
    assert.deepEqual(failures(site(used)), [`driver.tests: ${missing('driver')}`]);
    assert.deepEqual(failures(site({ db: added('test: { dependencies: [ports] }') })), [
      'project.db.test.files: expected a file pattern or a list of them',
    ]);
  });

  it('is the only line on the project that may open self, since each copy has a module to open', () => {
    const problem =
      "the project is not a module, so it has no self. Name the modules these files test, or add inherited: true to give each module its own copy, with files relative to the module's folder";
    const own = (line: string) => site({ root: `\n      own: ${line}` });
    assert.deepEqual(failures(own('{ files: main.test.ts, of: [self] }')), [`project.own.of: 'self': ${problem}`]);
    assert.deepEqual(failures(own('{ dir: spec, of: [self, db] }')), [`project.own.of: 'self': ${problem}`]);
    assert.doesNotThrow(() => load(own('{ files: main.test.ts, of: [db] }')));
    assert.doesNotThrow(() => load(own("{ inherited: true, files: '*.spec.ts', of: [self] }")));
  });

  it('refuses a name for what the project or test code does not have', () => {
    const root = '\n      more: { files: more.ts, dependencies: [tests] }';
    assert.deepEqual(failures(site({ root })), [
      "project.more.dependencies: 'tests': tests is inherited, so each module has its own and the project has none",
    ]);
    const used = {
      root: '\n      more: { dir: more, archetype: driver }',
      archetypes: "archetypes:\n  driver: { modules: { page: { files: '*.ts', dependencies: [tests] } } }\n",
    };
    assert.deepEqual(failures(site(used)), [
      "driver.page.dependencies: 'tests': driver is test code, which inherits nothing",
    ]);
  });
});
