import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import type { ExternalImport, ImportEdge, FileFacts } from '../domain/facts/facts.ts';
import { builtinRules, warp } from '../builtins/index.ts';
import { checkModel } from './checkModel.ts';
import type { ConfigData } from '../domain/config/data.ts';
import { loadConfigData } from './load.ts';

import { type Folders, type Model, resolveModel } from '../domain/model/resolve.ts';

const importRules = builtinRules.filter((rule) => rule.id !== 'dead-config' && rule.id !== 'unclaimed-file');
const builtin = (id: string) => builtinRules.find((rule) => rule.id === id)!;
const duplicateExposure = builtin('duplicate-exposure');
const packageOutsideReach = builtin('package-outside-reach');

const folders = (paths: readonly string[]): Folders => {
  const dirs = new Set(
    paths.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_, at, all) => all.slice(0, at + 1).join('/')),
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

const projectFiles = [
  'src/main.ts',
  'src/domain/order.ts',
  'src/domain/price.ts',
  'src/strings/root.ts',
  'src/runner/contract.ts',
  'src/runner/driver.ts',
  'src/ui/shared.ts',
  'src/ui/notes.md',
  'src/ui/strings/en.ts',
  'src/ui/a/a.dom.ts',
  'src/ui/a/a.ts',
  'src/ui/a/a.page.ts',
  'src/ui/a/a.test.ts',
  'src/ui/a/b/b.dom.ts',
  'src/ui/a/b/b.ts',
  'src/ui/a/b/b.page.ts',
  'src/ui/a/b/c/c.dom.ts',
  'src/ui/a/b/c/c.page.ts',
  'src/ui/d/d.dom.ts',
];

const load = (yaml: string): ConfigData => {
  const raw = parse(yaml);
  return loadConfigData(
    {
      ...raw,
      project: {
        ruleset: { extends: ['warp:boundaries', 'warp:cohesion', 'warp:coupling', 'warp:exposure'] },
        ...raw.project,
      },
    },
    { builtins: warp },
  ).config;
};

const structure = `
project:
  modules:
    strings: { dir: src/strings }
    runner: { dir: src/runner, archetype: runner }
    domain: { dir: src/domain, dependencies: ['node:*', npm:lodash.get] }
    ui: { dir: src/ui, archetype: ui, dependencies: [runner, domain] }
    main: { files: src/main.ts, dependencies: [ui] }
archetypes:
  runner:
    exposes: [contract, rest]
    modules:
      contract: { files: contract.ts }
      rest: { files: '**', dependencies: [contract] }
  card:
    marker: '{name}.dom.ts'
    requires: [runner, strings]
    exposes: [render, page]
    modules:
      sub: { dir: '*', archetype: card, dependencies: [runner, strings] }
      logic: { files: '*.ts', dependencies: [strings] }
      render: { files: '{name}.dom.ts', dependencies: [logic, sub.render] }
      page: { files: '*.page.ts', dependencies: [render, sub.page] }
      spec: { files: '*.test.ts', dependencies: [logic, page, runner.contract, npm:vitest] }
  ui:
    requires: [runner, domain]
    modules:
      strings: { dir: strings }
      cards: { dir: '*', archetype: card, dependencies: [runner, strings] }
      shared: { files: shared.ts, dependencies: [strings, domain] }
`;

const setup = (): { config: ConfigData; model: Model } => {
  const config = load(structure);
  return { config, model: resolveModel(config, folders(projectFiles), projectFiles) };
};

let config: ConfigData;
let model: Model;
beforeEach(() => {
  ({ config, model } = setup());
});
const edge = (from: string, to: string, extra: Partial<ImportEdge> = {}): ImportEdge => ({
  from,
  to,
  specifier: `./${to}`,
  names: ['x'],
  typeOnly: false,
  line: 1,
  ...extra,
});

const external = (from: string, specifier: string, extra: Partial<ExternalImport> = {}): ExternalImport => ({
  from,
  package: specifier.split('/')[0]!,
  specifier,
  names: ['x'],
  typeOnly: false,
  line: 1,
  ...extra,
});

const facts = (path: string, imports: ImportEdge[], externals: ExternalImport[] = []): FileFacts => ({
  path,
  lines: 10,
  imports,
  externals,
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

const documented = (docs: Record<string, string>) =>
  importRules.map((rule) => (docs[rule.id] ? { ...rule, docs: docs[rule.id] } : rule));

describe('checkModel', () => {
  const check = (files: FileFacts[], docs = {}) => checkModel(config, model, { files }, documented(docs));

  it('reports one import-outside-reach finding per file pair outside reach, valued by the names imported', () => {
    const findings = check([
      facts('src/ui/a/a.ts', [
        edge('src/ui/a/a.ts', 'src/ui/a/a.dom.ts', { names: ['render'], line: 3, typeOnly: true }),
        edge('src/ui/a/a.ts', 'src/ui/a/a.dom.ts', { names: ['render', 'mount'], line: 4 }),
        edge('src/ui/a/a.ts', 'src/ui/strings/en.ts'),
      ]),
    ]);
    assert.deepEqual(findings, [
      {
        rule: 'import-outside-reach',
        key: 'import-outside-reach:src/ui/a/a.ts->src/ui/a/a.dom.ts',
        file: 'src/ui/a/a.ts',
        line: 3,
        module: 'src/ui/a:logic',
        value: 2,
        message:
          "src/ui/a/a.ts (logic of card src/ui/a) imports src/ui/a/a.dom.ts (render of card src/ui/a), which is outside logic's reach. No declared path allows this: either the import or the structure is wrong.",
        details: {
          from: 'src/ui/a:logic',
          to: 'src/ui/a:render',
          reason: 'not-in-dependencies',
          edges: [
            edge('src/ui/a/a.ts', 'src/ui/a/a.dom.ts', { names: ['render'], line: 3, typeOnly: true }),
            edge('src/ui/a/a.ts', 'src/ui/a/a.dom.ts', { names: ['render', 'mount'], line: 4 }),
          ],
        },
      },
    ]);
  });

  it('says which module keeps a file private, and what it exposes instead', () => {
    const [finding] = check([
      facts('src/main.ts', [edge('src/main.ts', 'src/ui/a/a.ts', { names: [], typeOnly: true })]),
    ]);
    assert.equal(finding?.value, 1);
    assert.equal(
      finding?.message,
      'src/main.ts (main of the project) imports types from src/ui/a/a.ts (logic of card src/ui/a), which src/ui/a keeps private (it exposes render, page). Import what src/ui/a exposes instead. Or, if src/ui/a/a.ts should be public, add logic to card.exposes (all 4 card modules).',
    );
    assert.deepEqual(finding?.details, {
      from: '(project):main',
      to: 'src/ui/a:logic',
      reason: 'private',
      hiddenBy: 'src/ui/a',
      edges: [edge('src/main.ts', 'src/ui/a/a.ts', { names: [], typeOnly: true })],
    });
  });

  it('tells a module that reaches above itself to require what it needs, and says when no declared path allows an import', () => {
    const [domain, card] = check([
      facts('src/domain/order.ts', [edge('src/domain/order.ts', 'src/main.ts')]),
      facts('src/ui/a/a.dom.ts', [edge('src/ui/a/a.dom.ts', 'src/ui/shared.ts', { typeOnly: true })]),
    ]);
    assert.equal(
      domain?.message,
      "src/domain/order.ts (project.domain src/domain) imports src/main.ts (main of the project), which is outside domain's reach. No declared path allows this: either the import or the structure is wrong.",
    );
    assert.equal(
      card?.message,
      'src/ui/a/a.dom.ts (render of card src/ui/a) imports types from src/ui/shared.ts (shared of ui src/ui), which is above src/ui/a. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add shared to card.requires, bound in the dependencies of card.sub and ui.cards and add shared to card.render.dependencies. (+2 more in reach)',
    );
  });

  it('names the nearest using that would grant reach, and counts the rest of the reach', () => {
    const [shared, test, runner] = check([
      facts('src/ui/shared.ts', [edge('src/ui/shared.ts', 'src/runner/driver.ts')]),
      facts('src/ui/a/a.test.ts', [edge('src/ui/a/a.test.ts', 'src/runner/driver.ts')]),
      facts('src/runner/contract.ts', [edge('src/runner/contract.ts', 'src/runner/driver.ts')]),
    ]);
    assert.equal(
      shared!.message,
      "src/ui/shared.ts (shared of ui src/ui) imports src/runner/driver.ts (rest of runner src/runner), which is outside shared's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add runner to ui.shared.dependencies. (+2 more in reach)",
    );
    assert.match(test!.message, / If the dependency is intended, add runner to card\.spec\.dependencies\. \(\+4 more/);
    assert.match(runner!.message, /outside contract's reach\. No declared path allows this/);
  });

  it('says a loose target is in no module yet, so the fix is giving it one', () => {
    const [finding] = check([facts('src/ui/a/a.ts', [edge('src/ui/a/a.ts', 'src/ui/notes.md')])]);
    assert.equal(
      finding!.message,
      "src/ui/a/a.ts (logic of card src/ui/a) imports src/ui/notes.md (loose in ui src/ui), which is in no module yet. Add a module that holds src/ui/notes.md, then add it to the importer's dependencies if the dependency is intended.",
    );
    assert.equal((finding!.details as { reason: string }).reason, 'loose');
  });

  it('judges an import on the file its specifier names, so a barrel on a surface lets it through', () => {
    const findings = check([
      facts('src/main.ts', [
        edge('src/main.ts', 'src/ui/a/a.ts', { via: 'src/ui/a/a.dom.ts' }),
        edge('src/main.ts', 'src/ui/a/b/b.dom.ts', { via: 'src/ui/a/b/b.ts' }),
      ]),
    ]);
    assert.deepEqual(
      findings.map((finding) => finding.key),
      ['import-outside-reach:src/main.ts->src/ui/a/b/b.ts'],
    );
  });

  it("skips a loose file's imports, a file's imports of its own part, and files outside the model", () => {
    assert.deepEqual(
      check([
        facts('src/ui/notes.md', [edge('src/ui/notes.md', 'src/ui/a/a.ts')]),
        facts('src/ui/a/a.ts', [edge('src/ui/a/a.ts', 'src/ui/a/a.ts'), edge('src/ui/a/a.ts', 'elsewhere.ts')]),
        facts('src/ui/a/b/b.ts', [edge('src/ui/a/b/b.ts', 'src/ui/a/b/b.ts', { via: 'src/ui/a/b/b.dom.ts' })]),
      ]).map((finding) => finding.key),
      ['import-outside-reach:src/ui/a/b/b.ts->src/ui/a/b/b.dom.ts'],
    );
  });

  it("attaches each rule's docs when given, and leaves the key out otherwise", () => {
    const imports = [facts('src/ui/a/a.ts', [edge('src/ui/a/a.ts', 'src/ui/a/a.dom.ts')])];
    assert.equal(check(imports, { 'import-outside-reach': 'https://docs' })[0]?.docs, 'https://docs');
    assert.ok(!('docs' in check(imports)[0]!));
  });
});

describe('package-outside-reach', () => {
  const check = (files: FileFacts[], docs = {}) =>
    checkModel(config, model, { files }, documented(docs)).filter(
      (finding) => finding.rule === 'package-outside-reach',
    );
  const keys = (files: FileFacts[]) => check(files).map((finding) => finding.key);

  it('passes a package a using in reach lists, by name or by specifier, and its subpaths', () => {
    assert.deepEqual(
      keys([
        facts(
          'src/ui/a/a.test.ts',
          [],
          [external('src/ui/a/a.test.ts', 'vitest'), external('src/ui/a/a.test.ts', 'vitest/config')],
        ),
        facts(
          'src/domain/order.ts',
          [],
          [
            external('src/domain/order.ts', 'node:fs/promises', { package: 'node:fs' }),
            external('src/domain/order.ts', 'lodash.get'),
          ],
        ),
      ]),
      [],
    );
  });

  it('reports one finding per file and package outside reach, valued by the names imported', () => {
    const edges = [
      external('src/ui/a/a.test.ts', 'react', { names: ['useState'], line: 2, typeOnly: true }),
      external('src/ui/a/a.test.ts', 'react/jsx-runtime', { package: 'react', names: ['jsx', 'useState'], line: 3 }),
    ];
    assert.deepEqual(check([facts('src/ui/a/a.test.ts', [], [external('src/ui/a/a.test.ts', 'vitest'), ...edges])]), [
      {
        rule: 'package-outside-reach',
        key: 'package-outside-reach:src/ui/a/a.test.ts->react',
        file: 'src/ui/a/a.test.ts',
        line: 2,
        module: 'src/ui/a:spec',
        value: 2,
        message:
          "src/ui/a/a.test.ts (spec of card src/ui/a) imports react, react/jsx-runtime, a package outside spec's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add npm:react to card.spec.dependencies. (+1 more in reach)",
        details: { from: 'src/ui/a:spec', package: 'react', edges },
      },
    ]);
  });

  it("grants a dir module's packages to its files, and names the using to add a package to", () => {
    const [logic, domain] = check([
      facts('src/ui/a/a.ts', [], [external('src/ui/a/a.ts', 'node:fs', { names: [], typeOnly: true })]),
      facts('src/domain/order.ts', [], [external('src/domain/order.ts', 'lodashxget')]),
    ]);
    assert.equal(
      logic?.message,
      "src/ui/a/a.ts (logic of card src/ui/a) imports types from node:fs, a package outside logic's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add node:fs to card.logic.dependencies.",
    );
    assert.equal(logic?.value, 1);
    assert.match(
      domain!.message,
      /If the dependency is intended, add npm:lodashxget to project\.domain\.dependencies\. \(\+2 more in reach\)$/,
    );
  });

  it('reports only the imports of a package outside reach, naming the nearest using', () => {
    const data = load(`
project:
  modules:
    leaf: { dir: leaf, archetype: leaf }
archetypes:
  leaf:
    modules:
      src: { files: '*.ts', dependencies: ['node:*', npm:vite-plus/*] }
`);
    const paths = ['leaf/a.ts'];
    const edges = [external('leaf/a.ts', 'vite-plus/test'), external('leaf/a.ts', 'vite-plus', { line: 2 })];
    const leafModel = resolveModel(data, folders(paths), paths);
    const [finding] = checkModel(data, leafModel, { files: [facts('leaf/a.ts', [], edges)] }, [packageOutsideReach]);
    assert.deepEqual(finding?.details, {
      from: 'leaf:src',
      package: 'vite-plus',
      edges: [edges[1]],
    });
    assert.match(
      finding!.message,
      /If the dependency is intended, add npm:vite-plus to leaf\.src\.dependencies\. \(\+2 more in reach\)$/,
    );
  });

  it('names each fence that keeps a package out, outermost first, and the test side of a fence for test code', () => {
    const data = load(`
project:
  modules:
    outer:
      dir: outer
      dependencies: [npm:pg, npm:other]
      test: { dependencies: [npm:vitest] }
      modules:
        inner:
          dir: inner
          dependencies: [npm:other]
          modules:
            leaf:
              dir: leaf
              dependencies: []
              test: { modules: { tests: { files: '*.test.ts', of: [self] } } }
`);
    const paths = ['outer/inner/leaf/leaf.ts', 'outer/inner/leaf/leaf.test.ts'];
    const fenced = resolveModel(data, folders(paths), paths);
    const messages = checkModel(
      data,
      fenced,
      {
        files: [
          facts(paths[0]!, [], [external(paths[0]!, 'pg'), external(paths[0]!, 'kafka')]),
          facts(paths[1]!, [], [external(paths[1]!, 'vitest'), external(paths[1]!, 'kafka')]),
        ],
      },
      [packageOutsideReach],
    ).map((finding) => finding.message.replace(/.*, add /, 'add '));
    assert.deepEqual(messages, [
      'add npm:pg to project.outer.inner.dependencies and project.outer.inner.leaf.dependencies.',
      'add npm:kafka to project.outer.dependencies, project.outer.inner.dependencies and project.outer.inner.leaf.dependencies.',
      'add npm:vitest to project.outer.inner.test.dependencies and project.outer.inner.leaf.tests.dependencies.',
      'add npm:kafka to project.outer.test.dependencies, project.outer.inner.test.dependencies and project.outer.inner.leaf.tests.dependencies.',
    ]);
  });

  it('names an archetype defined under a module by its own name', () => {
    const data = load(`
project:
  modules:
    ui:
      dir: ui
      archetypes:
        card:
          modules:
            logic: { files: '*.ts' }
      modules:
        a: { dir: a, archetype: card }
`);
    const paths = ['ui/a/a.ts'];
    const [finding] = checkModel(
      data,
      resolveModel(data, folders(paths), paths),
      { files: [facts(paths[0]!, [], [external(paths[0]!, 'pg')])] },
      [packageOutsideReach],
    );
    assert.equal(
      finding?.message,
      "ui/a/a.ts (logic of card ui/a) imports pg, a package outside logic's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add npm:pg to project.ui.archetypes.card.logic.dependencies.",
    );
  });

  it('judges nothing from a loose file or a file outside the model, and attaches docs when given', () => {
    assert.deepEqual(
      checkModel(
        config,
        model,
        {
          files: [facts('src/ui/a/a.test.ts', [], [external('src/ui/a/a.test.ts', 'vitest')])],
        },
        [packageOutsideReach],
      ),
      [],
    );
    assert.deepEqual(
      keys([
        facts('src/ui/notes.md', [], [external('src/ui/notes.md', 'react')]),
        facts('elsewhere.ts', [], [external('elsewhere.ts', 'react')]),
      ]),
      [],
    );
    const files = [facts('src/main.ts', [], [external('src/main.ts', 'react')])];
    assert.equal(check(files, { 'package-outside-reach': 'https://docs' })[0]?.docs, 'https://docs');
    assert.ok(!('docs' in check(files)[0]!));
  });
});

describe('duplicate-exposure', () => {
  const check = (files: FileFacts[], docs = {}) =>
    checkModel(config, model, { files }, documented(docs)).filter((finding) => finding.rule === 'duplicate-exposure');
  const reExport = (from: string, to: string, extra: Partial<ImportEdge> = {}) =>
    edge(from, to, { reExport: true, ...extra });

  it('reports a file on a surface that re-exports another file on it', () => {
    const edges = [
      reExport('src/ui/a/a.page.ts', 'src/ui/a/a.dom.ts', { names: ['render'], line: 2 }),
      reExport('src/ui/a/a.page.ts', 'src/ui/a/a.dom.ts', { names: [], line: 3 }),
    ];
    assert.deepEqual(check([facts('src/ui/a/a.page.ts', edges)]), [
      {
        rule: 'duplicate-exposure',
        key: 'duplicate-exposure:src/ui/a/a.page.ts',
        file: 'src/ui/a/a.page.ts',
        line: 2,
        module: 'src/ui/a:page',
        value: 1,
        message:
          'src/ui/a/a.page.ts (page of card src/ui/a) re-exports src/ui/a/a.dom.ts, which src/ui/a also exposes, so importers have two ways to the same names. Pick one way in: stop re-exporting it, or take it off what src/ui/a exposes.',
        details: { modules: ['src/ui/a'], files: ['src/ui/a/a.dom.ts'], edges },
      },
    ]);
  });

  it("counts a child's file the module passes on, and judges the file the specifier names", () => {
    assert.deepEqual(
      check([
        facts('src/ui/shared.ts', [reExport('src/ui/shared.ts', 'src/ui/a/a.dom.ts', { names: ['a', 'b'] })]),
        facts('src/ui/a/a.page.ts', [
          reExport('src/ui/a/a.page.ts', 'src/ui/a/a.ts', { via: 'src/ui/a/a.dom.ts' }),
          reExport('src/ui/a/a.page.ts', 'src/ui/a/a.dom.ts', { via: 'src/ui/a/a.ts' }),
        ]),
      ]).map((finding) => [finding.key, finding.value]),
      [
        ['duplicate-exposure:src/ui/shared.ts', 1],
        ['duplicate-exposure:src/ui/a/a.page.ts', 1],
      ],
    );
  });

  it("passes a barrel over private files, plain imports, files off the surface, and a child's file kept back", () => {
    assert.deepEqual(
      checkModel(
        config,
        model,
        {
          files: [
            facts('src/ui/a/a.dom.ts', [
              reExport('src/ui/a/a.dom.ts', 'src/ui/a/a.ts'),
              reExport('src/ui/a/a.dom.ts', 'src/ui/a/a.dom.ts'),
              reExport('src/ui/a/a.dom.ts', 'src/ui/a/b/b.dom.ts'),
              reExport('src/ui/a/a.dom.ts', 'src/domain/order.ts'),
              edge('src/ui/a/a.dom.ts', 'src/ui/a/a.page.ts'),
            ]),
            facts('src/ui/a/a.ts', [reExport('src/ui/a/a.ts', 'src/ui/a/a.dom.ts')]),
          ],
        },
        [duplicateExposure],
      ),
      [],
    );
    const outside = [facts('elsewhere.ts', [reExport('elsewhere.ts', 'src/ui/a/a.dom.ts')])];
    assert.deepEqual(checkModel(config, model, { files: outside }, [duplicateExposure]), []);
  });

  it('attaches docs when given', () => {
    const files = [facts('src/ui/a/a.page.ts', [reExport('src/ui/a/a.page.ts', 'src/ui/a/a.dom.ts')])];
    assert.equal(check(files, { 'duplicate-exposure': 'https://docs' })[0]?.docs, 'https://docs');
    assert.ok(!('docs' in check(files)[0]!));
  });
});
