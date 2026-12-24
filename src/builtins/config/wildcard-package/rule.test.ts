import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { FileFacts } from '../../../domain/facts/facts.ts';
import { wildcardPackage } from './rule.ts';

const folders = (all: readonly string[]): Folders => {
  const dirs = new Set(
    all.flatMap((path) =>
      path
        .split('/')
        .slice(0, -1)
        .map((_, at, parts) => parts.slice(0, at + 1).join('/')),
    ),
  );
  return {
    folders: (folder) =>
      [...dirs]
        .filter((path) => path.slice(0, path.lastIndexOf('/') + 1) === (folder === '' ? '' : `${folder}/`))
        .map((path) => path.slice(path.lastIndexOf('/') + 1))
        .sort(),
    exists: (path) => all.includes(path) || dirs.has(path),
  };
};

const facts = (path: string, specifiers: string[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: [],
  externals: specifiers.map((specifier) => ({
    from: path,
    package: specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]!,
    specifier,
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

const project = [
  facts('store/disk.ts', ['node:fs', 'node:path']),
  facts('store/cache.ts', ['node:fs', 'yaml']),
  facts('store/disk.test.ts', ['node:os', 'vitest']),
  facts('aws/client.ts', ['@aws-sdk/client-s3']),
  facts('ui/view.ts', ['react', 'react-dom/client']),
  facts('ui/view.test.ts', ['jsdom']),
  facts('aws/store/local.ts', ['node:fs']),
  facts('plugins/a/a.ts', ['node:url']),
  facts('plugins/b/b.ts', ['node:url', 'node:fs']),
];

const config = (extra = '') => `
project:
  ruleset: { rules: { wildcard-package: on } }
  modules:
    store:
      dir: store
      dependencies: ['node:*', npm:yaml]
      test: { modules: { tests: { files: '*.test.ts', dependencies: [npm:vitest] } } }
    aws: { dir: aws, dependencies: ['npm:@aws-sdk/*', 'node:*'], modules: { store: { dir: store, dependencies: ['node:*'] } } }
    ui: { dir: ui, dependencies: ['npm:*'] }
    plugins: { dir: plugins, archetype: plugins, dependencies: { platform: 'node:*' } }
    unused: { files: none.ts, dependencies: ['node:*'] }${extra}
  test:
    provides: { testing: ['npm:*'] }
    modules:
      tests: { files: 'ui/*.test.ts', dependencies: ['node:*'] }
archetypes:
  plugins:
    requires: [platform]
    modules:
      each: { dir: '*', dependencies: [platform] }
`;

const run = (yaml = config(), files = project) => {
  const data = loadConfigData(parse(yaml)).config;
  const paths = files.map((file) => file.path);
  return checkModel(data, resolveModel(data, folders(paths), paths), { files }, [wildcardPackage]);
};

describe('wildcard-package', () => {
  it('reports each npm:* or node:* in production dependencies, with the packages production files import through it', () => {
    assert.deepEqual(
      run().map(({ key, value, message, details }) => ({ key, value, message, details })),
      [
        {
          key: 'wildcard-package:project.store.dependencies->node:*',
          value: 2,
          message:
            'project.store.dependencies names node:*, which grants any Node.js built-in. ' +
            'Name the ones its files import instead: node:fs, node:path.',
          details: { declaredIn: 'project.store.dependencies', glob: 'node:*', packages: ['node:fs', 'node:path'] },
        },
        {
          key: 'wildcard-package:project.ui.dependencies->npm:*',
          value: 2,
          message:
            'project.ui.dependencies names npm:*, which grants any npm package. ' +
            'Name the ones its files import instead: npm:react, npm:react-dom.',
          details: { declaredIn: 'project.ui.dependencies', glob: 'npm:*', packages: ['npm:react', 'npm:react-dom'] },
        },
        {
          key: 'wildcard-package:project.plugins.dependencies->node:*',
          value: 2,
          message:
            'project.plugins.dependencies names node:*, which grants any Node.js built-in. ' +
            'Name the ones its files import instead: node:fs, node:url.',
          details: { declaredIn: 'project.plugins.dependencies', glob: 'node:*', packages: ['node:fs', 'node:url'] },
        },
        {
          key: 'wildcard-package:project.aws.store.dependencies->node:*',
          value: 1,
          message:
            'project.aws.store.dependencies names node:*, which grants any Node.js built-in. ' +
            'Name the ones its files import instead: node:fs.',
          details: { declaredIn: 'project.aws.store.dependencies', glob: 'node:*', packages: ['node:fs'] },
        },
      ],
    );
  });

  it('reports a glob in a production group once, at the group, with what the modules that take it import', () => {
    const yaml = `
project:
  ruleset: { rules: { wildcard-package: on } }
  provides: { platform: ['node:*', npm:yaml] }
  modules:
    store: { dir: store, dependencies: [platform] }
    aws: { dir: aws, dependencies: [platform, 'npm:@aws-sdk/*'] }
  test:
    provides: { testing: ['node:*'] }
    modules:
      tests: { files: 'ui/*.test.ts', dependencies: [testing] }
`;
    assert.deepEqual(
      run(yaml).map(({ key, details }) => ({ key, details })),
      [
        {
          key: 'wildcard-package:project.provides.platform->node:*',
          details: {
            declaredIn: 'project.provides.platform',
            glob: 'node:*',
            packages: ['node:fs', 'node:os', 'node:path'],
          },
        },
      ],
    );
  });

  it('passes a glob in a group where every module that takes it turns the rule off', () => {
    const yaml = `
project:
  ruleset: { rules: { wildcard-package: on } }
  provides: { platform: ['node:*'] }
  modules:
    store: { dir: store, dependencies: [platform], ruleset: { rules: { wildcard-package: off } } }
`;
    assert.deepEqual(run(yaml), []);
  });

  it('is judged on the module that declares the glob', () => {
    const off = config().replace(
      '      dir: store\n',
      '      dir: store\n      ruleset: { rules: { wildcard-package: off } }\n',
    );
    assert.deepEqual(
      run(off)
        .map(({ key }) => key)
        .sort(),
      [
        'wildcard-package:project.aws.store.dependencies->node:*',
        'wildcard-package:project.plugins.dependencies->node:*',
        'wildcard-package:project.ui.dependencies->npm:*',
      ],
    );
  });

  it("reports an archetype's glob while any of its instances has the rule on", () => {
    const yaml = `
project:
  ruleset: { rules: { wildcard-package: on } }
  modules:
    one: { dir: one, archetype: feature }
    two: { dir: two, archetype: feature, ruleset: { rules: { wildcard-package: off } } }
archetypes:
  feature:
    modules:
      api: { dir: api, dependencies: ['npm:*'] }
`;
    const files = [facts('one/api/a.ts', ['pg']), facts('two/api/b.ts', ['zod'])];
    assert.deepEqual(
      run(yaml, files).map(({ key, details }) => ({ key, details })),
      [
        {
          key: 'wildcard-package:feature.api.dependencies->npm:*',
          details: { declaredIn: 'feature.api.dependencies', glob: 'npm:*', packages: ['npm:pg', 'npm:zod'] },
        },
      ],
    );
  });
});
