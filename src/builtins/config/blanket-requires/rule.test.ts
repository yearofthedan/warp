import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { FileFacts } from '../../../domain/facts/facts.ts';
import { blanketRequires } from './rule.ts';

const paths = ['domain/a.ts', 'project/a.ts', 'shared/a.ts', 'caps/one/one.ts', 'caps/two/two.ts', 'app/a.ts'];

const folders: Folders = {
  folders: (folder) => {
    const prefix = folder === '' ? '' : `${folder}/`;
    const names = paths
      .filter((path) => path.startsWith(prefix))
      .map((path) => path.slice(prefix.length).split('/'))
      .filter((parts) => parts.length > 1)
      .map((parts) => parts[0]!);
    return [...new Set(names)].sort();
  },
  exists: (path) => paths.some((file) => file === path || file.startsWith(`${path}/`)),
};

const facts = (path: string): FileFacts => ({
  path,
  lines: 1,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  joins: [],
  exports: [],
});

const run = (yaml: string) => {
  const data = loadConfigData(parse(yaml)).config;
  return checkModel(data, resolveModel(data, folders, paths), { files: paths.map(facts) }, [blanketRequires]);
};

const config = (requires: string, testRequires = 'testing', uses = '[base]') => `
root:
  ruleset: { rules: { blanket-requires: on } }
  provides: { base: [domain, project, npm:zod] }
  modules:
    domain: { dir: domain, exposes: all }
    project: { dir: project, exposes: all }
    caps:
      dir: caps
      modules:
        one: { dir: one, archetype: capability, dependencies: ${uses}, test: { dependencies: [testing] } }
        two: { dir: two, archetype: capability, dependencies: ${uses}, test: { dependencies: [testing] } }
  test:
    provides: { testing: [shared, npm:vitest] }
    modules:
      shared: { dir: shared, exposes: all }
archetypes:
  capability:
    requires: ${requires}
    entry: '{name}.ts'
    test:
      requires: [${testRequires}]
      modules: { tests: { files: '*.test.ts', of: [self], dependencies: [${testRequires}] } }
`;

describe('blanket-requires', () => {
  it('reports a slot its uses fill with a group as a whole, once for all the uses, with its modules and packages', () => {
    assert.deepEqual(
      run(config('[base]')).map(({ key, value, message, details }) => ({ key, value, message, details })),
      [
        {
          key: 'blanket-requires:capability.requires->base<-root.provides.base',
          value: 3,
          message:
            'capability.requires names base, which its uses fill with the group root.provides.base as a whole: ' +
            'domain, project, npm:zod. Say what it needs instead: require [domain, project], ' +
            'and name npm:zod in the dependencies of the modules that use them.',
          details: {
            declaredIn: 'capability.requires',
            slot: 'base',
            group: 'root.provides.base',
            modules: ['domain', 'project'],
            packages: ['npm:zod'],
          },
        },
        {
          key: 'blanket-requires:capability.test.requires->testing<-root.test.provides.testing',
          value: 2,
          message:
            'capability.test.requires names testing, which its uses fill with the group root.test.provides.testing ' +
            'as a whole: shared, npm:vitest. Say what it needs instead: require [shared], and name npm:vitest ' +
            'in the dependencies of the modules that use them.',
          details: {
            declaredIn: 'capability.test.requires',
            slot: 'testing',
            group: 'root.test.provides.testing',
            modules: ['shared'],
            packages: ['npm:vitest'],
          },
        },
      ],
    );
  });

  it('passes slots that a group named on the use spreads into by its entries', () => {
    const yaml = config('[domain, project]', 'shared').replace(
      'dependencies: [shared] } }\n',
      'dependencies: [shared, npm:vitest] } }\n',
    );
    assert.deepEqual(run(yaml), []);
  });

  it('passes a group named on a use whose entries fill no slot', () => {
    const yaml = config('[domain]', 'shared', '[domain, extras]')
      .replace('provides: { base: [domain, project, npm:zod] }', 'provides: { extras: [project, npm:zod] }')
      .replace('dependencies: [shared] } }\n', 'dependencies: [shared, npm:vitest] } }\n');
    assert.deepEqual(run(yaml), []);
  });

  it('passes a module that names a group in its own dependencies', () => {
    const yaml = `
root:
  ruleset: { rules: { blanket-requires: on } }
  provides: { base: [domain, project] }
  modules:
    domain: { dir: domain, exposes: all }
    project: { dir: project, exposes: all }
    app: { dir: app, dependencies: [base] }
    caps: { dir: caps, dependencies: [base], modules: { one: { dir: one, dependencies: [base] } } }
`;
    assert.deepEqual(run(yaml), []);
  });

  it('passes when every use turns the rule off', () => {
    const yaml = config('[base]').replaceAll(
      'archetype: capability, dependencies: [base],',
      'archetype: capability, dependencies: [base], ruleset: { rules: { blanket-requires: off } },',
    );
    assert.deepEqual(run(yaml), []);
  });
});
