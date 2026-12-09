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
root:
  modules:
    domain: { dir: src/domain, exposes: all }
    project: { dir: src/project, exposes: all }
    ops: { dir: src/ops, exposes: all }
    engine:
      dir: src/engine
      provides: { base: [domain, project] }
      modules:
        wiring: { files: engine.ts, dependencies: [base, delete, rename] }
        helpers: { dir: helpers, exposes: all }
        delete: { dir: delete, archetype: capability, dependencies: [ops] }
        rename:
          dir: rename
          archetype: capability
          dependencies: [ops]
          test: { dependencies: [delete] }
          modules: {}
  test:
    provides: { testing: [fixtures, npm:vitest] }
    modules:
      fixtures: { dir: src/fixtures }
archetypes:
  capability:
    requires: [base]
    exposes: all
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

  it("reach a shape-only archetype's own files through its requires, bound by name where it is used", () => {
    const verdict = engine();
    assert.equal(
      verdict('src/engine/delete/delete.ts', 'src/domain/order.ts'),
      'allowed: root.engine.delete uses domain',
    );
    assert.equal(verdict('src/engine/delete/delete.ts', 'src/ops/ops.ts'), 'allowed: root.engine.delete uses ops');
    assert.equal(verdict('src/engine/delete/delete.ts', 'src/engine/helpers/helpers.ts'), 'not-in-dependencies');
  });

  it("give a capability's tests what it reaches through of, a test group through test.requires, and the extras its use names", () => {
    const verdict = engine();
    assert.equal(
      verdict('src/engine/delete/delete.test.ts', 'src/project/project.ts'),
      'allowed: root.engine.delete uses project',
    );
    assert.equal(
      verdict('src/engine/delete/delete.test.ts', 'src/fixtures/fixture.ts'),
      'allowed: tests uses testing (input of src/engine/delete = root.test.provides.testing)',
    );
    assert.equal(
      verdict('src/engine/rename/rename.test.ts', 'src/engine/delete/delete.ts'),
      'allowed: root.engine.rename.test.dependencies uses delete',
    );
    assert.equal(verdict('src/engine/delete/delete.test.ts', 'src/engine/rename/rename.ts'), 'not-in-dependencies');
  });

  it('reach from a module nested below the one that declares the group', () => {
    const nested = engineYaml.replace(
      '          modules: {}\n',
      '          modules: { nested: { dir: nested, dependencies: [base] } }\n',
    );
    const config = compileConfig(
      parse(
        nested.replace(
          'archetype: capability\n          dependencies: [ops]\n          test: { dependencies: [delete] }\n          modules',
          'dependencies: [ops, base]\n          exposes: all\n          modules',
        ),
      ),
    );
    const judge = verdicts(config, resolveModel(config, folders(paths), paths));
    const found = judge.verdict('src/engine/rename/nested/nested.ts', 'src/domain/order.ts')!;
    assert.ok(found.allowed);
    assert.equal(grantText(found.grant), 'root.engine.rename.nested uses domain');
  });

  it("refuse a group that clashes with a module or is empty, a group's surface, and a group where a module must be", () => {
    assert.deepEqual(
      failures(`
root:
  provides: { domain: [domain], all: [inner, nested], empty: [] }
  modules:
    domain: { dir: src/domain, exposes: all }
    inner: { dir: src/inner, exposes: all, provides: { nested: [domain] } }
    main: { files: main.ts, dependencies: [all.x], exposes: [all] }
    lib: { dir: lib, modules: { a: { files: a.ts, dependencies: [nested] } } }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      spec: { files: '*.test.ts', of: [all] }
    `),
      [
        'root.provides.domain: root has a module called domain; give the group another name',
        "root.provides.all: 'nested': no module or input called nested here; in scope: domain, inner, lib, main, spec",
        'root.provides.empty: expected the names the group holds, such as [domain, npm:zod]',
        'root.main.exposes: expected all, or { files: [...] }',
        "root.main.dependencies: 'all.x': all is a group, which has no surfaces",
        "root.lib.a.dependencies: 'nested': no module or input called nested here; in scope: all, domain, empty, inner, lib, main, spec. A package is npm:nested",
        "root.spec.of: 'all': all is a group, root.provides.all; name a module here",
      ],
    );
  });

  it('refuse groups that are not a map, a dotted group name, and a group declared twice in one place', () => {
    assert.deepEqual(
      failures(`
root:
  modules:
    domain: { dir: src/domain, exposes: all }
    listed: { dir: src/listed, provides: [domain] }
    named: { dir: src/named, provides: { 'a.b': [domain], twice: [domain] }, test: { provides: { twice: [domain] } } }
`),
      [
        'root.listed.provides: expected named groups, such as { base: [domain, project] }',
        "root.named.provides.a.b: a group's name has no dots, not 'a.b'",
        'root.named.test.provides.twice: root.named has a group called twice already',
      ],
    );
  });

  it('refuse a use that leaves a require unbound where only a test group has its name, and a surface of a bound group', () => {
    assert.deepEqual(
      failures(`
root:
  provides: { base: [domain] }
  modules:
    domain: { dir: src/domain, exposes: all }
    one: { dir: src/one, archetype: shape }
    two: { dir: src/two, archetype: reader }
  test:
    provides: { testing: [npm:vitest] }
archetypes:
  shape:
    requires: [testing]
    exposes: all
  reader:
    requires: [base]
    modules:
      code: { files: '*.ts', dependencies: [base.order] }
`),
      [
        'root.one uses shape, which requires testing; name it in root.one.dependencies',
        "reader.code.dependencies: 'base.order': root.two binds base to a group, which has no surfaces",
      ],
    );
  });

  it('refuse a require that no module names, in an archetype whose modules hold only test modules of their own', () => {
    assert.deepEqual(
      failures(`
root:
  provides: { base: [domain] }
  modules:
    domain: { dir: src/domain, exposes: all }
    one: { dir: src/one, archetype: mixed }
archetypes:
  mixed:
    requires: [base]
    modules: { code: { dir: code, test: { modules: { tests: { files: '*.test.ts' } } } } }
`),
      ['mixed requires base, which none of its modules names in dependencies'],
    );
  });

  it('bind a require left unbound to a group of its name as the group, apart from single inputs', () => {
    const config = compileConfig(parse(engineYaml.replace('          modules: {}\n', '')));
    const rename = config.archetypes['root.engine']!.modules.find((module) => module.name === 'rename');
    assert.ok(rename?.kind === 'dir');
    assert.deepEqual(Object.keys(rename.inputs ?? {}), ['ops']);
    assert.deepEqual(Object.keys(rename.groupInputs ?? {}), ['base']);
    assert.deepEqual(Object.keys(rename.testGroupInputs ?? {}), ['testing']);
  });

  it('refuse production code that names a test group, a group naming a group, and a group on test code', () => {
    assert.deepEqual(
      failures(`
root:
  provides: { base: [domain], both: [base] }
  modules:
    domain: { dir: src/domain, exposes: all }
    main: { files: main.ts, dependencies: [testing] }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      helpers: { dir: helpers, provides: { more: [domain] } }
`),
      [
        "root.provides.both: 'base': base is a group; a group holds modules and packages, not another group",
        "root.main.dependencies: 'testing': root.test.provides.testing is a test group, which only test code may name",
        'root.helpers: unknown key provides; a module takes description, dir, files, archetype, of, dependencies, exposes, modules, ruleset',
        'root.helpers.provides: root.helpers is test code; give its modules dependencies',
      ],
    );
  });
});
