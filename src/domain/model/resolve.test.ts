import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { ConfigError } from '../errors/configError.ts';
import { compileConfig } from '../language/compile.ts';
import { type Folders, globRegex, type Model, resolveModel, specificity } from './resolve.ts';

const folders = (paths: readonly string[]): Folders => {
  const children = new Map<string, Set<string>>();
  for (const path of paths) {
    const segments = path.split('/');
    for (let at = 1; at < segments.length; at += 1) {
      const parent = segments.slice(0, at - 1).join('/');
      children.set(parent, (children.get(parent) ?? new Set()).add(segments[at - 1]!));
    }
  }
  return {
    folders: (folder) => [...(children.get(folder) ?? [])].sort(),
    exists: (path) => paths.includes(path) || children.has(path),
  };
};

const resolve = (yaml: string, files: readonly string[], extra: readonly string[] = []): Model =>
  resolveModel(compileConfig(parse(yaml)), folders([...files, ...extra]), files);

const errors = (yaml: string, files: readonly string[]): string[] => {
  try {
    resolve(yaml, files);
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    return error.message.split('\n');
  }
  assert.fail('expected a ConfigError');
};

const tree = (model: Model): string[] =>
  model.modules.map((module) => `${module.id} ${module.archetype ?? 'files'}: ${JSON.stringify(module.files)}`);

describe('resolveModel', () => {
  it('gives each module the instance it belongs to: an inline archetype belongs to the module that holds it', () => {
    const model = resolve(
      "project: { modules: { app: { dir: src, modules: { ui: { dir: ui, modules: { main: { files: '*.ts' } } } } } } }",
      ['src/ui/main.ts'],
    );
    const app = model.modules.find((module) => module.id === 'src')!;
    const ui = model.modules.find((module) => module.id === 'src/ui')!;
    const main = model.modules.find((module) => module.id === 'src/ui:main')!;
    assert.equal(model.root.instance, model.root);
    assert.equal(app.instance, model.root);
    assert.equal(ui.instance, model.root);
    assert.equal(main.instance, model.root);
  });

  it('makes a use of a named archetype its own instance, and the modules inside it belong to that use', () => {
    const model = resolve(
      "project: { modules: { cart: { dir: src/cart, archetype: feature } } }\narchetypes: { feature: { modules: { main: { files: '*.ts' } } } }",
      ['src/cart/main.ts'],
    );
    const cart = model.modules.find((module) => module.id === 'src/cart')!;
    const main = model.modules.find((module) => module.id === 'src/cart:main')!;
    assert.equal(cart.instance, cart);
    assert.equal(main.instance, cart);
  });

  it('makes each files module a module of its own inside the project, named after both', () => {
    const model = resolve("project: { modules: { main: { files: main.ts }, rest: { files: '**' } } }", [
      'main.ts',
      'src/a.ts',
      'src/b/c.ts',
    ]);
    assert.equal(model.root.id, '(project)');
    assert.equal(model.root.dir, '');
    assert.equal(model.root.kind, 'dir');
    assert.equal(model.root.archetype, 'project');
    assert.ok(!('name' in model.root));
    assert.ok(!('parent' in model.root));
    assert.deepEqual(model.root.captures, {});
    assert.deepEqual(tree(model), [
      '(project):main files: ["main.ts"]',
      '(project):rest files: ["src/a.ts","src/b/c.ts"]',
    ]);
    const [main, rest] = model.root.children;
    assert.equal(main?.kind, 'files');
    assert.equal(main?.name, 'main');
    assert.equal(main?.parent, model.root);
    assert.equal(model.moduleOf('src/b/c.ts'), rest);
    assert.equal(model.moduleOf('elsewhere.ts'), undefined);
  });

  it('finds a folder module for a dir module, holding everything under it when its archetype declares no modules', () => {
    const model = resolve("project: { modules: { domain: { dir: src/domain }, rest: { files: '**' } } }", [
      'src/domain/order.ts',
      'src/domain/deep/price.ts',
      'src/main.ts',
    ]);
    assert.deepEqual(tree(model), [
      'src/domain project.domain: ["src/domain/deep/price.ts","src/domain/order.ts"]',
      '(project):rest files: ["src/main.ts"]',
    ]);
    const [domain] = model.root.children;
    assert.equal(domain?.parent, model.root);
    assert.equal(domain?.name, 'domain');
    assert.equal(model.moduleOf('src/domain/deep/price.ts'), domain);
    assert.deepEqual(domain?.looseFiles, []);
  });

  it("lists a module's children in declaration order, a dir module's folders in path order", () => {
    const model = resolve("project: { modules: { z: { files: z.ts }, features: { dir: '*' }, a: { files: a.ts } } }", [
      'z.ts',
      'a.ts',
      'b/b.ts',
      'a/a.ts',
    ]);
    assert.deepEqual(
      model.modules.map((module) => module.id),
      ['(project):z', 'a', 'b', '(project):a'],
    );
  });

  it('finds the modules an inline contains declares, under an archetype named for where it sits', () => {
    const root = `
project:
  modules:
    app:
      dir: src/app
      modules: { ports: { files: ports.ts }, core: { dir: core } }
`;
    const model = resolve(root, ['src/app/ports.ts', 'src/app/core/a.ts', 'src/app/stray.ts']);
    assert.deepEqual(tree(model), [
      'src/app project.app: ["src/app/stray.ts"]',
      'src/app:ports files: ["src/app/ports.ts"]',
      'src/app/core project.app.core: ["src/app/core/a.ts"]',
    ]);
    assert.deepEqual(model.moduleOf('src/app/stray.ts')?.looseFiles, ['src/app/stray.ts']);
  });

  it('finds a module per folder a placeholder matches, each with its own captures, down a recursive archetype', () => {
    const root = `
project:
  modules:
    ui: { dir: src/ui, archetype: ui }
archetypes:
  ui:
    modules:
      strings: { dir: strings }
      components: { dir: '*', archetype: component }
  component:
    marker: '{name}.dom.ts'
    modules:
      subcomponent: { dir: '*', archetype: component }
      logic: { files: '*.ts' }
      dom: { files: '{name}.dom.ts' }
      test: { files: '*.test.ts' }
`;
    const model = resolve(root, [
      'src/ui/strings/en.ts',
      'src/ui/project/project.dom.ts',
      'src/ui/project/project.test.ts',
      'src/ui/project/graph/graph.dom.ts',
      'src/ui/project/graph/graph.ts',
      'src/ui/project/graph/layout.ts',
      'src/ui/project/graph/card/card.dom.ts',
    ]);
    assert.deepEqual(tree(model), [
      'src/ui ui: []',
      'src/ui/strings ui.strings: ["src/ui/strings/en.ts"]',
      'src/ui/project component: []',
      'src/ui/project/graph component: []',
      'src/ui/project/graph/card component: []',
      'src/ui/project/graph/card:dom files: ["src/ui/project/graph/card/card.dom.ts"]',
      'src/ui/project/graph:logic files: ["src/ui/project/graph/graph.ts","src/ui/project/graph/layout.ts"]',
      'src/ui/project/graph:dom files: ["src/ui/project/graph/graph.dom.ts"]',
      'src/ui/project:dom files: ["src/ui/project/project.dom.ts"]',
      'src/ui/project:test files: ["src/ui/project/project.test.ts"]',
    ]);
    assert.deepEqual(model.moduleOf('src/ui/project/graph/card/card.dom.ts')?.captures, { name: 'card' });
    assert.deepEqual(
      model
        .moduleOf('src/ui/project/graph/card/card.dom.ts')
        ?.parent?.parent?.parent?.children.map((module) => module.id),
      ['src/ui/project/graph', 'src/ui/project:dom', 'src/ui/project:test'],
    );
  });

  it('takes a folder only when it holds the marker, which may be outside the program', () => {
    const root = `
project:
  modules:
    widgets: { dir: 'src/*', archetype: widget }
archetypes:
  widget:
    marker: '{name}.json'
    modules:
      src: { files: '**' }
`;
    const model = resolve(root, ['src/a/a.ts', 'src/b/b.ts', 'src/c/c.ts'], ['src/a/a.json', 'src/c/a.json']);
    assert.deepEqual(
      model.modules.map((module) => module.id),
      ['src/a', 'src/a:src'],
    );
    assert.deepEqual(model.root.looseFiles, ['src/b/b.ts', 'src/c/c.ts']);
  });

  it('leaves every file loose in a project that declares no modules', () => {
    const model = resolve('project: {}', ['main.ts', 'src/a.ts']);
    assert.deepEqual(model.modules, []);
    assert.deepEqual(model.places, [model.root]);
    assert.deepEqual(model.root.looseFiles, ['main.ts', 'src/a.ts']);
  });

  it('gives a folder to the most specific dir module: a literal segment beats a placeholder', () => {
    const root = `
project:
  modules:
    anywhere: { dir: '*' }
    components: { dir: 'src/*' }
    strings: { dir: src/strings }
`;
    const model = resolve(root, ['src/strings/en.ts', 'src/card/card.ts', 'lib/x.ts']);
    assert.deepEqual(
      model.modules.map((module) => [module.id, module.name]),
      [
        ['lib', 'anywhere'],
        ['src', 'anywhere'],
        ['src/card', 'components'],
        ['src/strings', 'strings'],
      ],
    );
  });

  it('lets one dir module match a folder through two of its paths', () => {
    const root = "project: { modules: { code: { dir: [src/a, 'src/*'] } } }";
    assert.deepEqual(
      resolve(root, ['src/a/x.ts', 'src/b/y.ts']).modules.map((module) => [module.id, module.name, module.captures]),
      [
        ['src/a', 'code', {}],
        ['src/b', 'code', { name: 'b' }],
      ],
    );
  });

  it('refuses dir modules that claim a folder equally specifically', () => {
    const root = "project: { modules: { a: { dir: 'src/*' }, b: { dir: [lib, 'src/*'] } } }";
    assert.deepEqual(errors(root, ['src/x/x.ts', 'lib/y.ts']), [
      "src/x: project's dir modules a ('src/*') and b ('src/*') are equally specific; narrow one of the paths",
    ]);
  });

  it('refuses a folder that two modules claim from different levels', () => {
    const root = `
project:
  modules:
    outer: { dir: src, archetype: inner }
    direct: { dir: src/deep }
archetypes:
  inner: { modules: { deep: { dir: deep } } }
`;
    assert.deepEqual(errors(root, ['src/deep/x.ts']), [
      'src/deep: found as a module of direct and of outer.deep; one folder is one module',
    ]);
  });

  it('places a file in its deepest folder module, whichever module found it', () => {
    const root = 'project: { modules: { src: { dir: src }, domain: { dir: src/domain } } }';
    const model = resolve(root, ['src/a.ts', 'src/domain/b.ts']);
    assert.equal(model.moduleOf('src/a.ts')?.id, 'src');
    assert.equal(model.moduleOf('src/domain/b.ts')?.id, 'src/domain');
    assert.deepEqual(model.moduleOf('src/a.ts')?.files, ['src/a.ts']);
  });

  it('gives a file to the most specific files module, whatever their order', () => {
    const root = `
project:
  modules:
    rest: { files: '**' }
    code: { files: '*.ts' }
    specs: { files: '*.test.ts' }
    nested: { files: 'src/**' }
    main: { files: main.ts }
    one: { files: src/one.ts }
`;
    const model = resolve(root, ['main.ts', 'a.ts', 'a.test.ts', 'README.md', 'src/x.ts', 'src/one.ts']);
    assert.deepEqual(tree(model), [
      '(project):rest files: ["README.md"]',
      '(project):code files: ["a.ts"]',
      '(project):specs files: ["a.test.ts"]',
      '(project):nested files: ["src/x.ts"]',
      '(project):main files: ["main.ts"]',
      '(project):one files: ["src/one.ts"]',
    ]);
  });

  it("fills a files pattern's placeholders from the module's captures", () => {
    const root = `
project:
  modules:
    components: { dir: '*', archetype: component }
archetypes:
  component:
    modules:
      logic: { files: '*.ts' }
      dom: { files: '{name}.dom.ts' }
`;
    const model = resolve(root, ['card/card.dom.ts', 'card/other.dom.ts']);
    assert.equal(model.moduleOf('card/card.dom.ts')?.id, 'card:dom');
    assert.equal(model.moduleOf('card/other.dom.ts')?.id, 'card:logic');
  });

  it('fills a placeholder inside an inline module from the instance that holds it', () => {
    const root = `
project:
  modules:
    feats: { dir: '*', archetype: feat }
archetypes:
  feat:
    modules:
      sub:
        dir: sub
        modules:
          leaf: { files: '{name}.ts' }
`;
    assert.equal(resolve(root, ['x/sub/x.ts']).moduleOf('x/sub/x.ts')?.id, 'x/sub:leaf');
  });

  it('refuses files modules that match a file equally specifically, once per file', () => {
    const root = "project: { modules: { a: { files: ['*.dsl.ts', x.ts] }, b: { files: 'card.*' } } }";
    assert.deepEqual(tree(resolve(root, ['card.dsl.ts', 'card.ts'])), [
      '(project):a files: ["card.dsl.ts"]',
      '(project):b files: ["card.ts"]',
    ]);
    const tied = "project: { modules: { a: { files: '*.test.ts' }, b: { files: '**/*.test.ts' } } }";
    assert.deepEqual(errors(tied, ['a.test.ts', 'src/b.test.ts']), [
      "a.test.ts: project's files modules a ('*.test.ts') and b ('**/*.test.ts') are equally specific; narrow one of the patterns",
    ]);
    const folders =
      "project: { modules: { domain: { files: 'src/domain/**' }, refs: { files: 'src/domain/refs/**' } } }";
    assert.deepEqual(errors(folders, ['src/domain/refs/a.ts']), [
      "src/domain/refs/a.ts: project's files modules domain ('src/domain/**') and refs ('src/domain/refs/**') are equally specific; declare the folders with dir, where the deeper folder wins",
    ]);
  });

  it('refuses a placeholder that the module does not capture, in a files pattern or a marker', () => {
    const root = `
project:
  modules:
    dom: { files: '{name}.dom.ts' }
    c: { dir: '*', archetype: component }
archetypes:
  component:
    marker: '{id}.dom.ts'
    modules:
      dom: { files: '*.dom.ts' }
`;
    assert.deepEqual(errors(root, ['a.dom.ts', 'b.dom.ts', 'x/x.dom.ts']), [
      "x: component's marker '{id}.dom.ts' names {id}, which its dir path doesn't capture",
      "project.dom.files: '{name}.dom.ts' names {name}, which (project) doesn't capture",
    ]);
  });

  it('names an instance by its folder, whether its dir names the folder or matches it with *', () => {
    const root = `
project:
  modules:
    header: { dir: header, archetype: component }
    components: { dir: '*', archetype: component }
archetypes:
  component:
    marker: '{name}.dom.ts'
    modules:
      dom: { files: '{name}.dom.ts' }
`;
    const model = resolve(root, ['header/header.dom.ts', 'card/card.dom.ts']);
    assert.deepEqual(
      model.modules.filter((module) => module.files.length > 0).map((module) => [module.id, module.name, module.files]),
      [
        ['header:dom', 'dom', ['header/header.dom.ts']],
        ['card:dom', 'dom', ['card/card.dom.ts']],
      ],
    );
    assert.deepEqual(
      model.modules.filter((module) => module.archetype === 'component').map((module) => [module.id, module.name]),
      [
        ['header', 'header'],
        ['card', 'components'],
      ],
    );
  });

  it('keeps the files no module matches as loose in their folder module', () => {
    const root = `
project:
  modules:
    quiet: { dir: quiet, archetype: quiet }
    strict: { dir: strict, archetype: strict }
archetypes:
  quiet: { modules: { src: { files: '*.ts' } } }
  strict: { modules: { src: { files: '*.ts' } } }
`;
    const model = resolve(root, ['stray.ts', 'quiet/a.ts', 'quiet/a.css', 'strict/b.css']);
    assert.deepEqual(
      model.modules.map((module) => [module.id, module.looseFiles]),
      [
        ['quiet', ['quiet/a.css']],
        ['quiet:src', []],
        ['strict', ['strict/b.css']],
      ],
    );
    assert.deepEqual(model.root.looseFiles, ['stray.ts']);
    assert.deepEqual(model.moduleOf('quiet/a.css')?.files, ['quiet/a.css']);
  });

  it("resolves working title's shape: layers, plain folders, a provided runner and nested components", () => {
    const root = `
project:
  modules:
    domain: { dir: src/domain, archetype: layer, dependencies: [testRunner] }
    ports: { dir: src/ports }
    testRunner: { dir: src/test-helpers, archetype: test-runner }
    tooling: { files: ['*.ts', 'scripts/**/*.ts'] }
archetypes:
  test-runner:
    modules:
      runner: { files: '**' }
  layer:
    requires: [testRunner]
    modules:
      src: { files: '**' }
      test: { files: '**/*.test.ts', dependencies: [testRunner, npm:vite-plus/*] }
`;
    const model = resolve(root, [
      'vite.config.ts',
      'scripts/build/run.ts',
      'src/domain/project.ts',
      'src/domain/project.test.ts',
      'src/ports/store.ts',
      'src/test-helpers/driver.ts',
    ]);
    assert.deepEqual(tree(model), [
      'src/domain layer: []',
      'src/domain:src files: ["src/domain/project.ts"]',
      'src/domain:test files: ["src/domain/project.test.ts"]',
      'src/ports project.ports: ["src/ports/store.ts"]',
      'src/test-helpers test-runner: []',
      'src/test-helpers:runner files: ["src/test-helpers/driver.ts"]',
      '(project):tooling files: ["scripts/build/run.ts","vite.config.ts"]',
    ]);
  });
});

describe('specificity', () => {
  it('ranks a literal path above any glob, then by the literal suffix, with ** last', () => {
    assert.equal(specificity('main.ts'), Number.POSITIVE_INFINITY);
    assert.equal(specificity('*.test-page.ts'), 13);
    assert.equal(specificity('*.ts'), 3);
    assert.equal(specificity('src/**'), 0);
    assert.equal(specificity('**'), -1);
  });
});

describe('globRegex', () => {
  it('spans folders with **, stays in one with *, and reads everything else literally', () => {
    const matches = (pattern: string, path: string) => globRegex(pattern).test(path);
    assert.ok(matches('**', 'a/b/c.ts'));
    assert.ok(matches('**/*.test.ts', 'a.test.ts'));
    assert.ok(matches('**/*.test.ts', 'a/b/c.test.ts'));
    assert.ok(!matches('**/*.test.ts', 'a/b/c.ts'));
    assert.ok(matches('src/**', 'src/a/b.ts'));
    assert.ok(!matches('src/**', 'lib/a.ts'));
    assert.ok(matches('*.ts', 'a.ts'));
    assert.ok(!matches('*.ts', 'a/b.ts'));
    assert.ok(!matches('*.ts', 'a.tsx'));
    assert.ok(!matches('*.ts', 'xa.ts.map'));
    assert.ok(!matches('a.ts', 'abts'));
    assert.ok(matches('a+(b).ts', 'a+(b).ts'));
    assert.equal(globRegex('*.ts'), globRegex('*.ts'));
  });
});
