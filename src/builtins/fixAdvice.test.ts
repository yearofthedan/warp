import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { fixSteps, sentence } from './advice.ts';
import { loadConfigData } from '../app/load.ts';
import { fixesFor, sitesOf } from '../domain/fixes/fixes.ts';
import { type Folders, resolveModel } from '../domain/model/resolve.ts';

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
  'src/main.ts',
  'src/help/a.ts',
  'src/help/b.ts',
  'src/domain/order.ts',
  'src/domain/price.ts',
  'src/ui/shared.ts',
  'src/ui/a/a.dom.ts',
  'src/ui/a/a.ts',
  'src/ui/a/a.page.ts',
  'src/ui/a/c/c.dom.ts',
  'src/ui/a/c/c.ts',
  'src/ui/b/b.dom.ts',
  'src/ui/b/b.ts',
  'src/ui/b/b.page.ts',
  'src/log/log.ts',
  'src/log/log.test.ts',
  'e2e/flow.test.ts',
];

const yaml = `
project:
  modules:
    helpers: { files: 'src/help/*.ts', exposes: { files: src/help/a.ts } }
    domain: { dir: src/domain, exposes: { files: order.ts } }
    ui: { dir: src/ui, archetype: ui, dependencies: [log] }
    main: { files: src/main.ts, dependencies: [ui] }
    log:
      dir: src/log
      test: { modules: { tests: { files: '*.test.ts', of: [self] } } }
  test:
    modules:
      e2e: { dir: e2e, dependencies: [ui] }
archetypes:
  card:
    marker: '{name}.dom.ts'
    requires: [log]
    exposes: [render]
    modules:
      sub: { dir: '*', archetype: card, dependencies: [log] }
      logic: { files: '*.ts', dependencies: [log] }
      render: { files: '{name}.dom.ts', dependencies: [logic, sub.render] }
    test:
      modules:
        pages: { files: '*.page.ts' }
  ui:
    requires: [log]
    modules:
      cards: { dir: '*', archetype: card, dependencies: [log] }
      shared: { files: shared.ts }
`;

const setup = (files = paths, text = yaml) => {
  const { config } = loadConfigData(parse(text));
  return { config, model: resolveModel(config, folders(files), files) };
};

const advice = (from: string, to: string, files = paths, text = yaml): string => {
  const { config, model } = setup(files, text);
  const fixes = fixesFor(config, model, from, to);
  return fixes === undefined ? 'no declared path' : sentence(fixSteps(model, fixes));
};

describe('fixes for an import outside reach', () => {
  it('names the dependencies, nearest first, whose module can name the target', () => {
    assert.equal(advice('src/main.ts', 'src/domain/order.ts'), 'add domain to project.main.dependencies');
  });

  it('opens the module that keeps the file private, then names the dependencies to extend', () => {
    assert.equal(
      advice('src/main.ts', 'src/domain/price.ts'),
      "add 'price.ts' to the files of project.domain.exposes and add domain to project.main.dependencies",
    );
    assert.equal(
      advice('src/main.ts', 'src/help/b.ts'),
      "add 'src/help/b.ts' to the files of project.helpers.exposes and add helpers to project.main.dependencies",
    );
  });

  it('opens what an empty list closes: a file of the module, or the module inside that holds it', () => {
    const files = ['src/main.ts', 'src/domain/order.ts', 'src/ui/shared.ts', 'src/help/a.ts'];
    const closed = `
project:
  modules:
    domain: { dir: src/domain, exposes: [] }
    ui: { dir: src/ui, exposes: [], modules: { shared: { files: shared.ts } } }
    help: { files: 'src/help/*.ts', exposes: [] }
    main: { files: src/main.ts }
`;
    assert.equal(
      advice('src/main.ts', 'src/domain/order.ts', files, closed),
      "add 'order.ts' to the files of project.domain.exposes and add domain to project.main.dependencies",
    );
    assert.equal(
      advice('src/main.ts', 'src/ui/shared.ts', files, closed),
      'add shared to project.ui.exposes and add ui.shared to project.main.dependencies',
    );
    assert.equal(
      advice('src/main.ts', 'src/help/a.ts', files, closed),
      "add 'src/help/a.ts' to the files of project.help.exposes and add help to project.main.dependencies",
    );
  });

  it('opens a surface on the archetype, and names every module that shares it', () => {
    assert.equal(advice('src/main.ts', 'src/ui/a/a.ts'), 'add logic to card.exposes (all 3 card modules)');
    assert.equal(advice('src/main.ts', 'src/ui/a/c/c.ts'), 'add logic and sub to card.exposes (all 3 card modules)');
  });

  it("requires what sits beside the archetype's modules, bound where each one is used", () => {
    const required =
      'add shared to card.requires, bound in the dependencies of card.sub and ui.cards and add shared to card.render.dependencies';
    assert.equal(advice('src/ui/a/a.dom.ts', 'src/ui/shared.ts'), required);
    assert.equal(advice('src/ui/a/c/c.dom.ts', 'src/ui/shared.ts'), required);
  });

  it('binds a requires at every use of the archetype, one with no instance yet included', () => {
    const flat = paths.filter((path) => !path.startsWith('src/ui/a/c/'));
    assert.equal(
      advice('src/ui/a/a.dom.ts', 'src/ui/shared.ts', flat),
      'add shared to card.requires, bound in the dependencies of card.sub and ui.cards and add shared to card.render.dependencies',
    );
  });

  it('requires what sits beside an archetype further out, through each archetype between', () => {
    assert.equal(
      advice('src/ui/a/a.dom.ts', 'src/domain/order.ts'),
      'add domain to card.requires, bound in the dependencies of card.sub and ui.cards, add domain to ui.requires, bound in the dependencies of project.ui and add domain to card.render.dependencies',
    );
  });

  it('adds what a module inside a fence needs to the fence and to the module, its tests to test.dependencies', () => {
    const fenced = `
project:
  modules:
    domain: { dir: src/domain }
    log: { dir: src/log }
    help:
      dir: src/help
      dependencies: [log]
      modules:
        a: { files: a.ts, dependencies: [log] }
        b: { files: b.ts }
      test: { modules: { tests: { files: '*.test.ts', of: [b] } } }
`;
    const files = ['src/domain/order.ts', 'src/log/log.ts', 'src/help/a.ts', 'src/help/b.ts', 'src/help/b.test.ts'];
    assert.equal(
      advice('src/help/a.ts', 'src/domain/order.ts', files, fenced),
      'add domain to project.help.dependencies and add domain to project.help.a.dependencies',
    );
    assert.equal(
      advice('src/help/b.test.ts', 'src/domain/order.ts', files, fenced),
      'add domain to project.help.test.dependencies and add domain to project.help.tests.dependencies',
    );
    assert.equal(
      advice('src/help/b.test.ts', 'src/log/log.ts', files, fenced),
      'add log to project.help.tests.dependencies',
    );
  });

  it('opens the module a test sits in with of: [self], ahead of any other fix', () => {
    const plain = paths.filter((path) => path !== 'e2e/flow.test.ts');
    assert.equal(
      advice(
        'src/log/log.test.ts',
        'src/log/log.ts',
        plain,
        yaml.replace("'*.test.ts', of: [self] }", "'*.test.ts' }"),
      ),
      'add self to project.log.tests.of',
    );
  });

  it('opens the module above a nested test module with of on that test module, since a test module holding it passes none of its grants down', () => {
    const nested = `
project:
  modules:
    log:
      dir: src/log
      test: { modules: { kit: { dir: kit, modules: { steps: { files: '*.steps.ts' } } } } }
`;
    const files = ['src/log/log.ts', 'src/log/kit/a.steps.ts'];
    assert.equal(
      advice('src/log/kit/a.steps.ts', 'src/log/log.ts', files, nested),
      'add log to project.log.kit.steps.of',
    );
  });

  it('opens a part of the module a test sits in with of, where the part keeps the file to itself', () => {
    const hidden = yaml.replace(
      "logic: { files: '*.ts', dependencies: [log] }",
      "logic: { files: '*.ts', dependencies: [log], exposes: { files: 'c/*.ts' } }",
    );
    assert.equal(advice('src/ui/a/a.page.ts', 'src/ui/a/a.ts', paths, hidden), 'add logic to card.pages.of');
    assert.equal(advice('src/ui/a/a.page.ts', 'src/ui/a/a.ts'), 'add logic to card.pages.dependencies');
  });

  it('names a module beside a holder inside the same archetype', () => {
    assert.equal(advice('src/log/log.test.ts', 'src/ui/shared.ts'), 'add ui to project.log.tests.dependencies');
  });

  it('offers no fix that would make the two modules use each other', () => {
    assert.equal(advice('src/log/log.ts', 'src/ui/shared.ts'), 'no declared path');
  });

  it('passes test code up through each module above it in a test surface, never in exposes', () => {
    assert.equal(
      advice('e2e/flow.test.ts', 'src/ui/a/a.page.ts'),
      'add pages to card.test.exposes (all 3 card modules) and add cards to ui.test.exposes',
    );
  });

  it('finds no path between modules declared from one folder pattern, or from a module to one that uses it', () => {
    assert.equal(advice('src/ui/a/a.ts', 'src/ui/b/b.ts'), 'no declared path');
    assert.equal(advice('src/ui/a/a.page.ts', 'src/ui/b/b.page.ts'), 'no declared path');
    assert.equal(advice('src/ui/shared.ts', 'src/main.ts'), 'no declared path');
  });

  it('names a module beside the holder of an inline module, from the module inside it', () => {
    const files = ['src/domain/order.ts', 'src/adapters/db/db.ts', 'src/adapters/db/db.test.ts'];
    const { config } = loadConfigData(
      parse(`
project:
  modules:
    domain: { dir: src/domain }
    adapters:
      dir: src/adapters
      modules:
        db:
          dir: db
          test: { modules: { tests: { files: '*.test.ts', of: [self] } } }
`),
    );
    const model = resolveModel(config, folders(files), files);
    const fixed = (from: string) => sentence(fixSteps(model, fixesFor(config, model, from, 'src/domain/order.ts')!));
    assert.equal(fixed('src/adapters/db/db.ts'), 'add domain to project.adapters.db.dependencies');
    assert.equal(fixed('src/adapters/db/db.test.ts'), 'add domain to project.adapters.db.tests.dependencies');
  });

  it('offers a group in place of the names it holds, only where the module already reaches the rest of it', () => {
    const files = [
      'src/domain/order.ts',
      'src/project/project.ts',
      'src/engine/imports/imports.ts',
      'src/engine/rename/rename.ts',
      'src/engine/move/move.ts',
    ];
    const { config } = loadConfigData(
      parse(`
project:
  provides: { known: [domain], base: [domain, project] }
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    engine:
      dir: src/engine
      modules:
        imports: { dir: imports, dependencies: [domain] }
        rename: { dir: rename, dependencies: ['npm:ts-morph'] }
        move: { dir: move, dependencies: [base] }
  test:
    provides: { testing: [project] }
`),
    );
    const model = resolveModel(config, folders(files), files);
    const fixed = (from: string) => sentence(fixSteps(model, fixesFor(config, model, from, 'src/project/project.ts')!));
    assert.equal(
      fixed('src/engine/imports/imports.ts'),
      'add base to project.engine.imports.dependencies in place of domain',
    );
    assert.equal(fixed('src/engine/rename/rename.ts'), 'add project to project.engine.rename.dependencies');
  });

  it('offers a group of the one name alone, and never where a nearer module shadows a name the group holds', () => {
    const files = [
      'src/domain/order.ts',
      'src/project/project.ts',
      'src/engine/domain/d.ts',
      'src/engine/imports/i.ts',
    ];
    const { config } = loadConfigData(
      parse(`
project:
  provides: { base: [domain, project], tools: [project] }
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    engine:
      dir: src/engine
      modules:
        domain: { dir: domain }
        imports: { dir: imports, dependencies: [domain] }
`),
    );
    const model = resolveModel(config, folders(files), files);
    assert.equal(
      sentence(fixSteps(model, fixesFor(config, model, 'src/engine/imports/i.ts', 'src/project/project.ts')!)),
      'add tools to project.engine.imports.dependencies',
    );
  });

  it('requires a module from above an inline module that holds the archetype', () => {
    const nested = `
project:
  modules:
    domain: { dir: src/domain }
    area:
      dir: src/area
      modules:
        comps: { dir: '*', archetype: comp }
archetypes:
  comp:
    modules:
      logic: { files: '*.ts' }
`;
    const files = ['src/domain/order.ts', 'src/area/a/a.ts'];
    assert.equal(
      advice('src/area/a/a.ts', 'src/domain/order.ts', files, nested),
      'add domain to comp.requires, bound in the dependencies of project.area.comps and add domain to comp.logic.dependencies',
    );
  });

  describe('for a test in one use of an archetype', () => {
    const files = [
      'src/ports/fs.ts',
      'src/clock/clock.ts',
      'src/tools/move/move.test.ts',
      'src/tools/rename/rename.test.ts',
    ];
    const tools = (move: string, tests = '') => `
project:
  modules:
    ports: { dir: src/ports }
    clock: { dir: src/clock }
    move: { dir: src/tools/move, archetype: tool${move} }
    rename: { dir: src/tools/rename, archetype: tool, test: { dependencies: [ports] } }
  test:
    provides: { outside: [clock, ports] }
archetypes:
  tool:
    test:
      ${tests}
      modules: { tests: { files: '*.test.ts'${tests && ', dependencies: [ports]'} } }
`;
    const fixed = (text: string, to = 'src/ports/fs.ts') => advice('src/tools/move/move.test.ts', to, files, text);

    it('extends the test.dependencies of that use alone', () => {
      assert.equal(fixed(tools('')), 'add ports to project.move.test.dependencies');
    });

    it('offers a group in place of what the use already names for its tests', () => {
      assert.equal(
        fixed(tools(', test: { dependencies: [clock] }')),
        'add outside to project.move.test.dependencies in place of clock',
      );
    });

    it('keeps an entry that fills a slot out of the group it offers', () => {
      const slotted = tools(', test: { dependencies: [ports] }', 'requires: [ports]');
      assert.equal(fixed(slotted, 'src/clock/clock.ts'), 'add clock to project.move.test.dependencies');
    });

    it('offers nothing where the name already fills a slot with another module', () => {
      const slotted = tools(', test: { dependencies: { ports: clock } }', 'requires: [ports]');
      assert.equal(fixed(slotted), 'no declared path');
    });

    it('requires it only in the archetypes that hold the use', () => {
      const nested = `
project:
  modules:
    ports: { dir: src/ports }
    tools: { dir: src/tools, archetype: tools }
archetypes:
  tools:
    modules:
      move: { dir: move, archetype: tool }
      rename: { dir: rename, archetype: tool }
  tool:
    test: { modules: { tests: { files: '*.test.ts' } } }
`;
      assert.equal(
        fixed(nested),
        'add ports to tools.test.requires, bound in the test.dependencies of project.tools and add ports to tools.move.test.dependencies',
      );
    });
  });

  it('names a module that a nearer one shadows with top., and offers no name where top. cannot reach', () => {
    const shadowed = `
project:
  modules:
    core: { dir: src/core }
    feat:
      dir: src/feat
      modules:
        core: { dir: core }
        sub:
          dir: sub
          modules:
            core: { dir: core }
            leaf: { files: leaf.ts }
`;
    const files = ['src/core/a.ts', 'src/feat/core/b.ts', 'src/feat/sub/core/c.ts', 'src/feat/sub/leaf.ts'];
    assert.equal(
      advice('src/feat/sub/leaf.ts', 'src/core/a.ts', files, shadowed),
      'add top.core to project.feat.sub.leaf.dependencies',
    );
    assert.equal(advice('src/feat/sub/leaf.ts', 'src/feat/core/b.ts', files, shadowed), 'no declared path');
  });

  it('names the one surface that holds the target, ahead of the whole module', () => {
    const files = ['src/main.ts', 'src/ui/view.tsx'];
    const { config } = loadConfigData(
      parse(`
project:
  modules:
    ui: { dir: src/ui, archetype: ui }
    main: { files: src/main.ts }
archetypes:
  ui:
    exposes: [render]
    modules:
      render: { files: '*.tsx' }
`),
    );
    const model = resolveModel(config, folders(files), files);
    assert.equal(
      sentence(fixSteps(model, fixesFor(config, model, 'src/main.ts', 'src/ui/view.tsx')!)),
      'add ui.render to project.main.dependencies',
    );
  });

  it('refuses a dependency that would make a loop, unless only tests complete it', () => {
    const files = ['src/a/a.ts', 'src/a/a.test.ts', 'src/b/b.ts'];
    const text = (production: string, tests: string) => `
project:
  modules:
    a:
      dir: src/a
      dependencies: [${production}]
      test: { modules: { tests: { files: '*.test.ts', of: [self], dependencies: [${tests}] } } }
    b: { dir: src/b }
`;
    assert.equal(advice('src/b/b.ts', 'src/a/a.ts', files, text('b', '')), 'no declared path');
    assert.equal(advice('src/b/b.ts', 'src/a/a.ts', files, text('', 'b')), 'add a to project.b.dependencies');
  });

  it("lists the one dependencies list that grants a file its reach, a test module's own included", () => {
    const { config, model } = setup();
    const labels = (file: string) => sitesOf(config, model, file).map((site) => site.label);
    assert.deepEqual(labels('src/ui/a/a.ts'), ['card.logic.dependencies']);
    assert.deepEqual(labels('src/ui/a/a.page.ts'), ['card.pages.dependencies']);
    assert.deepEqual(labels('e2e/flow.test.ts'), ['project.e2e.dependencies']);
    assert.deepEqual(labels('src/ui/notes.md'), []);
  });

  it('adds a reference to the one list a site names', () => {
    const { config, model } = setup();
    const ref = { kind: 'package', pattern: 'x' } as const;
    const [logic] = sitesOf(config, model, 'src/ui/a/a.ts');
    const declared = logic!.add(config, ref);
    assert.deepEqual(
      declared.archetypes.card!.modules.map((module) => module.using.at(-1)),
      [{ kind: 'required', name: 'log' }, ref, { kind: 'module', module: 'sub', surface: 'render' }, undefined],
    );
    assert.equal(declared.archetypes.ui, config.archetypes.ui);
  });
});
