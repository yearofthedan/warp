import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../language/compile.ts';
import { ConfigError } from '../errors/configError.ts';
import { verdicts } from './reach.ts';
import { grantText } from '../../testing/grantText.ts';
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

const paths = [
  'src/domain/order.ts',
  'src/project/project.ts',
  'src/ops/ops.ts',
  'src/engine/engine.ts',
  'src/engine/helpers/helpers.ts',
  'src/engine/delete/delete.ts',
  'src/engine/delete/delete.test.ts',
  'src/engine/rename/rename.ts',
  'src/engine/rename/rename.test.ts',
  'src/engine/rename/nested/nested.ts',
  'src/fixtures/fixture.ts',
];

const engineYaml = `
project:
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    ops: { dir: src/ops }
    engine:
      dir: src/engine
      provides: { base: [domain, project] }
      modules:
        wiring: { files: engine.ts, dependencies: [base, delete, rename] }
        helpers: { dir: helpers }
        delete:
          dir: delete
          archetype: capability
          dependencies: [base, ops]
          test: { dependencies: [testing] }
        rename:
          dir: rename
          archetype: capability
          dependencies: [base, ops]
          test: { dependencies: [testing, delete] }
          modules: {}
  test:
    provides: { testing: [fixtures, npm:vitest] }
    modules:
      fixtures: { dir: src/fixtures }
archetypes:
  capability:
    requires: [base]
    test:
      requires: [testing]
      modules: { tests: { files: '*.test.ts', of: [self], dependencies: [testing] } }
`;

const engine = (yaml = engineYaml) => {
  const config = compileConfig(parse(yaml.replace('          modules: {}\n', '')));
  const judge = verdicts(config, resolveModel(config, folders(paths), paths));
  return (from: string, to: string): string => {
    const found = judge.verdict(from, to)!;
    return found.allowed ? `allowed: ${grantText(found.grant)}` : found.reason;
  };
};

describe('groups', () => {
  it('reach a module that names the group in its dependencies, and nothing else inside the module that declares it', () => {
    const verdict = engine();
    assert.equal(verdict('src/engine/engine.ts', 'src/project/project.ts'), 'allowed: wiring uses project');
    assert.equal(verdict('src/engine/helpers/helpers.ts', 'src/domain/order.ts'), 'not-in-dependencies');
  });

  it("reach a shape-only archetype's own files through its requires, filled where it is used", () => {
    const verdict = engine();
    assert.equal(
      verdict('src/engine/delete/delete.ts', 'src/domain/order.ts'),
      'allowed: project.engine.delete uses domain',
    );
    assert.equal(verdict('src/engine/delete/delete.ts', 'src/ops/ops.ts'), 'allowed: project.engine.delete uses ops');
    assert.equal(verdict('src/engine/delete/delete.ts', 'src/engine/helpers/helpers.ts'), 'not-in-dependencies');
  });

  it("give a capability's tests what it reaches through of, a test group through test.requires, and the extras its use names", () => {
    const verdict = engine();
    assert.equal(
      verdict('src/engine/delete/delete.test.ts', 'src/project/project.ts'),
      'allowed: project.engine.delete uses project',
    );
    assert.equal(
      verdict('src/engine/delete/delete.test.ts', 'src/fixtures/fixture.ts'),
      'allowed: tests uses testing (input of src/engine/delete = project.test.provides.testing)',
    );
    assert.equal(
      verdict('src/engine/rename/rename.test.ts', 'src/engine/delete/delete.ts'),
      'allowed: project.engine.rename.test.dependencies uses delete',
    );
    assert.equal(verdict('src/engine/delete/delete.test.ts', 'src/engine/rename/rename.ts'), 'not-in-dependencies');
  });

  it('reach from a module nested below the one that declares the group, through the fence of the module between', () => {
    const nested = engineYaml.replace(
      '          modules: {}\n',
      '          modules: { nested: { dir: nested, dependencies: [base] } }\n',
    );
    const config = compileConfig(
      parse(
        nested.replace(
          'archetype: capability\n          dependencies: [base, ops]\n          test: { dependencies: [testing, delete] }\n          modules',
          'dependencies: [ops, base]\n          modules',
        ),
      ),
    );
    const judge = verdicts(config, resolveModel(config, folders(paths), paths));
    const found = judge.verdict('src/engine/rename/nested/nested.ts', 'src/domain/order.ts')!;
    assert.ok(found.allowed);
    assert.equal(
      grantText(found.grant),
      'project.engine.rename.nested uses base (input of src/engine/rename = project.engine.provides.base)',
    );
  });

  it("refuse a group that clashes with a module or is empty, a group's surface, and a group where a module must be", () => {
    assert.deepEqual(
      failures(`
project:
  provides: { domain: [domain], all: [inner, nested], empty: [] }
  modules:
    domain: { dir: src/domain }
    inner: { dir: src/inner, provides: { nested: [domain] } }
    main: { files: main.ts, dependencies: [all.x], exposes: [all] }
    lib: { dir: lib, modules: { a: { files: a.ts, dependencies: [nested] } } }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      spec: { files: '*.test.ts', of: [all] }
    `),
      [
        'project.provides.domain: project has a module called domain; give the group another name',
        "project.provides.all: 'nested': no module or input called nested here; in scope: domain, inner, lib, main, spec",
        'project.provides.empty: expected the names the group holds, such as [domain, npm:zod]',
        'project.main.exposes: expected all, { files: [...] }, or [] for nothing',
        "project.main.dependencies: 'all.x': all is a group, which has no surfaces",
        "project.lib.a.dependencies: 'nested': no module or input called nested here; in scope: all, domain, empty, inner, lib, main, spec. A package is npm:nested",
        "project.spec.of: 'all': all is a group, project.provides.all; name a module here",
      ],
    );
  });

  it('refuse groups that are not a map, a dotted group name, and a group declared twice in one place', () => {
    assert.deepEqual(
      failures(`
project:
  modules:
    domain: { dir: src/domain }
    listed: { dir: src/listed, provides: [domain] }
    named: { dir: src/named, provides: { 'a.b': [domain], twice: [domain] }, test: { provides: { twice: [domain] } } }
`),
      [
        'project.listed.provides: expected named groups, such as { base: [domain, project] }',
        "project.named.provides.a.b: a group's name has no dots, not 'a.b'",
        'project.named.test.provides.twice: project.named has a group called twice already',
      ],
    );
  });

  it('refuse a production use that fills a require with a test group, and a surface of a bound group', () => {
    assert.deepEqual(
      failures(`
project:
  provides: { base: [domain] }
  modules:
    domain: { dir: src/domain }
    one: { dir: src/one, archetype: shape, dependencies: [testing] }
  test:
    provides: { testing: [npm:vitest] }
archetypes:
  shape:
    requires: [testing]
`),
      [
        "project.one.dependencies: 'testing': project.test.provides.testing is a test group, which only test code may name",
      ],
    );
    assert.deepEqual(
      failures(`
project:
  provides: { base: [domain] }
  modules:
    domain: { dir: src/domain }
    two: { dir: src/two, archetype: reader, dependencies: [base] }
archetypes:
  reader:
    requires: [base]
    modules:
      code: { files: '*.ts', dependencies: [base.order] }
`),
      ["reader.code.dependencies: 'base.order': project.two binds base to a group, which has no surfaces"],
    );
  });

  it('refuse a require that no module names, in an archetype whose modules hold only test modules of their own', () => {
    assert.deepEqual(
      failures(`
project:
  provides: { base: [domain] }
  modules:
    domain: { dir: src/domain }
    one: { dir: src/one, archetype: mixed, dependencies: [base] }
archetypes:
  mixed:
    requires: [base]
    modules: { code: { dir: code, test: { modules: { tests: { files: '*.test.ts' } } } } }
`),
      ['mixed requires base, which none of its modules names in dependencies'],
    );
  });

  it('fill a require named like a group with the whole group, apart from single inputs', () => {
    const config = compileConfig(parse(engineYaml.replace('          modules: {}\n', '')));
    const rename = config.archetypes['project.engine']!.modules.find((module) => module.name === 'rename');
    assert.ok(rename?.kind === 'dir');
    assert.deepEqual(Object.keys(rename.inputs ?? {}), ['ops']);
    assert.deepEqual(Object.keys(rename.groupInputs ?? {}), ['base']);
    assert.deepEqual(Object.keys(rename.testGroupInputs ?? {}), ['testing']);
  });

  const fillingYaml = (dependencies: string) => `
project:
  provides:
    base: { core: domain, project: project }
    clash: { project: ops }
    same: { project: project, extra: ops }
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    ops: { dir: src/ops }
    one: { dir: src/engine/delete, archetype: kind, dependencies: ${dependencies} }
archetypes:
  kind:
    requires: [core, project]
    modules: { code: { files: '*.ts', dependencies: [core, project] } }
`;

  it('fill each require from the entries of a group a use names, by the name an entry is written as or its key', () => {
    const config = compileConfig(parse(fillingYaml('[base, ops]')));
    const judge = verdicts(config, resolveModel(config, folders(paths), paths));
    const said = (to: string) => {
      const found = judge.verdict('src/engine/delete/delete.ts', to)!;
      return found.allowed ? grantText(found.grant) : found.reason;
    };
    assert.equal(said('src/domain/order.ts'), 'code uses core (input of src/engine/delete = domain in (project))');
    assert.equal(
      said('src/project/project.ts'),
      'code uses project (input of src/engine/delete = project in (project))',
    );
    assert.equal(said('src/ops/ops.ts'), 'not-in-dependencies');
  });

  it('accept two groups that fill one require with the same module, and leave a group entry that fills no require unbound', () => {
    const config = compileConfig(parse(fillingYaml('[base, same]')));
    const one = config.archetypes.project!.modules.find((module) => module.name === 'one');
    assert.deepEqual(Object.keys((one as { inputs?: object }).inputs ?? {}).sort(), ['core', 'project']);
  });

  it('refuse two entries that fill one require with different modules, and a key that names no require', () => {
    assert.deepEqual(failures(fillingYaml('[base, clash]')), [
      'project.one.dependencies: project is filled by project in project.provides.base and by ops in project.provides.clash; keep one',
    ]);
    assert.deepEqual(failures(fillingYaml('{ core: domain, project: project, more: ops }')), [
      'project.one.dependencies.more: kind has no slot more; it requires core, project. Name ops without a key to reach it',
    ]);
    assert.deepEqual(failures(fillingYaml('[domain, project]')), [
      'project.one uses kind, which requires core; name it in project.one.dependencies',
    ]);
  });

  it('refuse production code that names a test group, a group naming a group, and a group on test code', () => {
    assert.deepEqual(
      failures(`
project:
  provides: { base: [domain], both: [base] }
  modules:
    domain: { dir: src/domain }
    main: { files: main.ts, dependencies: [testing] }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      helpers: { dir: helpers, provides: { more: [domain] } }
`),
      [
        "project.provides.both: 'base': base is a group; a group holds modules and packages, not another group",
        "project.main.dependencies: 'testing': project.test.provides.testing is a test group, which only test code may name",
        'project.helpers: unknown key provides; a module takes description, inherited, dir, files, archetype, of, dependencies, exposes, modules, ruleset',
        'project.helpers.provides: project.helpers is test code; give its modules dependencies',
      ],
    );
  });
});
