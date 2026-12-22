import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { compileConfig } from '../language/compile.ts';
import { ConfigError } from '../errors/configError.ts';
import { grantText, verdicts } from './reach.ts';
import { type Folders, resolveModel } from './resolve.ts';
import { settings } from '../settings/settings.ts';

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
  'src/domain/rules/rule.ts',
  'src/domain/model/model.ts',
  'src/log/log.ts',
  'src/app/app.ts',
  'src/app/core/core.ts',
  'src/app/core/core.test.ts',
  'src/app/core/deep/deep.ts',
  'src/app/tools/tools.ts',
];

const appYaml = (fence: string, more = '') => `
root:
  modules:
    domain:
      dir: src/domain
      exposes: [rules, model]
      modules: { rules: { dir: rules, exposes: all }, model: { dir: model, exposes: all } }
    log: { dir: src/log, exposes: all }
    app:
      dir: src/app
      entry: app.ts
      dependencies: ${fence}${more}
      modules:
        tools: { dir: tools, exposes: all }
        core:
          dir: core
          dependencies: [tools, rules, log]
          exposes: all
          test: { modules: { tests: { files: '*.test.ts', of: [self], dependencies: [testing] } } }
  test:
    provides: { testing: [npm:vitest] }
`;

const judge = (yaml: string) => {
  const config = compileConfig(parse(yaml));
  const found = verdicts(config, resolveModel(config, folders(paths), paths));
  return (from: string, to: string): string => {
    const verdict = found.verdict(from, to)!;
    return verdict.allowed ? `allowed: ${grantText(verdict.grant)}` : verdict.reason;
  };
};

const fenced = appYaml('{ rules: domain.rules, log: log }', '\n      test: { dependencies: [testing] }');

describe('a fence', () => {
  it('lets the modules inside name only its entries, by a map key or as written', () => {
    const verdict = judge(fenced);
    assert.equal(
      verdict('src/app/core/core.ts', 'src/domain/rules/rule.ts'),
      'allowed: root.app.core uses rules (input of src/app = domain.rules in (root))',
    );
    assert.equal(
      verdict('src/app/core/core.ts', 'src/log/log.ts'),
      'allowed: root.app.core uses log (input of src/app = log in (root))',
    );
    assert.equal(verdict('src/app/core/core.ts', 'src/app/tools/tools.ts'), 'allowed: root.app.core uses tools');
    const listed = judge(
      appYaml('[domain.rules, log]', '\n      test: { dependencies: [testing] }').replace(
        '[tools, rules, log]',
        '[tools, domain.rules, log]',
      ),
    );
    assert.equal(
      listed('src/app/core/core.ts', 'src/domain/rules/rule.ts'),
      'allowed: root.app.core uses domain.rules (input of src/app = domain.rules in (root))',
    );
  });

  it("gives the fenced module's own files every entry, and its tests what test.dependencies adds", () => {
    const verdict = judge(fenced);
    assert.equal(verdict('src/app/app.ts', 'src/log/log.ts'), 'allowed: root.app uses log');
    assert.equal(verdict('src/app/app.ts', 'src/domain/model/model.ts'), 'not-in-dependencies');
    assert.equal(
      verdict('src/app/core/core.test.ts', 'src/app/core/core.ts'),
      'allowed: src/app/core:tests uses src/app/core',
    );
    assert.equal(
      verdict('src/app/core/core.test.ts', 'src/log/log.ts'),
      'allowed: root.app.core uses log (input of src/app = log in (root))',
    );
  });

  it('refuses a name inside that the fence does not let out, a package included, and test code past test.dependencies', () => {
    assert.deepEqual(failures(appYaml('[log]')), [
      "root.app.core.tests.dependencies: 'testing': no module or input called testing here; in scope: core, log, tools. A module outside root.app comes in through root.app.dependencies",
      "root.app.core.dependencies: 'rules': no module or input called rules here; in scope: log, tools. A module outside root.app comes in through root.app.dependencies",
    ]);
    assert.deepEqual(
      failures(
        appYaml('{ rules: domain.rules, log: log }', '\n      test: { dependencies: [testing] }').replace(
          '[tools, rules, log]',
          "[tools, rules, log, 'node:fs', npm:vitest, domain.model]",
        ),
      ),
      [
        "root.app.core.dependencies: 'node:fs': outside the fence of root.app; add it to root.app.dependencies",
        "root.app.core.dependencies: 'npm:vitest': outside the fence of root.app; add it to root.app.dependencies",
        "root.app.core.dependencies: 'domain.model': no module or input called domain here; in scope: log, rules, tools. A module outside root.app comes in through root.app.dependencies",
      ],
    );
  });

  it('lets a package out under a glob, and with [] lets nothing out', () => {
    const globbed = appYaml("[domain.rules, log, 'node:*']").replace(
      '[tools, rules, log]',
      "[tools, domain.rules, log, 'node:fs']",
    );
    assert.doesNotThrow(() => compileConfig(parse(globbed.replace('[testing]', '[]'))));
    assert.deepEqual(
      failures(appYaml('[]').replace('[tools, rules, log]', '[tools, npm:x]').replace('[testing]', '[]')),
      ["root.app.core.dependencies: 'npm:x': outside the fence of root.app; add it to root.app.dependencies"],
    );
  });

  it('leaves a module with modules and no dependencies unfenced', () => {
    const open = appYaml('[]').replace('      dependencies: []\n', '');
    const verdict = judge(open.replace('[tools, rules, log]', '[tools, domain.rules, log]'));
    assert.equal(verdict('src/app/core/core.ts', 'src/log/log.ts'), 'allowed: root.app.core uses log');
  });

  it('keeps an entry inside a nested fence to what the fence around it lets out', () => {
    const nested = fenced.replace(
      '          exposes: all\n          test: {',
      '          exposes: all\n          modules: { deep: { dir: deep, dependencies: [log] } }\n          test: { dependencies: [testing],',
    );
    const verdict = judge(nested);
    assert.equal(
      verdict('src/app/core/deep/deep.ts', 'src/log/log.ts'),
      'allowed: root.app.core.deep uses log (input of src/app/core = log in (root))',
    );
    assert.deepEqual(failures(nested.replace('dependencies: [log] }', 'dependencies: [testing] }')), [
      "root.app.core.deep.dependencies: 'testing': no module or input called testing here; testing is a test input, which only test code may name; in scope: log, rules, tests, tools",
    ]);
    assert.deepEqual(failures(nested.replace('dependencies: [log] }', 'dependencies: [app] }')), [
      "root.app.core.deep.dependencies: 'app': no module or input called app here; in scope: log, rules, tests, tools. A module outside root.app.core comes in through root.app.core.dependencies",
    ]);
  });

  it('lets a ruleset on the fenced module name an entry by its key, as the module the entry names', () => {
    const ruled = fenced.replace(
      '      entry: app.ts\n',
      '      entry: app.ts\n      ruleset: { rules: { export-spread: { ignore: [rules] } } }\n',
    );
    const config = compileConfig(parse(ruled), { moduleOptions: { 'export-spread': ['ignore'] } });
    const model = resolveModel(config, folders(paths), paths);
    const app = model.modules.find((module) => module.id === 'src/app')!;
    assert.deepEqual(settings(config, model).atModule(app, 'export-spread', {}, ['ignore']).options, {
      ignore: ['src/domain'],
    });
  });

  it('lets a module inside name a surface of an entry, and refuses one the entry does not have', () => {
    const whole = appYaml('[domain, log]', '\n      test: { dependencies: [testing] }').replace(
      '[tools, rules, log]',
      '[tools, domain.rules, log]',
    );
    assert.equal(
      judge(whole)('src/app/core/core.ts', 'src/domain/rules/rule.ts'),
      'allowed: root.app.core uses domain.rules (input of src/app = domain.rules in (root))',
    );
    assert.deepEqual(failures(whole.replace('domain.rules, log]', 'domain.nope, log]')), [
      "root.app.core.dependencies: 'domain.nope': root.app binds domain to domain; domain exposes rules, model",
    ]);
  });

  it('refuses a module inside named like an entry, which would shadow it', () => {
    assert.deepEqual(
      failures(
        fenced
          .replace('tools: { dir: tools, exposes: all }', 'log: { dir: tools, exposes: all }')
          .replace('[tools, rules, log]', '[rules]'),
      ),
      ['root.app.log shadows the input log; rename one'],
    );
  });

  it('refuses a module named like an entry deeper inside, below a module with no fence of its own', () => {
    assert.deepEqual(
      failures(
        fenced.replace(
          '          dependencies: [tools, rules, log]\n',
          '          modules: { log: { dir: deep, exposes: all } }\n',
        ),
      ),
      ['root.app.core.log shadows the input log; rename one'],
    );
  });

  it('lets a package out only where a fence entry matches all of its name, and a test-only package to test code alone', () => {
    const named = (fence: string, core: string) =>
      appYaml(fence, "\n      test: { dependencies: [testing, 'npm:@vitest/*'] }").replace('[tools, rules, log]', core);
    assert.doesNotThrow(() =>
      compileConfig(parse(named('{ rules: domain.rules, log: log, get: npm:lodash.get }', '[rules, npm:lodash.get]'))),
    );
    assert.deepEqual(
      failures(named('{ rules: domain.rules, log: log, get: npm:lodash.get }', '[rules, npm:lodashXget]')),
      ["root.app.core.dependencies: 'npm:lodashXget': outside the fence of root.app; add it to root.app.dependencies"],
    );
    assert.deepEqual(failures(named('{ rules: domain.rules, log: log }', '[rules, npm:@vitest/expect]')), [
      "root.app.core.dependencies: 'npm:@vitest/expect': outside the fence of root.app; add it to root.app.dependencies",
    ]);
    const tested = named('{ rules: domain.rules, log: log }', '[rules]').replace(
      'dependencies: [testing] } } }',
      'dependencies: [testing, npm:@vitest/expect, npm:other] } } }',
    );
    assert.deepEqual(failures(tested), [
      "root.app.core.tests.dependencies: 'npm:other': outside the fence of root.app; add it to root.app.test.dependencies",
    ]);
  });

  it('holds a group declared inside to what the fence lets out', () => {
    assert.deepEqual(
      failures(
        fenced.replace(
          '      modules:\n        tools:',
          "      provides: { kit: [tools, 'node:fs'] }\n      modules:\n        tools:",
        ),
      ),
      ["root.app.provides.kit: 'node:fs': outside the fence of root.app; add it to root.app.dependencies"],
    );
  });

  it('makes top. the top of the fence', () => {
    const topped = fenced.replace('[tools, rules, log]', '[top.tools, rules, log]');
    assert.equal(
      judge(topped)('src/app/core/core.ts', 'src/app/tools/tools.ts'),
      'allowed: root.app.core uses top.tools',
    );
    assert.deepEqual(failures(fenced.replace('[tools, rules, log]', '[tools, rules, top.log]')), [
      "root.app.core.dependencies: 'top.log': no module or input called log here; in scope: tools",
    ]);
  });

  it('refuses test.dependencies on a module with no fence', () => {
    const open = appYaml('[]').replace('      dependencies: []\n', '      test: { dependencies: [testing] }\n');
    assert.deepEqual(failures(open.replace('[tools, rules, log]', '[tools, log]')), [
      "root.app.test.dependencies: adds to the fence that dependencies draws around a module's modules; root.app has no fence",
    ]);
  });

  it('fences a test module that holds modules, on the same terms as a production module', () => {
    const helpers = (fence: string, inner: string) => `
root:
  modules:
    domain: { dir: src/domain, exposes: all, modules: { rules: { dir: rules, exposes: all } } }
    log: { dir: src/log, exposes: all }
  test:
    provides: { testing: [npm:vitest] }
    modules:
      helpers:
        dir: src/helpers
        dependencies: ${fence}
        modules:
          seeds: { dir: seeds, dependencies: ${inner} }
`;
    assert.doesNotThrow(() => compileConfig(parse(helpers('[domain, testing]', '[domain, testing]'))));
    assert.deepEqual(failures(helpers('[domain, testing]', '[log, npm:pg]')), [
      "root.helpers.seeds.dependencies: 'log': no module or input called log here; in scope: domain, testing. A module outside root.helpers comes in through root.helpers.dependencies",
      "root.helpers.seeds.dependencies: 'npm:pg': outside the fence of root.helpers; add it to root.helpers.dependencies",
    ]);
    assert.deepEqual(
      failures(
        helpers('[domain]', '[domain]').replace(
          'dependencies: [domain]\n',
          'dependencies: [domain]\n        test: { dependencies: [testing] }\n',
        ),
      ),
      [
        'root.helpers: unknown key test; a module takes description, dir, files, archetype, of, dependencies, exposes, modules, ruleset',
      ],
    );
  });
});
