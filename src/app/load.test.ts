import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { ConfigError } from '../domain/errors/configError.ts';
import { type FileRule, wholeNumberOptions } from '../domain/rules/rule.ts';
import { type LoadOptions, loadConfig, loadConfigData } from './load.ts';
import type { ConfigSource } from './ports.ts';
import { builtinRegistry, warp } from '../builtins/index.ts';

const load = (yaml: string, options?: LoadOptions) => loadConfigData(parse(yaml), options);

const failures = (yaml: string, options?: LoadOptions): string[] => {
  try {
    load(yaml, options);
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    return error.message.split('\n');
  }
  assert.fail('expected a ConfigError');
};

const shop = `
project:
  description: A shop
  modules:
    domain: { dir: src/domain }
    ui: { dir: src/ui, archetype: ui, dependencies: { domain: domain, react: npm:react } }
    main: { files: src/main.ts, dependencies: [ui.render, 'node:*'] }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      e2e: { dir: e2e, dependencies: [testing] }
archetypes:
  ui:
    requires: [domain, react]
    exposes: [render]
    modules:
      cards: { dir: '*', archetype: card, dependencies: [domain] }
      render: { files: '*.tsx', dependencies: [cards, react] }
  card:
    marker: '{name}.tsx'
    requires: [domain]
    entry: index.ts
    modules:
      logic: { files: '*.ts', dependencies: [domain] }
    test:
      modules:
        tests: { files: '*.test.ts', dependencies: [npm:vitest] }
`;

describe('loadConfigData', () => {
  it('turns the language into plain data: dependencies, inputs, surfaces, an entry, a marker and a group', () => {
    assert.deepEqual(load(shop).config, {
      file: 'warp.yaml',
      root: 'project',
      archetypes: {
        ui: {
          name: 'ui',
          requires: ['domain', 'react'],
          modules: [
            {
              kind: 'dir',
              name: 'cards',
              paths: ['{name}'],
              archetype: 'card',
              using: [{ kind: 'required', name: 'domain' }],
              inputs: { domain: { kind: 'required', name: 'domain' } },
            },
            {
              kind: 'files',
              name: 'render',
              patterns: ['*.tsx'],
              using: [
                { kind: 'module', module: 'cards' },
                { kind: 'required', name: 'react' },
              ],
            },
          ],
          exposes: { kind: 'surfaces', surfaces: { render: [{ kind: 'module', module: 'render' }] } },
        },
        card: {
          name: 'card',
          requires: ['domain'],
          modules: [
            { kind: 'files', name: 'logic', patterns: ['*.ts'], using: [{ kind: 'required', name: 'domain' }] },
            { kind: 'test', name: 'tests', patterns: ['*.test.ts'], using: [{ kind: 'package', pattern: 'vitest' }] },
          ],
          identify: { marker: '{name}.tsx' },
          exposes: { kind: 'files', patterns: ['index.ts'], entry: true },
        },
        project: {
          name: 'project',
          description: 'A shop',
          requires: [],
          modules: [
            { kind: 'dir', name: 'domain', paths: ['src/domain'], archetype: 'project.domain', using: [] },
            {
              kind: 'dir',
              name: 'ui',
              paths: ['src/ui'],
              archetype: 'ui',
              using: [
                { kind: 'module', module: 'domain' },
                { kind: 'package', pattern: 'react' },
              ],
              inputs: {
                domain: { kind: 'module', module: 'domain' },
                react: { kind: 'package', pattern: 'react' },
              },
            },
            {
              kind: 'files',
              name: 'main',
              patterns: ['src/main.ts'],
              using: [
                { kind: 'module', module: 'ui', surface: 'render' },
                { kind: 'package', pattern: 'node:*' },
              ],
            },
            {
              kind: 'dir',
              name: 'e2e',
              paths: ['e2e'],
              archetype: 'project.e2e',
              test: true,
              using: [
                {
                  kind: 'package',
                  pattern: 'vitest',
                  group: { at: 'project.test.provides.testing', index: 0, key: 'npm:vitest' },
                },
              ],
            },
          ],
          groups: [
            {
              at: 'project.test.provides.testing',
              refs: [
                {
                  kind: 'package',
                  pattern: 'vitest',
                  group: { at: 'project.test.provides.testing', index: 0, key: 'npm:vitest' },
                },
              ],
              test: true,
            },
          ],
        },
        'project.domain': {
          name: 'project.domain',
          inline: true,
          parent: 'project',
          requires: [],
          modules: [],
        },
        'project.e2e': { name: 'project.e2e', inline: true, parent: 'project', test: true, requires: [], modules: [] },
      },
      tsconfig: ['tsconfig.json'],
    });
  });

  it('names a sibling first, then a module above inside the same archetype, and with top. the outermost', () => {
    const { config } = load(`
project:
  modules:
    domain: { dir: src/domain }
    core: { dir: src/core }
    app:
      dir: src/app
      modules:
        core: { dir: core }
        store: { files: store.ts, dependencies: [core, domain, top.core] }
`);
    assert.deepEqual(config.archetypes['project.app']!.modules[1]!.using, [
      { kind: 'module', module: 'core' },
      { kind: 'module', module: 'domain', up: 1 },
      { kind: 'module', module: 'core', up: 1, top: true },
    ]);
  });

  it('refuses top. naming the module it is written in', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    main: { files: src/main.ts, dependencies: [top.main] }
`),
      ["project.main.dependencies: 'top.main': a module reaches its own files already"],
    );
  });

  it('refuses a name that is nowhere in scope, listing what is', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    domain: { dir: src/domain }
    main: { files: main.ts, dependencies: [domian, domain.api, top.nope, '', npm:, 'a b'] }
`),
      [
        'project.main.dependencies: expected names, such as [domain, ports.projectStore, npm:x]',
        "project.main.dependencies: 'domian': no module or input called domian here; in scope: domain. A package is npm:domian",
        "project.main.dependencies: 'top.nope': no module or input called nope here; in scope: domain",
        "project.main.dependencies: 'a b': no module or input called a b here; in scope: domain",
      ],
    );
  });

  it('points a name missing inside an archetype at its requires', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    domain: { dir: src/domain }
    cards: { dir: 'src/*', archetype: card }
archetypes:
  card:
    modules:
      logic: { files: '*.ts', dependencies: [domain] }
`),
      [
        "card.logic.dependencies: 'domain': no module or input called domain here; in scope: nothing. A module outside card comes in through card.requires",
      ],
    );
  });

  it('refuses a module that shadows an input, in place of reporting the input unused', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    log: { dir: src/log }
    cards: { dir: 'src/*', archetype: card, dependencies: [log] }
archetypes:
  card:
    requires: [log]
    modules:
      log: { files: log.ts }
      logic: { files: '*.ts', dependencies: [log] }
`),
      ['card.log shadows the input log; rename one'],
    );
  });

  it('refuses a requirement nothing uses, and a call site that leaves one unfilled, though a module of its name is in scope', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    domain: { dir: src/domain }
    ui: { dir: src/ui, archetype: ui, dependencies: [domain, npm:react] }
    other: { dir: src/other, archetype: ui }
archetypes:
  ui:
    requires: [domain, react, icons]
    modules:
      render: { files: '*.tsx', dependencies: [domain, react] }
`),
      [
        'ui requires icons, which none of its modules names in dependencies',
        'project.ui uses ui, which requires react; bind the package by name in project.ui.dependencies, { react: npm:react }',
        'project.ui uses ui, which requires icons; name it in project.ui.dependencies',
        'project.other uses ui, which requires domain; name it in project.other.dependencies',
        'project.other uses ui, which requires react; name it in project.other.dependencies',
        'project.other uses ui, which requires icons; name it in project.other.dependencies',
      ],
    );
  });

  it('refuses unknown keys and values of the wrong shape, at every level', () => {
    assert.deepEqual(
      failures(`
layers: {}
project:
  description: 3
  modules:
    both: { dir: a, files: a.ts }
    none: { description: Neither }
    said: { files: s.ts, public: no }
    flat: { files: f.ts, modules: { x: { files: x.ts } } }
    typo: { files: t.ts, dependecies: [x] }
    open: { files: o.ts, exposes: some }
    named: { files: n.ts, archetype: card }
    a.b: { files: ab.ts }
  test:
    exposes: [x]
    kit: []
archetypes:
  project: {}
  card:
    marker: 3
    requires: x
    exposes: { render: [x] }
    usings: []
    test: { requires: 3, modules: { t: { files: '*.test.ts' } } }
`),
      [
        'layers: unknown key; a config takes project, archetypes, rulesets, plugins, tsconfig',
        'archetypes.project: project is the name of the top-level key; give the archetype another name',
        'card: unknown key usings; an archetype takes description, marker, requires, entry, exposes, public, provides, archetypes, modules, test, ruleset',
        'card.test.requires: expected a name or a list of names',
        "card.marker: expected a file pattern, such as '{name}.dom.ts'",
        'card.exposes: expected all, a list of its modules, { files: [...] }, or [] for nothing',
        "project.test: unknown key exposes; the project's test block takes provides, modules, ruleset",
        "project.test: unknown key kit; the project's test block takes provides, modules, ruleset",
        'project.description: expected a string',
        'project.both: a module has dir or files, not both',
        'project.none: expected dir, files or an archetype',
        'project.said.public: expected true, or leave it out',
        'project.flat.modules: a files module has no modules; use dir for a folder of them',
        'project.typo: unknown key dependecies; a module takes description, dir, files, entry, archetype, dependencies, exposes, public, modules, provides, archetypes, test, ruleset',
        'project.open.exposes: expected all, { files: [...] }, or [] for nothing',
        'project.named: an archetype makes a folder module; give it a dir',
        'project.named.files: card defines what is inside; declare files there',
        "project.a.b: a module's name has no dots, not 'a.b'",
        "project.test.exposes: 'x': no module or input called x here; in scope: a.b, both, flat, named, none, open, said, typo",
      ],
    );
  });

  it('refuses a dir that is not folder names and whole-segment stars', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    fine: { dir: [src/ui, 'src/*/x', src/__testHelpers__] }
    two: { dir: '*/*' }
    partial: { dir: 'src/*-x' }
    up: { dir: ../x }
    here: { dir: ./x }
    empty: { dir: src//x }
    deep: { dir: 'src/**' }
`),
      [
        "project.two.dir: one '*' per dir, which names each instance {name}; '*/*' has more",
        "project.up.dir: a dir is folder names or '*', a whole segment each, not '../x'",
        "project.here.dir: a dir is folder names or '*', a whole segment each, not './x'",
        "project.empty.dir: a dir is folder names or '*', a whole segment each, not 'src//x'",
        "project.deep.dir: a dir is folder names or '*', a whole segment each, not 'src/**'",
      ],
    );
  });

  it('refuses an archetype call site that declares what the archetype defines', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    ui: { dir: src/ui, archetype: ui, exposes: [], modules: {}, test: { modules: {} } }
    nowhere: { dir: src/x, archetype: missing }
    loose: { archetype: ui }
archetypes:
  ui: { modules: { render: { files: '*.tsx' } } }
`),
      [
        'project.ui.exposes: ui defines what is inside; declare exposes there',
        'project.ui.modules: ui defines what is inside; declare modules there',
        'project.ui.test.modules: ui defines its test code; declare modules there',
        'project.nowhere.archetype: no archetype called missing here; in scope: ui',
        'project.loose: an archetype makes a folder module; give it a dir',
      ],
    );
  });

  it('refuses a reference to a module that exposes nothing, or to a surface it does not have', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    closed: { dir: src/closed, exposes: [] }
    shut: { files: shut.ts, exposes: [] }
    files: { dir: src/files, exposes: { files: [a.ts] } }
    ui: { dir: src/ui, archetype: ui }
    main: { files: main.ts, dependencies: [closed, shut, files.api, ui.nope] }
archetypes:
  ui:
    exposes: [render]
    modules:
      render: { files: '*.tsx' }
`),
      [
        "project.main.dependencies: 'closed': closed exposes nothing: list what it offers in its exposes, or drop the reference",
        "project.main.dependencies: 'shut': shut exposes nothing: list what it offers in its exposes, or drop the reference",
        "project.main.dependencies: 'files.api': files exposes { files: [a.ts] }, not named surfaces",
        "project.main.dependencies: 'ui.nope': ui (ui) exposes render",
      ],
    );
    assert.deepEqual(
      failures(`
project: { modules: { ui: { dir: src/ui, archetype: ui } } }
archetypes:
  ui:
    exposes: [render, render]
    entry: index.ts
    modules:
      render: { files: '*.tsx' }
`),
      ["ui.exposes: an entry is the module's whole surface; give it entry or exposes"],
    );
  });

  it("refuses a surface of an input that the input's binding does not have", () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    lib: { dir: src/lib, archetype: lib }
    flat: { files: 'src/*.ts' }
    a: { dir: src/a, archetype: card, dependencies: { log: lib }, test: { dependencies: { kit: npm:vitest } } }
    b: { dir: src/b, archetype: card, dependencies: { log: npm:log } }
    c: { dir: src/c, archetype: card, dependencies: { log: lib.api }, test: { dependencies: { kit: npm:vitest } } }
    d: { dir: src/d, archetype: card, dependencies: { log: flat }, test: { dependencies: { kit: npm:vitest } } }
    nest:
      dir: src/nest
      modules:
        inner: { dir: inner, archetype: card, dependencies: { log: lib }, test: { dependencies: { kit: npm:vitest } } }
archetypes:
  card:
    requires: [log]
    modules:
      view: { files: '*.ts', dependencies: [log.render] }
    test:
      requires: [kit]
      modules:
        tests: { files: '*.test.ts', dependencies: [kit] }
  lib:
    exposes: [api]
    modules:
      api: { files: '*.ts' }
`),
      [
        "card.view.dependencies: 'log.render': project.a binds log to lib; lib exposes api",
        'project.b uses card, whose tests require kit; name it in project.b.test.dependencies',
        "card.view.dependencies: 'log.render': project.b binds log to npm:log; a package has no surfaces",
        "card.view.dependencies: 'log.render': project.c binds log to lib.api; lib.api is a surface already",
        "card.view.dependencies: 'log.render': project.d binds log to flat; flat has no named surfaces",
        "card.view.dependencies: 'log.render': project.nest.inner binds log to lib; lib exposes api",
      ],
    );
  });

  it('makes an archetype that only test modules use test code, with the modules written inside it', () => {
    const fixtures = `
project:
  modules:
    src: { dir: src }
  test:
    modules:
      fixtures: { dir: fixtures, archetype: fixture }
archetypes:
  fixture:
    modules:
      helpers: { dir: helpers, modules: { seeds: { files: '*.seed.ts' } } }
`;
    const { archetypes } = load(fixtures).config;
    assert.equal(archetypes.fixture!.test, true);
    assert.equal(archetypes['fixture.helpers']!.test, true);
    assert.equal(archetypes['project.src']!.test, undefined);
    assert.deepEqual(
      failures(fixtures.replace('src: { dir: src }', 'src: { dir: src }\n    more: { dir: more, archetype: fixture }')),
      ['fixture is used by production and test modules; an archetype holds one or the other'],
    );
  });

  it('tells a config with the key root to rename it to project', () => {
    assert.deepEqual(failures('root: { modules: { x: { dir: x, bogus: 1 } } }\nlayers: {}\n'), [
      'root: unknown key; rename it to project',
    ]);
  });

  it('says what project takes when it is not a mapping', () => {
    assert.deepEqual(failures('project: 3\n'), ['project: expected a mapping, project: { modules: ... }']);
  });

  it("refuses requires, dependencies and exposes in the project's test block, since nothing is outside it", () => {
    assert.deepEqual(
      failures(
        "project: { test: { requires: [x], dependencies: [x], exposes: [t], modules: { t: { files: '*.test.ts' } } } }",
      ),
      [
        "project.test: unknown key requires; the project's test block takes provides, modules, ruleset",
        "project.test: unknown key dependencies; the project's test block takes provides, modules, ruleset",
        "project.test: unknown key exposes; the project's test block takes provides, modules, ruleset",
      ],
    );
  });

  it('refuses archetype names and projects of the wrong shape', () => {
    const one = '\nproject: { modules: { x: { dir: x } } }\n';
    assert.deepEqual(failures(`${one}archetypes: [x]`), ['archetypes: expected archetypes by name']);
    assert.deepEqual(failures(`${one}archetypes: { a.b: { modules: {} } }`), [
      "archetypes: a name has no dots, not 'a.b'",
    ]);
  });

  it('refuses modules, names and test blocks of the wrong shape', () => {
    assert.deepEqual(
      failures(`
project:
  bogus: 1
  modules:
    x: 3
    a.b: { dir: ab }
    f: { files: [] }
    i: { dir: i, modules: {}, test: { requires: [y], dependencies: [y] } }
    j: { dir: j, test: 3 }
    k: { dir: k, dependencies: [k, 'npm:', 'virtual:', a.b.c, 'top.', x.y.z] }
    l: { dir: l, dependencies: { a: 3 } }
    m: { dir: m, dependencies: 3 }
`),
      [
        'project: unknown key bogus; the project takes description, provides, modules, test, ruleset',
        'project.x: expected a mapping',
        'project.x: expected dir, files or an archetype',
        "project.a.b: a module's name has no dots, not 'a.b'",
        'project.f.files: expected a file pattern or a list of them',
        "project.i.test.dependencies: adds to the fence that dependencies draws around a module's modules; project.i has no fence",
        'project.i.test.requires: only an archetype requires; a module names what it reaches in dependencies',
        'project.j.test: expected a test block',
        "project.k.dependencies: 'k': a module reaches its own files already",
        "project.k.dependencies: 'npm:': a package has a name",
        "project.k.dependencies: 'virtual:': a package has a name",
        "project.k.dependencies: 'a.b.c': a name is a module, a module and one of its surfaces, or an input",
        "project.k.dependencies: 'top.': a name is a module, a module and one of its surfaces, or an input",
        "project.k.dependencies: 'x.y.z': a name is a module, a module and one of its surfaces, or an input",
        'project.l.dependencies: expected a name for each key',
        'project.m.dependencies: expected a list of names, or a map from name to name',
      ],
    );
  });

  it('refuses a call site that binds one name twice, and test code that offers or provides', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    a: { dir: a }
    b: { dir: b, modules: { log: { files: log.ts } } }
    c: { dir: c, archetype: card, dependencies: [a, b.log, a] }
  test:
    modules:
      fx: { dir: fx, modules: { inner: { dir: i } }, test: { exposes: [inner], provides: [inner] } }
archetypes:
  card:
    requires: [log, a]
    modules:
      view: { files: '*.ts', dependencies: [log, a] }
`),
      [
        'project.c.dependencies: two entries are named a; rename one with a map',
        'project.fx: unknown key test; a module takes description, inherited, dir, files, archetype, of, dependencies, exposes, modules, ruleset',
        'project.fx.test.provides: project.fx is test code; give its modules dependencies',
        'project.fx.test.exposes: project.fx is test code; what it exposes is for tests already',
      ],
    );
  });

  it("refuses an archetype's surfaces of the wrong shape, and a test input in production code", () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    c: { dir: c, archetype: card, dependencies: [g], test: { dependencies: [g] } }
    g: { dir: g }
  test:
    modules:
      fx: { dir: fx, archetype: fixture }
archetypes:
  card:
    requires: [log]
    test: { requires: [kit] }
    exposes: 3
    modules:
      view: { files: '*.ts', dependencies: [log, kit] }
  fixture:
    exposes: [a, a, npm:x]
    modules:
      a: { files: '*.ts', exposes: { files: x.ts, other: 1 } }
`),
      [
        "card.view.dependencies: 'kit': no module or input called kit here; kit is a test input, which only test code may name; in scope: log",
        'card.exposes: expected all, a list of its modules, { files: [...] }, or [] for nothing',
        'fixture.a.exposes: expected all, { files: [...] }, or [] for nothing',
        "fixture.exposes: offers 'a' twice; rename the module at its source",
        "fixture.exposes: 'npm:x': exposes names the module's own modules",
      ],
    );
  });

  it('reads of on a test module as self, or any module named as in dependencies or by its dotted path', () => {
    const yaml = `
project:
  modules:
    d:
      dir: d
      modules: { p: { files: p.ts }, q: { dir: q, modules: { r: { files: r.ts } } } }
      test: { modules: { u: { files: '*.test.ts', of: [self, p, q.r] } } }
    e: { dir: e }
  test:
    modules:
      flat: { dir: tests, of: [d.q.r, e] }
`;
    const { archetypes } = load(yaml).config;
    assert.deepEqual(
      archetypes['project.d']!.modules.find((module) => module.name === 'u')!,
      {
        kind: 'test',
        name: 'u',
        patterns: ['*.test.ts'],
        of: [
          { kind: 'self' },
          { kind: 'module', ref: { kind: 'module', module: 'p' }, path: [] },
          { kind: 'module', ref: { kind: 'module', module: 'q' }, path: ['r'] },
        ],
        using: [],
      },
    );
    assert.deepEqual((archetypes.project!.modules.find((module) => module.name === 'flat') as { of: unknown }).of, [
      { kind: 'module', ref: { kind: 'module', module: 'd' }, path: ['q', 'r'] },
      { kind: 'module', ref: { kind: 'module', module: 'e' }, path: [] },
    ]);
    assert.deepEqual(failures(yaml.replace('of: [d.q.r, e]', 'of: [g, npm:x]')), [
      "project.flat.of: 'g': no module or input called g here; in scope: d, e, flat",
      "project.flat.of: 'npm:x': of opens self or a module, named as in dependencies or by its dotted path",
    ]);
    assert.deepEqual(failures(yaml.replace('of: [d.q.r, e]', 'of: [d.q.s]')), [
      "project.flat.of: 'd.q.s': q declares no module s",
    ]);
    assert.deepEqual(failures('project: { modules: { self: { files: a.ts } } }'), [
      'project.self: self names the module that declares tests in of; give this module another name',
    ]);
  });

  it('keeps a test module from sharing a name with a module beside it', () => {
    assert.deepEqual(
      failures("project: { modules: { d: { dir: d } }, test: { modules: { d: { files: '*.test.ts' } } } }"),
      ['project.test.modules.d: project has a module called d already; give one of them another name'],
    );
  });

  it('keeps tests out of a files module, for the module beside it to declare', () => {
    assert.deepEqual(
      failures("project: { modules: { f: { files: a.ts, test: { modules: { u: { files: '*.test.ts' } } } } } }"),
      [
        "project.f.test: a files module shares project's folder, so project declares its tests: move them to project.test.modules with of: [f]",
      ],
    );
  });

  it('says what a referenced module exposes when a surface is missing, and keeps test surfaces for test code', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    flat: { files: 'a/*.ts' }
    ui: { dir: src/ui, archetype: ui }
    quiet: { dir: src/quiet, archetype: quiet }
    main: { files: main.ts, dependencies: [flat.x, ui.driver, quiet] }
  test:
    modules:
      helpers: { dir: helpers }
      kit: { dir: kit, archetype: kit }
      e2e: { dir: e2e, dependencies: [helpers.x, ui.nope, quiet.nope, kit.x, quiet.driver, ui.driver] }
archetypes:
  ui:
    exposes: [render]
    modules:
      render: { files: '*.tsx' }
    test:
      exposes: [driver]
      modules:
        driver: { files: '*.driver.ts' }
  quiet:
    exposes: []
    test:
      exposes: [driver]
      modules:
        driver: { files: '*.driver.ts' }
  kit:
    modules:
      a: { files: '*.ts' }
`),
      [
        "project.main.dependencies: 'flat.x': flat exposes all its files, not named surfaces",
        "project.main.dependencies: 'ui.driver': driver is a test surface of ui (ui), which only test code may name",
        "project.main.dependencies: 'quiet': quiet (quiet) exposes nothing: list what it offers in its exposes, or drop the reference",
        "project.e2e.dependencies: 'helpers.x': helpers exposes all its files, not named surfaces",
        "project.e2e.dependencies: 'ui.nope': ui (ui) exposes render, driver",
        "project.e2e.dependencies: 'quiet.nope': quiet (quiet) exposes driver",
        "project.e2e.dependencies: 'kit.x': kit (kit) exposes all its files, not named surfaces",
      ],
    );
  });

  it('defaults tsconfig to tsconfig.json, takes a list, and refuses anything else', () => {
    const root = "project: { modules: { src: { files: '**' } } }\n";
    assert.deepEqual(load(root).config.tsconfig, ['tsconfig.json']);
    assert.deepEqual(load(`${root}tsconfig: [a.json, b.json]\n`).config.tsconfig, ['a.json', 'b.json']);
    assert.deepEqual(failures(`${root}tsconfig: []\n`), ['tsconfig: expected a path or a list of paths']);
    assert.throws(() => load('[project]'), /warp\.yaml: expected a mapping, project: \{ modules: \.\.\. \}/);
  });

  it('checks rule ids against the registered rules, and each rule options with its own check', () => {
    assert.deepEqual(
      failures(
        `
project:
  ruleset:
    extends: [shared]
    rules: { file-cycle: { types: count, depth: 1, width: 2 }, module-cycle: { types: ignore } }
  modules:
    src: { files: '**', ruleset: { rules: { module-cycle: { types: sometimes } } } }
    test: { files: '*.test.ts', ruleset: { rules: { '*': off, no-such-rule: off } } }
rulesets:
  shared:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
    rules: { import-outside-reach: { strict: true }, unrelated-file-parts: { maxLines: 0 }, unclaimed-file: off }
`,
        { builtins: warp },
      ),
      [
        'rulesets.shared.rules.import-outside-reach: unknown key strict',
        'rulesets.shared.rules.unrelated-file-parts.maxLines: expected a whole number of at least 1',
        'project.ruleset.rules.file-cycle: unknown key depth, width',
        "project.src.ruleset.rules.module-cycle.types: expected 'count' or 'ignore'",
        'project.test.ruleset.rules: no rule called no-such-rule',
      ],
    );
    const thrower = {
      builtins: {
        rules: [
          {
            id: 'file-cycle',
            parseOptions: () => {
              throw new TypeError('not a config problem');
            },
            check: () => [],
          },
        ],
      },
    };
    assert.throws(
      () => load('project: { modules: {}, ruleset: { rules: { file-cycle: { types: count } } } }\n', thrower),
      TypeError,
    );
  });

  it("joins plugins' rules to the built-in ones under their namespace, ids and options checked alike", () => {
    const limit: FileRule<{ max: number }> = {
      id: 'max-imports',
      defaults: { max: 5 },
      parseOptions: wholeNumberOptions({ max: 5 }),
      check: () => [],
    };
    const builtins = { rules: [builtinRegistry.get('unrelated-file-parts')!] };
    const plugins = { mine: { rules: [limit] } };
    const yaml = `
plugins: { mine: ./rules/mine.ts }
project: { modules: { src: { files: '**', ruleset: { rules: { mine/max-imports: { max: 0 }, max-imports: off } } } } }
`;
    assert.deepEqual(failures(yaml, { builtins, plugins }), [
      'project.src.ruleset.rules.mine/max-imports.max: expected a whole number of at least 1',
      'project.src.ruleset.rules: no rule called max-imports',
    ]);
    assert.deepEqual(
      load("project: { modules: { src: { files: '**' } } }", { builtins, plugins }).rules.map((rule) => rule.id),
      ['unrelated-file-parts', 'mine/max-imports'],
    );
    assert.deepEqual(failures(yaml.replace('mine/max-imports: { max: 0 }, max-imports: off', ''), { builtins }), [
      'plugins.mine: not loaded; warp loads each plugin from its path before reading the config',
    ]);
    assert.deepEqual(failures('plugins: [./x.ts]\nproject: {}\n'), [
      'plugins: expected plugin paths by namespace, { wt: ./rules/wt.ts }',
    ]);
  });

  it("offers a plugin's rulesets to extends under its namespace", () => {
    const limit: FileRule = { id: 'max-imports', check: () => [] };
    const plugins = { mine: { rules: [limit], rulesets: { strict: { rules: { 'mine/max-imports': 'on' } } } } };
    const yaml = `
plugins: { mine: ./rules/mine.ts }
project: { modules: {}, ruleset: { extends: [mine:strict] } }
`;
    assert.deepEqual(load(yaml, { builtins: warp, plugins }).config.archetypes.project!.ruleset, [
      { 'mine/max-imports': true },
    ]);
    for (const rulesets of [[], null, 'strict'])
      assert.throws(
        () => load(yaml, { plugins: { mine: { rules: [], rulesets } } }),
        /plugins\.mine: expected rulesets by name/,
      );
    assert.throws(
      () => load('project: {}', { plugins: { warp: { rules: [] } } }),
      /plugins\.warp: warp is the namespace/,
    );
  });

  it('refuses rule settings of the wrong shape', () => {
    assert.deepEqual(
      failures(`
project:
  ruleset: { rules: { '*': {}, unrelated-file-parts: 3, complex-function: [x] } }
  modules: { src: { files: '**', ruleset: { rules: all } } }
  test: { ruleset: { rules: { '*': on } } }
`),
      [
        'project.ruleset.rules.*: expected off; turn rules on by name, or extend a ruleset such as warp:boundaries',
        'project.ruleset.rules.unrelated-file-parts: expected on, off or options',
        'project.ruleset.rules.complex-function: expected on, off or options',
        'project.test.ruleset.rules.*: expected off; turn rules on by name, or extend a ruleset such as warp:boundaries',
        'project.src.ruleset.rules: expected off or rule settings by id',
      ],
    );
  });

  it('reports a repeated mistake once', () => {
    assert.deepEqual(failures("project: { modules: { src: { files: '**', dependencies: [icons, icons] } } }"), [
      "project.src.dependencies: 'icons': no module or input called icons here; in scope: nothing. A package is npm:icons",
    ]);
  });
});

describe('loadConfig', () => {
  const source = (yaml: string, lines: Record<string, number> = {}): ConfigSource => ({
    file: 'warp.yaml',
    read: async () => ({ raw: parse(yaml), plugins: {}, lines: new Map(Object.entries(lines)), digest: 'abc' }),
  });

  it('loads the config a source reads, with its lines and digest', async () => {
    const loaded = await loadConfig(source("project: { modules: { src: { files: '**' } } }", { project: 1 }));
    const { root, archetypes } = loaded.config;
    assert.deepEqual(
      archetypes[root]?.modules.map((module) => module.name),
      ['src'],
    );
    assert.deepEqual([...loaded.lines], [['project', 1]]);
    assert.equal(loaded.digest, 'abc');
  });

  it("places a config error on the source's lines", async () => {
    const yaml = 'project: { modules: { src: { files: x, dependencies: [icons] } } }';
    await assert.rejects(loadConfig(source(yaml, { 'project.src.dependencies': 3 })), (error) => {
      assert.ok(error instanceof ConfigError);
      assert.match(error.message, /^warp\.yaml:3: project\.src\.dependencies/);
      return true;
    });
  });

  it('lets any other error through as it is', async () => {
    const failing: ConfigSource = { file: 'warp.yaml', read: () => Promise.reject(new Error('disk')) };
    await assert.rejects(loadConfig(failing), { message: 'disk' });
  });
});
